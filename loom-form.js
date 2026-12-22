(function(){
  var EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var PRIORITIES=["Cut LLM bill","Add CI eval gate","Rescue failing agent","Compliance readiness"];
  document.querySelectorAll('form.loom').forEach(function(f){
    var err=f.querySelector('.err'),btn=f.querySelector('button[type=submit]'),bl=btn.querySelector('.bl'),done=f.parentNode.querySelector('.sent');
    var preview=f.querySelector('.book-preview'),turnstileBox=f.querySelector('.turnstile');
    var turnstileId=null,bookingReady=false;
    function show(id,msg){var el=f.querySelector('#'+id);if(el)el.textContent=msg||'';}
    function showPreviewFallback(){bookingReady=false;if(preview)preview.hidden=false;btn.disabled=true;}
    function loadTurnstile(siteKey){
      return new Promise(function(resolve,reject){
        function render(){if(!window.turnstile){reject();return;}turnstileId=window.turnstile.render(turnstileBox,{sitekey:siteKey,theme:'dark'});bookingReady=true;resolve();}
        if(window.turnstile){render();return;}
        var s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;s.onload=render;s.onerror=reject;document.head.appendChild(s);
      });
    }
    fetch('/api/book').then(function(r){return r.json();}).then(function(j){
      if(j&&j.turnstile&&j.siteKey)return loadTurnstile(j.siteKey);
      showPreviewFallback();
    }).catch(showPreviewFallback);
    f.addEventListener('submit',function(e){
      e.preventDefault();err.textContent='';
      var email=f.email.value.trim(),stack=f.stack.value.trim(),priority=f.priority.value;
      var ok=true;
      if(!EMAIL.test(email)){show(f.email.getAttribute('aria-describedby'),'Please enter a valid email, like name@yourcompany.com.');ok=false;}else show(f.email.getAttribute('aria-describedby'),'');
      if(stack.length<3){show(f.stack.getAttribute('aria-describedby'),'Please add a URL, stack, or monthly LLM spend range.');ok=false;}else show(f.stack.getAttribute('aria-describedby'),'');
      if(PRIORITIES.indexOf(priority)<0){show(f.priority.getAttribute('aria-describedby'),'Please choose a top priority.');ok=false;}else show(f.priority.getAttribute('aria-describedby'),'');
      if(!ok)return;
      if(!bookingReady){showPreviewFallback();err.textContent='This preview cannot send the form. Email hello@wgylabs.com, or use the live site.';return;}
      var turnstileToken=window.turnstile&&turnstileId!=null?window.turnstile.getResponse(turnstileId):'';
      if(!turnstileToken){err.textContent='Please complete the spam check.';return;}
      var data={form:'loom',email:email,stack:stack,priority:priority,company:f.company.value,'cf-turnstile-response':turnstileToken};
      btn.disabled=true;bl.textContent='Sending…';
      fetch('/api/book',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)})
        .then(function(r){return r.json().catch(function(){return{ok:false};}).then(function(j){return{status:r.status,j:j};});})
        .then(function(res){
          if(res.j.ok){f.hidden=true;if(done){done.hidden=false;done.focus();}return;}
          if(res.status===429){err.textContent='Please wait a few minutes and try again, or email hello@wgylabs.com.';return;}
          if(res.j.error==='turnstile_failed'){err.textContent='The spam check expired. Please try again.';if(window.turnstile&&turnstileId!=null)window.turnstile.reset(turnstileId);return;}
          if(res.j.errors){Object.keys(res.j.errors).forEach(function(k){if(f[k])show(f[k].getAttribute('aria-describedby'),res.j.errors[k]);});}
          else throw new Error('send');
        })
        .catch(function(){err.textContent='Sorry, your request didn’t go through. Please try again, or email hello@wgylabs.com.';})
        .then(function(){if(bookingReady)btn.disabled=false;bl.textContent=btn.getAttribute('data-label')||'Request the free teardown';});
    });
  });
})();
