/* もしも案TOP 2026-12-05：ヘッダーの線、スクロールで現れる、770のカウントアップ、30秒の合計シミュレーター、スマホの固定帯 */
(() => {
  const d = document;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = n => n.toLocaleString('ja-JP');

  // ヘッダー：少しスクロールしたら下に細い線
  const header = d.getElementById('mtHeader');
  const bar = d.getElementById('mtBar');
  const fv = d.querySelector('.mt-fv');
  const onScroll = () => {
    const y = window.scrollY;
    header && header.classList.toggle('is-scrolled', y > 8);
    if (bar && fv) bar.classList.toggle('is-shown', y > fv.offsetHeight * 0.6);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // スクロールで現れる
  const reveals = d.querySelectorAll('[data-reveal]');
  if (!('IntersectionObserver' in window) || reduce) {
    reveals.forEach(el => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        io.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(el => io.observe(el));
  }

  // 770棟：0から数え上げる（最後はゆっくり止まる）
  const counters = d.querySelectorAll('[data-count]');
  const runCount = el => {
    const to = Number(el.dataset.count);
    if (reduce) { el.textContent = fmt(to); return; }
    const dur = 2200;
    const t0 = performance.now();
    const ease = t => 1 - Math.pow(1 - t, 4);
    const step = now => {
      const t = Math.min(1, (now - t0) / dur);
      el.textContent = fmt(Math.round(to * ease(t)));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  if ('IntersectionObserver' in window) {
    counters.forEach(el => { if (!reduce) el.textContent = '0'; });
    const cio = new IntersectionObserver(entries => {
      entries.forEach(e => {
        if (!e.isIntersecting) return;
        runCount(e.target);
        cio.unobserve(e.target);
      });
    }, { threshold: 0.5 });
    counters.forEach(el => cio.observe(el));
  }

  // 30秒で合計：2026-12-04時点のSUUMO掲載情報（試算アプリと同じデータ）から、市町ごとの最低価格と掲載数
  const AREAS = [
    { city: '奈良市', sites: 18, min: 1180 },
    { city: '生駒市', sites: 6, min: 1880 },
    { city: '斑鳩町', sites: 4, min: 980 },
    { city: '橿原市', sites: 4, min: 1480 },
    { city: '木津川市', sites: 2, min: 2280 },
    { city: '京田辺市', sites: 1, min: 2280 },
    { city: '天理市', sites: 1, min: 1080 },
    { city: '大和郡山市', sites: 1, min: 680 },
    { city: '桜井市', sites: 2, min: 870 },
    { city: '精華町', sites: 1, min: 880 },
    { city: '田原本町', sites: 1, min: 980 }
  ];
  const HOUSES = { hana: { name: '花', price: 2680 }, kaze: { name: '風', price: 2380 } };
  const areaBox = d.getElementById('simArea');
  const houseBox = d.getElementById('simHouse');
  if (areaBox && houseBox) {
    const state = { city: AREAS[0].city, house: 'hana' };
    AREAS.forEach((a, i) => {
      const b = d.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', i === 0 ? 'true' : 'false');
      b.dataset.city = a.city;
      b.textContent = a.city;
      areaBox.appendChild(b);
    });
    const $ = id => d.getElementById(id);
    const totalEl = $('simTotal');
    let shown = 0;
    const animateTo = (el, to) => {
      if (reduce || !shown) { el.textContent = fmt(to); shown = to; return; }
      const from = shown; const t0 = performance.now(); const dur = 520;
      const step = now => {
        const t = Math.min(1, (now - t0) / dur);
        const v = Math.round(from + (to - from) * (1 - Math.pow(1 - t, 3)));
        el.textContent = fmt(v);
        if (t < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      shown = to;
    };
    const render = () => {
      const a = AREAS.find(x => x.city === state.city);
      const h = HOUSES[state.house];
      $('simLand').textContent = fmt(a.min);
      $('simHouseName').textContent = h.name;
      $('simHousePrice').textContent = fmt(h.price);
      $('simCity').textContent = a.city;
      $('simSites').textContent = a.sites;
      animateTo(totalEl, a.min + h.price);
    };
    const pick = (box, attr, key) => box.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      box.querySelectorAll('button').forEach(x => x.setAttribute('aria-checked', String(x === b)));
      state[key] = b.dataset[attr];
      render();
    });
    pick(areaBox, 'city', 'city');
    pick(houseBox, 'house', 'house');
    // 矢印キーで選択を移す（ラジオの作法）
    [areaBox, houseBox].forEach(box => box.addEventListener('keydown', e => {
      if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
      const btns = [...box.querySelectorAll('button')];
      const i = btns.indexOf(d.activeElement);
      if (i < 0) return;
      e.preventDefault();
      const n = btns[(i + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : btns.length - 1)) % btns.length];
      n.focus(); n.click();
    }));
    render();
  }
})();
