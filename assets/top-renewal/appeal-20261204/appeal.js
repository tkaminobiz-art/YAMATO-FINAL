(()=>{const els=document.querySelectorAll('[data-ap-reveal]');if(!els.length||!('IntersectionObserver' in window))return;
document.documentElement.classList.add('ap26-motion');
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('is-in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -12% 0px',threshold:.15});
els.forEach(el=>io.observe(el));})();
