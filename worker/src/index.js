// Receives the "Book a call" form from wgylabs.com and emails it to Kat.
import { EmailMessage } from "cloudflare:email";
import { validate } from "./validate.js";

const ALLOWED_ORIGINS = new Set(["https://wgylabs.com", "https://www.wgylabs.com"]);
const MAX_BODY = 20000;
const RATE_LIMIT = 5;
const RATE_WINDOW_SEC = 600;

const json = (status, body) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const encodeHeader = (s) => `=?UTF-8?B?${b64(s)}?=`;
const oneLine = (s) => String(s).replace(/[\r\n]+/g, " ");

function buildMime({ from, to, replyTo, subject, text }) {
  const body = b64(text).replace(/.{76}/g, "$&\r\n");
  return [
    `From: "WGY Labs website" <${from}>`,
    `To: <${to}>`,
    `Reply-To: <${oneLine(replyTo)}>`,
    `Subject: ${encodeHeader(oneLine(subject))}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@wgylabs.com>`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    body,
  ].join("\r\n");
}

function allowedOrigin(request) {
  const origin = request.headers.get("Origin") || "";
  return ALLOWED_ORIGINS.has(origin);
}

async function readBody(request) {
  const type = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return { error: json(415, { ok: false, error: "unsupported_type" }) };
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY) return { error: json(413, { ok: false, error: "too_large" }) };
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX_BODY) return { error: json(413, { ok: false, error: "too_large" }) };
  try {
    return { data: JSON.parse(new TextDecoder().decode(buf)) };
  } catch {
    return { error: json(400, { ok: false, error: "Invalid request" }) };
  }
}

async function rateLimited(env, ip) {
  if (env.BOOK_RATE_LIMITER) {
    const { success } = await env.BOOK_RATE_LIMITER.limit({ key: ip || "unknown" });
    if (!success) return true;
  }
  const cache = caches.default;
  const key = new Request(`https://wgylabs.com/api/book/rl/${encodeURIComponent(ip || "unknown")}`);
  const hit = await cache.match(key);
  const count = hit ? Number(await hit.text()) || 0 : 0;
  if (count >= RATE_LIMIT) return true;
  await cache.put(
    key,
    new Response(String(count + 1), { headers: { "Cache-Control": `max-age=${RATE_WINDOW_SEC}` } }),
  );
  return false;
}

async function verifyTurnstile(secret, token, ip) {
  if (!secret || !token) return false;
  const body = new URLSearchParams({ secret, response: token });
  if (ip) body.set("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
    });
    const data = await res.json();
    return data && data.success === true;
  } catch {
    return false;
  }
}

export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      if (!allowedOrigin(request) && request.headers.get("Sec-Fetch-Site") !== "same-origin") {
        return json(403, { ok: false, error: "forbidden" });
      }
      return json(200, {
        ok: true,
        siteKey: env.TURNSTILE_SITE_KEY || "",
        turnstile: Boolean(env.TURNSTILE_SECRET_KEY && env.TURNSTILE_SITE_KEY),
      });
    }

    if (request.method !== "POST") return json(405, { ok: false, error: "Method not allowed" });
    if (!allowedOrigin(request)) return json(403, { ok: false, error: "forbidden" });

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (await rateLimited(env, ip)) return json(429, { ok: false, error: "rate_limited" });

    const parsed = await readBody(request);
    if (parsed.error) return parsed.error;
    const data = parsed.data || {};

    // Honeypot: real visitors never fill this hidden field.
    if (data.company) return json(200, { ok: true });

    const turnstileToken = String(data["cf-turnstile-response"] || data.turnstile || "").trim();
    if (!(await verifyTurnstile(env.TURNSTILE_SECRET_KEY, turnstileToken, ip))) {
      return json(403, { ok: false, error: "turnstile_failed" });
    }

    const { errors, clean } = validate(data);
    if (Object.keys(errors).length) return json(422, { ok: false, errors });

    const teardown = clean.intent === "teardown";
    const text = teardown
      ? [
          "New 5-minute Loom teardown request from wgylabs.com",
          "",
          `Email: ${clean.email}`,
          `URL / stack / spend: ${clean.store}`,
          `Top priority: ${clean.priority}`,
          "",
          `Sent: ${new Date().toISOString()}`,
        ].join("\n")
      : [
          "New intro call request from wgylabs.com",
          "",
          `Name: ${clean.name}`,
          `Email: ${clean.email}`,
          `Website: ${clean.store}`,
          `Revenue per month: ${clean.orders}`,
          `Needs: ${clean.need.join(", ")}`,
          "",
          "What they told us:",
          clean.message,
          "",
          `Sent: ${new Date().toISOString()}`,
        ].join("\n");

    const raw = buildMime({
      from: env.FROM,
      to: env.TO,
      replyTo: clean.email,
      subject: teardown ? `Loom teardown request: ${clean.priority}` : `Intro call request: ${clean.name}`,
      text,
    });

    try {
      await env.MAILER.send(new EmailMessage(env.FROM, env.TO, raw));
    } catch (e) {
      console.error("send failed", e && e.message);
      return json(502, { ok: false, error: "send_failed" });
    }
    return json(200, { ok: true });
  },
};
