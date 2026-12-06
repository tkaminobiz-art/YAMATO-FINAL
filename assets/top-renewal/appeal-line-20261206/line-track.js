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
