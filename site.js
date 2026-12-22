(function(){
  var h=document.getElementById('hdr'),light=document.querySelectorAll('.light-sec'),meta=document.querySelector('meta[name=theme-color]');
  function upd(){
    var y=72,isLight=false;
    light.forEach(function(s){var r=s.getBoundingClientRect();if(r.top<=y&&r.bottom>y)isLight=true;});
    var foot=document.querySelector('footer');
    if(foot){var fr=foot.getBoundingClientRect();if(fr.top<=y&&fr.bottom>y)isLight=false;}
    var contact=document.getElementById('contact');
    if(contact&&contact.getBoundingClientRect().top<88)isLight=false;
    if(h){h.classList.toggle('light',isLight);h.classList.toggle('solid',!isLight&&scrollY>40);}
    if(meta)meta.content=isLight?'#FFFFFF':'#0A0A0B';
  }
  addEventListener('scroll',upd,{passive:true});addEventListener('resize',upd);upd();
  var dd=document.querySelector('.dd');
  if(dd){
    dd.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){dd.removeAttribute('open');});});
    document.addEventListener('click',function(e){if(!dd.contains(e.target))dd.removeAttribute('open');});
    document.addEventListener('keydown',function(e){if(e.key==='Escape')dd.removeAttribute('open');});
  }
  var b=document.querySelector('.menu-btn'),m=document.getElementById('mnav');
  if(b&&m&&h){
    function set(open){b.setAttribute('aria-expanded',open);m.hidden=!open;h.classList.toggle('open',open);}
    b.addEventListener('click',function(){set(m.hidden);});
    m.querySelectorAll('a').forEach(function(a){a.addEventListener('click',function(){set(false);});});
    document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!m.hidden){set(false);b.focus();}});
    window.matchMedia('(min-width:721px)').addEventListener('change',function(e){if(e.matches)set(false);});
  }
  var els=document.querySelectorAll('.reveal');
  if(!('IntersectionObserver' in window)){els.forEach(function(e){e.classList.add('in');});}
  else{
    var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target);}});},{threshold:.08,rootMargin:'0px 0px -40px 0px'});
    els.forEach(function(e){io.observe(e);});
  }
})();
