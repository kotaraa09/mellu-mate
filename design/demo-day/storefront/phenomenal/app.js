(() => {
  'use strict';
  const root = document.documentElement;
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const range = (p, a, b) => clamp((p - a) / (b - a));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const NS = 'http://www.w3.org/2000/svg';

  /* ---------- split headings by word (never by letter) ---------- */
  const seg = 'Segmenter' in Intl ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  function wrapWord(text, i) {
    const w = document.createElement('span'); w.className = 'w';
    const inner = document.createElement('span'); inner.className = 'wi'; inner.style.setProperty('--i', i);
    inner.textContent = text; w.appendChild(inner); return w;
  }
  function split(el) {
    let i = 0; const out = document.createDocumentFragment();
    el.childNodes.forEach(n => {
      if (n.nodeType === 3) {
        const parts = seg ? [...seg.segment(n.textContent)].map(s => s.segment) : n.textContent.split(/(\s+)/);
        parts.forEach(t => { if (!t.trim()) out.appendChild(document.createTextNode(t)); else out.appendChild(wrapWord(t, i++)); });
      } else if (n.nodeType === 1 && n.tagName === 'WBR') {
        out.appendChild(n.cloneNode());
      } else if (n.nodeType === 1) {
        const w = document.createElement('span'); w.className = 'w';
        const inner = document.createElement('span'); inner.className = 'wi'; inner.style.setProperty('--i', i++);
        inner.appendChild(n.cloneNode(true)); w.appendChild(inner); out.appendChild(w);
      }
    });
    el.textContent = ''; el.appendChild(out);
  }
  if (!rm) $$('[data-split]').forEach(split);

  /* ---------- opening ---------- */
  const start = () => requestAnimationFrame(() => root.classList.add('ready'));
  if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 1200))]).then(start); else start();

  /* ---------- reveal on view, prices count once ---------- */
  const countUp = el => {
    if (rm) return;
    const to = +el.dataset.count, t0 = performance.now(), dur = 900;
    const tick = now => { const t = clamp((now - t0) / dur); el.textContent = Math.round(to * easeOut(t)); if (t < 1) requestAnimationFrame(tick); };
    el.textContent = '0'; requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window && !rm) {
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in'); io.unobserve(e.target);
      $$('[data-count]', e.target).forEach(countUp);
    }), { threshold: 0.01, rootMargin: '0px 0px -4% 0px' });
    $$('.rv, [data-split]').forEach(el => { if (!el.closest('.hero')) io.observe(el); });
  } else {
    $$('.rv, [data-split]').forEach(el => el.classList.add('in'));
  }

  /* ---------- hero: eyes follow the pointer ---------- */
  const eyes = $('.hero .eyes'), heroSvg = $('.hero__svg');
  if (eyes && !rm && matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', e => {
      const r = heroSvg.getBoundingClientRect(); if (r.bottom < 0) return;
      const cx = r.left + r.width * 0.46, cy = r.top + r.height * 0.48;
      const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy) || 1, m = Math.min(5, d / 60);
      eyes.setAttribute('transform', `translate(${(dx / d * m).toFixed(2)} ${(dy / d * m).toFixed(2)})`);
    }, { passive: true });
  }

  /* ---------- bath scene ---------- */
  const bath = $('#bath'), bathBar = $('.bath__bar'), steps = $$('.step'), bubblesG = $('#bubbles'), sparksG = $('#sparks');
  const mud = $('#mud'), shower = $('#shower'), drops = $('#drops'), fluff = $('#fluffG'), eOpen = $('#eyesOpen'), eHappy = $('#eyesHappy');
  const B = [[100,120,30],[300,125,30],[160,70,26],[245,66,28],[130,130,22],[170,98,18],[215,88,24],[265,120,20],[300,165,16],[104,185,20],[150,250,26],[250,244,24],[205,262,18],[80,230,16],[322,226,22],[130,282,14],[276,286,16],[200,56,14],[60,150,12],[342,108,12],[118,226,28],[290,232,30],[200,228,24],[72,276,20]];
  const bubs = B.map(([x, y, r], i) => {
    const g = document.createElementNS(NS, 'g');
    const c = document.createElementNS(NS, 'circle'); c.setAttribute('r', r); c.setAttribute('fill', '#fff'); c.setAttribute('fill-opacity', '.92'); c.setAttribute('stroke', '#8CC4F5'); c.setAttribute('stroke-width', '3.5');
    const h = document.createElementNS(NS, 'circle'); h.setAttribute('r', r * .22); h.setAttribute('cx', -r * .4); h.setAttribute('cy', -r * .4); h.setAttribute('fill', '#CFE6FF');
    g.append(c, h); bubblesG.appendChild(g); return { g, x, y, r, d: (i % 8) / 8 };
  });
  const S = [[70,86,1],[338,70,.8],[44,250,.7],[350,196,1],[196,24,.8]];
  const sparks = S.map(([x, y, k]) => {
    const p = document.createElementNS(NS, 'path'); p.setAttribute('d', 'M0-18l5 13 13 5-13 5-5 13-5-13-13-5 13-5Z');
    p.setAttribute('fill', '#FFF0B0'); p.setAttribute('stroke', '#3A2845'); p.setAttribute('stroke-width', '3'); p.setAttribute('stroke-linejoin', 'round');
    sparksG.appendChild(p); return { p, x, y, k };
  });
  let curStep = -1;
  function setBath(p) {
    const grow = (a, b) => easeOut(range(p, a, b));
    mud.setAttribute('opacity', (1 - range(p, 0.22, 0.5)).toFixed(3));
    const out = range(p, 0.58, 0.8);
    bubs.forEach(b => {
      const s = easeOut(range(p, 0.2 + b.d * 0.2, 0.42 + b.d * 0.2)) * (1 - out * .15);
      const y = b.y - out * (90 + b.d * 90), o = 1 - range(out, 0.55 + b.d * .3, 1);
      b.g.setAttribute('transform', `translate(${b.x} ${y.toFixed(1)}) scale(${s.toFixed(3)})`);
      b.g.setAttribute('opacity', o.toFixed(3));
    });
    const sh = range(p, 0.5, 0.58) * (1 - range(p, 0.78, 0.84));
    shower.setAttribute('opacity', sh.toFixed(3));
    drops.setAttribute('stroke-dashoffset', (-(p * 900) % 32).toFixed(1));
    const f = grow(0.78, 1);
    fluff.setAttribute('transform', `scale(${(1 + f * 0.1).toFixed(3)})`);
    eOpen.setAttribute('opacity', p > 0.55 ? 0 : 1); eHappy.setAttribute('opacity', p > 0.55 ? 1 : 0);
    sparks.forEach((s, i) => {
      const k = easeOut(range(p, 0.8 + i * 0.03, 0.95 + i * 0.01)) * s.k;
      s.p.setAttribute('transform', `translate(${s.x} ${s.y}) rotate(${(k * 40).toFixed(1)}) scale(${k.toFixed(3)})`);
    });
    bathBar.style.transform = `scaleX(${p.toFixed(4)})`;
    const idx = p < 0.25 ? 0 : p < 0.5 ? 1 : p < 0.78 ? 2 : 3;
    if (idx !== curStep) { curStep = idx; steps.forEach((el, i) => { el.classList.toggle('is-on', i === idx); el.classList.toggle('is-past', i < idx); }); }
  }
  if (rm) { setBath(1); } else setBath(0);

  /* ---------- day sequence ---------- */
  const DAY0 = 600, DAYLEN = 540;
  const m = (h, mm) => h * 60 + mm;
  const T = { dog: ['อาบน้ำน้องหมาเล็ก', '#CFE6FF', '#i-dog'], cat: ['อาบน้ำน้องแมว', '#FFC2D4', '#i-cat'], cut: ['อาบน้ำและตัดขน', '#FFD98A', '#i-scissors'], spa: ['สปาขนนุ่ม', '#FF8FB1', '#i-spa'] };
  const SL = [
    ['spa', m(10, 0), m(12, 0)], ['dog', m(12, 0), m(12, 45)], [null, m(12, 45), m(13, 0)], ['cat', m(13, 0), m(14, 0)],
    ['cut', m(14, 0), m(15, 30)], [null, m(15, 30), m(15, 45)], ['dog', m(15, 45), m(16, 30)], ['cat', m(16, 30), m(17, 30)],
    [null, m(17, 30), m(18, 0)], ['cat', m(18, 0), m(19, 0)]
  ];
  const fmt = t => String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0');
  const day = $('#day'), bar = $('#trackBar'), mark = $('#trackMark'), clockT = $('#clockT'), card = $('#slotCard');
  const cells = SL.map(([k, a, b]) => {
    const i = document.createElement('i');
    i.style.left = ((a - DAY0) / DAYLEN * 100) + '%'; i.style.width = ((b - a) / DAYLEN * 100) + '%';
    if (k) i.style.setProperty('--c', T[k][1]); else i.className = 'free';
    bar.appendChild(i); return i;
  });
  let curSlot = -2, trackW = 0;
  const measure = () => { trackW = bar.clientWidth; };
  function setDay(p) {
    const t = DAY0 + p * DAYLEN, tm = Math.min(DAY0 + DAYLEN, Math.floor(t));
    clockT.textContent = fmt(tm);
    mark.style.transform = `translateX(${(p * trackW).toFixed(1)}px)`;
    let idx = SL.findIndex(([, a, b]) => t >= a && t < b); if (idx < 0) idx = SL.length - 1;
    SL.forEach(([k, a, b], i) => { if (k) cells[i].style.setProperty('--f', clamp((t - a) / (b - a)).toFixed(3)); });
    if (idx !== curSlot) {
      curSlot = idx; const [k, a, b] = SL[idx];
      $('#slotT').textContent = k ? T[k][0] : 'ช่วงว่าง';
      $('#slotR').textContent = `${fmt(a)} ถึง ${fmt(b)} น.`;
      $('#slotN').textContent = k ? 'ช่างอยู่กับน้องตัวเดียว ไม่มีตัวอื่นรอ' : 'ช่างว่าง คิวช่วงนี้จองได้';
      $('.slotcard__ico use').setAttribute('href', k ? T[k][2] : '#i-paw');
      card.classList.remove('pop'); void card.offsetWidth; card.classList.add('pop');
    }
  }
  if (rm) { cells.forEach((c, i) => SL[i][0] && c.style.setProperty('--f', 1)); } else { measure(); setDay(0); }

  /* ---------- scroll loop ---------- */
  const top = $('#top'), dock = $('#dock'), bubble = $('.dock__bubble');
  const links = $$('a[data-sec]', dock), secs = links.map(a => document.getElementById(a.dataset.sec));
  const layers = $$('[data-depth]');
  let ticking = false, curNav = -2;
  function frame() {
    ticking = false;
    const y = scrollY, vh = innerHeight;
    top.classList.toggle('is-solid', y > 20);
    if (!rm) {
      if (y < vh * 1.3) layers.forEach(l => l.style.transform = `translateY(${(-y * l.dataset.depth).toFixed(1)}px)`);
      let r = bath.getBoundingClientRect(); setBath(clamp(-r.top / (r.height - vh)));
      r = day.getBoundingClientRect(); setDay(clamp(-r.top / (r.height - vh)));
    }
    let nav = -1; const line = vh * 0.45;
    secs.forEach((s, i) => { const r = s.getBoundingClientRect(); if (r.top <= line && r.bottom > line) nav = i; });
    if (nav !== curNav) {
      curNav = nav;
      links.forEach((a, i) => i === nav ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
      bubble.style.opacity = nav < 0 ? 0 : 1;
      if (nav >= 0) bubble.style.transform = `translateX(${nav * 100}%)`;
    }
  }
  const req = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', () => { measure(); req(); });
  frame();
})();
