import {esc, icon} from './ui.mjs';

// Public production OA. This feature opens a draft; it never sends a message.
export const LINE_ACCOUNT = '@443ltdxo';
export const PROPERTY_BASE = 'https://yamato-final.vercel.app/land-payment-study.html';
const ICON_URL = new URL('./line-brand-icon.png', import.meta.url).href;
const GIFT_URL = new URL('./line-house-gift.webp', import.meta.url).href;
const SEEN_KEY = 'yamato-line-benefit-20260912-seen';
const BENEFIT_DELAY_MS = 5000;
export const propertyURL = p => `${PROPERTY_BASE}#/property/${encodeURIComponent(p.id)}`;
export const inquiryMessage = p => `「${p.name}」について教えてください。\n${propertyURL(p)}`;
export const lineURL = p => `https://line.me/R/oaMessage/${encodeURIComponent(LINE_ACCOUNT)}/?${encodeURIComponent(inquiryMessage(p))}`;
const brandIcon = () => `<img class="line-brand-icon" src="${ICON_URL}" alt="" width="40" height="40" data-line-image>`;

export function lineInquiryLink(p, {compact = false, benefit = false} = {}) {
  const action = `${brandIcon()}<span>${compact ? '' : '<small>この物件について</small>'}LINEで問い合わせる</span>${icon('arrow')}`;
  const descriptionId = `line-benefit-${p.id}`;
  const content = benefit
    ? `<span class="line-inquiry-main">${action}</span><span class="line-inquiry-benefit" id="${esc(descriptionId)}"><small>公式LINEにご登録のうえ、住宅をご注文の方へ</small><strong>選べるオプション10万円分</strong></span>`
    : action;
  return `<a class="line-inquiry-link${compact ? ' line-inquiry-link--compact' : ''}${benefit ? ' line-inquiry-link--benefit' : ''}" href="${esc(lineURL(p))}" data-line-inquiry="${esc(p.id)}" aria-label="${esc(p.name)}をLINEで問い合わせる"${benefit ? ` aria-describedby="${esc(descriptionId)}"` : ''} target="_blank" rel="noopener noreferrer">${content}</a>`;
}

const mobileLINE = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export function createLineInquiry({getProperty}) {
  const dialog = document.createElement('dialog');
  dialog.id = 'line-inquiry-dialog';
  dialog.className = 'line-dialog';
  dialog.setAttribute('aria-labelledby', 'line-dialog-title');
  document.body.append(dialog);
  let routeId = null, pending, shown = false, returnFocus = null;
  try { shown = sessionStorage.getItem(SEEN_KEY) === '1'; } catch { /* Session-only fallback. */ }

  const closeButton = '<button class="line-dialog-close" data-line-close aria-label="案内を閉じる">×</button>';
  function markSeen() {
    shown = true;
    try { sessionStorage.setItem(SEEN_KEY, '1'); } catch { /* No tracking/storage dependency. */ }
  }
  function show(content, {coupon = false} = {}) {
    clearTimeout(pending);
    if (!dialog.open) returnFocus = document.activeElement;
    dialog.classList.toggle('line-dialog--qr', !coupon);
    dialog.innerHTML = closeButton + content;
    if (!dialog.open) dialog.showModal();
    const title = dialog.querySelector('h2');
    title.setAttribute('tabindex', '-1');
    title.focus({preventScroll: true});
  }
  function showBenefit(p) {
    markSeen();
    show(`<div class="line-benefit-card">
      <div class="line-benefit-brand">${brandIcon()}<p>やまと不動産 公式LINE<br><strong>登録キャンペーン実施中</strong></p></div>
      <div class="line-benefit-offer">
        <p class="line-benefit-label">LINE登録 ＋ 住宅のご注文で</p>
        <div class="line-benefit-art" aria-hidden="true"><img src="${GIFT_URL}" width="760" height="760" alt="" data-line-image></div>
        <h2 id="line-dialog-title"><span class="line-benefit-heading">選べるオプション</span><span class="line-benefit-amount"><b>10</b><span>万円分</span></span><span class="line-benefit-present">プレゼント</span></h2>
        <div class="line-benefit-perforation" aria-hidden="true"></div>
      </div>
      <div class="line-benefit-body"><p class="line-benefit-invite">ちょっとしたご質問も、<br>お気軽にお問い合わせください。</p><p class="line-benefit-property">お問い合わせする物件<strong>${esc(p.name)}</strong></p>${lineInquiryLink(p)}<p class="line-benefit-hint">${mobileLINE() ? '物件名が入った入力画面が開きます。' : 'スマートフォン用のQRコードをご案内します。'}</p><p class="line-benefit-terms">公式LINEにご登録のうえ、住宅をご注文いただいた方が対象です。<span style="white-space:nowrap">2027年12月31日まで。</span></p><button class="line-benefit-dismiss" data-line-close>閉じて物件を見る</button></div>
    </div>`, {coupon: true});
  }
  function showQR(p) {
    const qr = new URL(`./line-qr/${encodeURIComponent(p.id)}.svg`, import.meta.url).href;
    show(`<div class="line-qr-body"><p class="line-qr-label">やまと不動産 公式LINE</p><h2 id="line-dialog-title">スマートフォンから<br>お問い合わせ</h2><p>カメラでQRコードを読み取ると、<br>物件名入りのLINE入力画面が開きます。</p><img class="line-inquiry-qr" src="${qr}" alt="${esc(p.name)}をLINEで問い合わせるためのQRコード" width="300" height="300" data-line-image><p class="line-qr-property">${esc(p.name)}</p><p class="line-qr-fallback">読み取れない場合は、LINEで<br><strong>${LINE_ACCOUNT}</strong> を検索し、物件名をお送りください。</p><button class="line-benefit-dismiss" data-line-close>閉じる</button></div>`);
  }
  document.addEventListener('click', event => {
    const target = event.target.closest?.('[data-line-inquiry], [data-line-close]');
    if (!target) return;
    if (target.hasAttribute('data-line-close')) { dialog.close(); return; }
    const p = getProperty(target.dataset.lineInquiry);
    if (!p) { event.preventDefault(); return; }
    try { window.gtag?.('event', 'line_click', {line_place: 'property', property_id: p.id, lot_name: p.name}); } catch { /* Analytics is optional. */ }
    if (!mobileLINE()) { event.preventDefault(); showQR(p); }
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
  dialog.addEventListener('close', () => { if (returnFocus?.isConnected) returnFocus.focus({preventScroll: true}); });
  // Keep the generic property-photo fallback from mislabelling a failed LINE asset.
  document.addEventListener('error', event => { if (event.target.matches?.('[data-line-image]')) { event.stopImmediatePropagation(); event.target.hidden = true; } }, true);
  return {
    onRoute(route) {
      const nextId = route.page === 'property' ? route.id : null;
      if (nextId === routeId) return;
      routeId = nextId;
      clearTimeout(pending);
      if (dialog.open) dialog.close();
      if (!nextId || shown) return;
      pending = setTimeout(() => {
        const p = getProperty(nextId);
        if (p && routeId === nextId && !document.hidden && !document.querySelector('dialog[open]')) showBenefit(p);
      }, BENEFIT_DELAY_MS);
    }
  };
}
