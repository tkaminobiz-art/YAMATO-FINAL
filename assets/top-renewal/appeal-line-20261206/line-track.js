/* 公式LINEボタンのクリックを、置き場所ごとに計測する（GA4 が入っていれば送る。無ければ何もしない） */
document.addEventListener('click',function(e){
  var a=e.target.closest&&e.target.closest('[data-line-place]');if(!a)return;
  var d={event:'line_click',line_place:a.getAttribute('data-line-place'),page_path:location.pathname};
  if(a.dataset.lotName)d.lot_name=a.dataset.lotName;
  window.dataLayer=window.dataLayer||[];window.dataLayer.push(d);
  if(typeof window.gtag==='function')window.gtag('event','line_click',{line_place:d.line_place,lot_name:d.lot_name,transport_type:'beacon'});
},true);
