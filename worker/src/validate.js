// Shared rules for the booking form. Mirrors the checks in index.html and loom-form.js.
export const REVENUE = ["Under $50k", "$50k to $200k", "$200k to $1M", "Over $1M"];
export const ORDERS = [...REVENUE, "Under 500", "500 to 2,000", "2,000 to 10,000", "Over 10,000"];
export const NEEDS = ["New automations", "AI support agent", "Fix or monitor existing setup", "Not sure yet", "Rescue and monitoring", "AI evaluation and QA", "Compliance readiness", "Cost optimization", "Free Loom teardown"];
export const PRIORITIES = ["Cut LLM bill", "Add CI eval gate", "Rescue failing agent", "Compliance readiness"];
export const SPEND = ["Under $1k / month", "$1k to $5k / month", "$5k to $20k / month", "Over $20k / month"];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CONTROL = /[\u0000-\u001F\u007F]/;
const PRIORITY_NEED = {
  "Cut LLM bill": "Cost optimization",
  "Add CI eval gate": "AI evaluation and QA",
  "Rescue failing agent": "Rescue and monitoring",
  "Compliance readiness": "Compliance readiness",
};

export function normalizeUrl(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  return /^https?:\/\//i.test(s) ? s : `https://${s}`;
}

function isStoreUrl(v) {
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && /\.[a-z]{2,}$/i.test(u.hostname);
  } catch {
    return false;
  }
}

function validateLoom(input) {
  const errors = {};
  const s = (k) => String(input?.[k] ?? "").trim();
  const email = s("email");
  if (!email) errors.email = "Please enter your work email.";
  else if (!EMAIL.test(email) || email.length > 200 || CONTROL.test(email)) errors.email = "Please enter a valid email, like name@yourcompany.com.";

  const stack = s("stack");
  if (stack.length < 3) errors.stack = "Please add a URL, stack, or monthly LLM spend range.";
  else if (stack.length > 300 || CONTROL.test(stack)) errors.stack = "Please keep this under 300 characters.";

  const priority = s("priority");
  if (!PRIORITIES.includes(priority)) errors.priority = "Please choose a top priority.";

  const store = isStoreUrl(normalizeUrl(stack)) ? normalizeUrl(stack) : stack;
  return {
    errors,
    clean: {
      form: "loom",
      name: email.split("@")[0] || "Loom request",
      email,
      store,
      orders: SPEND.includes(stack) ? stack : "Not given",
      need: ["Free Loom teardown", PRIORITY_NEED[priority]].filter(Boolean),
      message: `Priority: ${priority}. Stack or spend: ${stack}.`,
      stack,
      priority,
    },
  };
}

export function validate(input) {
  if (String(input?.form || "") === "loom") return validateLoom(input);

  const errors = {};
  const s = (k) => String(input?.[k] ?? "").trim();

  const name = s("name");
  if (name.length < 2) errors.name = "Please enter your name.";
  else if (name.length > 100) errors.name = "Name is too long.";

  const email = s("email");
  if (!email) errors.email = "Please enter your work email.";
  else if (!EMAIL.test(email) || email.length > 200) errors.email = "Please enter a valid email, like name@yourcompany.com.";

  const store = normalizeUrl(s("store"));
  if (!store) errors.store = "Please enter your company website.";
  else if (!isStoreUrl(store) || store.length > 300) errors.store = "Please enter a valid website, like yourcompany.com.";

  const orders = s("orders");
  if (!ORDERS.includes(orders)) errors.orders = "Please choose your monthly revenue.";

  const need = (Array.isArray(input?.need) ? input.need : []).filter((n) => NEEDS.includes(n));
  if (!need.length) errors.need = "Please choose at least one option.";

  const message = s("message");
  if (message.length < 10) errors.message = "Please tell us a little more (at least 10 characters).";
  else if (message.length > 3000) errors.message = "Please keep this under 3,000 characters.";

  return { errors, clean: { form: "call", name, email, store, orders, need, message } };
}
