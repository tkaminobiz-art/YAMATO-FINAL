/* 公式LINEボタンのクリックを、置き場所ごとに計測する（GA4 が入っていれば送る。無ければ何もしない） */
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('[data-line-place]');if(!a)return;
  var d={event:'line_click',line_place:a.getAttribute('data-line-place'),page_path:location.pathname};
  if(a.dataset.lotName)d.lot_name=a.dataset.lotName;
  window.dataLayer=window.dataLayer||[];window.dataLayer.push(d);
  if(typeof window.gtag==='function')window.gtag('event','line_click',{line_place:d.line_place,lot_name:d.lot_name,transport_type:'beacon'});
},true);
/* スマホ：長い本文を4行で畳む／03 の8つの理由は閉じた状態で始める */
(function(){
  var mq=window.matchMedia('(max-width:767px)');if(!mq.matches)return;
  document.querySelectorAll('details[data-sp-details]').forEach(function(d){d.removeAttribute('open')});
  document.querySelectorAll('[data-sp-clamp]').forEach(function(p){
    p.classList.add('is-clamped');
    if(p.scrollHeight<=p.clientHeight+2){p.classList.remove('is-clamped');return}
    var b=document.createElement('button');b.type='button';b.className='sp-more';b.textContent='続きを読む';b.setAttribute('aria-expanded','false');
    b.addEventListener('click',function(){p.classList.remove('is-clamped');b.remove()});
    p.insertAdjacentElement('afterend',b);
  });
})();

/* 途中で1回だけ出るLINEカード：01〜05を読み終えた所（#land が見えた時）。1回の訪問で1回。
   キャンペーン帯・LINEの節が見えている間は出さない。×・Escで閉じる。 */
(function(){
  var card=document.getElementById('lineCard'), land=document.getElementById('land');
  if(!card||!land||!('IntersectionObserver' in window))return;
  var KEY='yamato_line_card_seen', seen=false;
  try{seen=sessionStorage.getItem(KEY)==='1';}catch(e){}
  if(seen)return;
  var blockers=[document.querySelector('.cp26'),document.getElementById('line')].filter(Boolean), blocked=false;
  function hide(){card.classList.remove('is-on');setTimeout(function(){card.hidden=true;},400);}
  function close(){hide();try{sessionStorage.setItem(KEY,'1');}catch(e){}}
  function show(){
    if(blocked)return;
    try{sessionStorage.setItem(KEY,'1');}catch(e){}
    card.hidden=false;requestAnimationFrame(function(){card.classList.add('is-on');});
  }
  new IntersectionObserver(function(es,o){
    es.forEach(function(e){ if(e.isIntersecting){ o.disconnect(); show(); } });
  },{rootMargin:'0px 0px -30% 0px'}).observe(land);
  new IntersectionObserver(function(es){
    blocked=es.some(function(e){return e.isIntersecting;});
    if(blocked&&!card.hidden)hide();
  }).observe(blockers[0]||land);
  blockers.slice(1).forEach(function(b){ new IntersectionObserver(function(es){ if(es[0].isIntersecting&&!card.hidden)hide(); }).observe(b); });
  card.addEventListener('click',function(e){ if(e.target.closest('[data-lc-close]'))close(); if(e.target.closest('.lc26__btn'))close(); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape'&&!card.hidden)close(); });
})();
