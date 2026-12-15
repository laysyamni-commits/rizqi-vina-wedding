/*
 * app.js: screens, routes, scale, music and RSVP storage.
 * Routes: #/ (pembuka), #/kartu, #/undangan, #/hadiah, #/rsvp
 */
(function () {
  'use strict';
  const CONFIG = window.CONFIG || {};

  /* ---------- music ---------- */
  const audio = document.getElementById('bgm');
  let failed = false;      // the song file is missing or broken
  let userPaused = false;  // the guest paused the song with the music button
  let fadeTimer = 0;
  const Music = {
    available: false,
    on: false,
    subs: [],
    listen(fn) { this.subs.push(fn); },
    emit() { this.subs.forEach((fn) => fn()); },
    // Start the song. Call it inside a tap or click: browsers block sound without one.
    play(fade) {
      if (failed || !audio.paused) return;
      userPaused = false;
      clearInterval(fadeTimer);
      if (fade) {
        audio.volume = 0;
        fadeTimer = setInterval(() => {
          audio.volume = Math.min(1, audio.volume + 0.04);
          if (audio.volume >= 1) clearInterval(fadeTimer);
        }, 100); // about 2.5 seconds from silent to full
      } else {
        audio.volume = 1;
      }
      const p = audio.play();
      if (p && p.catch) p.catch(() => {});
    },
    pause() { userPaused = true; audio.pause(); },
    toggle() { if (this.on) this.pause(); else this.play(); }
  };
  audio.addEventListener('loadedmetadata', () => { Music.available = true; Music.emit(); });
  // The song can finish loading before this script runs.
  if (audio.readyState >= 1) Music.available = true;
  audio.addEventListener('error', () => { failed = true; Music.available = false; Music.emit(); });
  audio.addEventListener('play', () => { Music.on = true; Music.emit(); });
  audio.addEventListener('pause', () => { Music.on = false; Music.emit(); });
  // A guest who opens a later page directly (or reloads) gets the song at the first tap.
  ['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, (e) => {
    // The music button handles its own tap.
    if (e.composedPath().some((n) => n.classList && n.classList.contains('vinyl'))) return;
    if (location.hash && location.hash !== '#/' && !userPaused) Music.play(true);
  }, { capture: true }));
  let resumeOnShow = false;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { resumeOnShow = Music.on; if (Music.on) audio.pause(); }
    else if (resumeOnShow) { const p = audio.play(); if (p && p.catch) p.catch(() => {}); }
  });
  window.Music = Music;

  /* ---------- RSVP storage (Google Apps Script) ---------- */
  const DEMO_WISHES = [
    { name: 'Nadia & Fikri', tag: 'Hadir', text: 'Selamat menempuh hidup baru! Semoga menjadi keluarga yang sakinah, mawaddah, warahmah.' },
    { name: 'Tante Rini', tag: 'Hadir', text: 'Bahagia sekali melihat kalian. Semoga langgeng sampai kakek nenek.' },
    { name: 'Dimas', tag: 'Berhalangan', text: 'Maaf belum bisa datang, doa terbaik dari jauh untuk kalian berdua.' }
  ];
  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
  }
  window.Rsvp = {
    loadWishes() {
      if (!CONFIG.RSVP_URL) return Promise.resolve(DEMO_WISHES);
      const url = CONFIG.RSVP_URL + (CONFIG.RSVP_URL.includes('?') ? '&' : '?') + 'action=wishes&limit=' + (CONFIG.MAX_WISHES || 50);
      return withTimeout(fetch(url).then((r) => r.json()), 12000)
        .then((d) => (Array.isArray(d.wishes) ? d.wishes : []))
        .catch(() => []);
    },
    send(entry) {
      if (!CONFIG.RSVP_URL) return new Promise((ok) => setTimeout(ok, 600));
      // Apps Script does not answer CORS preflight, so send a simple text/plain request.
      return withTimeout(fetch(CONFIG.RSVP_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(entry)
      }), 15000);
    }
  };

  /* ---------- scale: the screens are drawn at 390 px wide ---------- */
  function fit() {
    const w = Math.min(window.innerWidth, 440);
    const z = w / 390;
    const zo = Math.min(window.innerWidth / 390, window.innerHeight / 844);
    document.documentElement.style.setProperty('--z', z.toFixed(4));
    document.documentElement.style.setProperty('--zo', Math.min(zo, 1.15).toFixed(4));
  }
  window.addEventListener('resize', fit);
  fit();

  /* ---------- screens and routes ---------- */
  const app = document.getElementById('app');
  const screens = {};
  const byRoute = {};
  document.querySelectorAll('template[id^="tpl-"]').forEach((tpl) => {
    const id = tpl.id.slice(4);
    const host = document.createElement('section');
    host.className = 'view';
    host.dataset.view = id;
    app.appendChild(host);
    screens[id] = { id, tpl, host, page: null, scroll: 0 };
    byRoute[tpl.dataset.route] = id;
  });

  const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- motion inside each screen ---------- */
  const FX_CSS = `
    [data-fx-rv]{opacity:0;translate:0 50px;transition:opacity 2.4s ease,translate 2.8s cubic-bezier(.16,.8,.24,1)}
    [data-fx-rv="in"]{opacity:1;translate:none}
    [data-fx-rv]:has(.track){translate:none}
    [data-fx-d="1"]{transition-delay:.35s}[data-fx-d="2"]{transition-delay:.7s}[data-fx-d="3"]{transition-delay:1.05s}
    [data-fx-d="4"]{transition-delay:1.4s}[data-fx-d="5"]{transition-delay:1.75s}[data-fx-d="6"]{transition-delay:2.1s}
    img[data-fx-img]{transition:opacity 1.8s ease}
    img[data-fx-img="wait"]{opacity:0}
    @media (prefers-reduced-motion: reduce){[data-fx-rv]{opacity:1;translate:none;transition:none}img[data-fx-img="wait"]{opacity:1}}`;

  // The opener: the seal glows, the text fades, and the envelope slowly zooms in to the seal.
  const OPEN_CSS = `
    :host(.opening) .env-bg{transform-origin:195px 480px;animation:fx-open 2s cubic-bezier(.55,0,.35,1) forwards}
    :host(.opening) .rise,:host(.opening) .env-bg>p{opacity:0!important;translate:0 -12px;transition:opacity .7s ease,translate .7s ease}
    :host(.opening) .petal{opacity:0!important;transition:opacity .6s ease}
    :host(.opening) .seal{pointer-events:none}
    :host(.opening) .seal .ring{animation:fx-glow 1.1s ease-out forwards}
    @keyframes fx-open{0%{transform:none}30%{transform:scale(1.03)}100%{transform:scale(2.1);filter:blur(1.5px)}}
    @keyframes fx-glow{0%{box-shadow:0 0 0 0 rgba(232,207,154,.9)}60%{box-shadow:0 0 30px 14px rgba(232,207,154,.55)}100%{box-shadow:0 0 60px 40px rgba(232,207,154,0)}}`;

  // Elements fade up one by one when they scroll into view.
  function reveal(el, n) {
    if (el.getAttribute('data-fx-rv') !== '') return;
    revealer.unobserve(el);
    el.setAttribute('data-fx-d', String(Math.min(6, n)));
    el.setAttribute('data-fx-rv', 'in');
    // Give the element its own transitions back when it is done.
    setTimeout(() => { el.removeAttribute('data-fx-rv'); el.removeAttribute('data-fx-d'); }, 5500);
  }
  const revealer = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    let n = 0;
    entries.forEach((en) => { if (en.isIntersecting) reveal(en.target, n++); });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0 }) : null;
  // At the end of a page the last items cannot scroll up past the trigger line: show them all.
  window.addEventListener('scroll', () => {
    if (!revealer || window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 4) return;
    const s = current && screens[current];
    if (!s || !s.shadow) return;
    let n = 0;
    s.shadow.querySelectorAll('[data-fx-rv=""]').forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) reveal(el, n++);
    });
  }, { passive: true });

  function revealUnits(s, root) {
    const paper = root.firstElementChild;
    if (!paper) return [];
    let units;
    if (s.id === 'kartu') units = [...paper.children];
    else {
      const sections = [...paper.children].filter((el) => el.localName === 'section');
      units = sections.length < 2 ? [...paper.children] : sections.flatMap((sec) => [...sec.children]);
    }
    // A plain layout box (flex or grid, no background, no border) shows its items one by one.
    const split = (el, depth) => {
      const cs = getComputedStyle(el);
      const kids = [...el.children].filter((k) => k.localName !== 'style');
      const plain = cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.backgroundImage === 'none' && parseFloat(cs.borderTopWidth) === 0;
      const layout = /flex|grid/.test(cs.display);
      if (depth < 2 && plain && layout && kids.length > 1 && !el.matches('.track, a, button') && !el.querySelector('.track, .dock')) {
        return kids.flatMap((k) => split(k, depth + 1));
      }
      return [el];
    };
    return units.flatMap((el) => split(el, 0));
  }

  function addMotion(s, root) {
    const fx = document.createElement('style');
    fx.textContent = s.id === 'pembuka' ? OPEN_CSS : FX_CSS;
    s.shadow.appendChild(fx);
    if (s.id === 'pembuka') return;
    if (revealer && !REDUCE.matches) {
      revealUnits(s, root).forEach((el) => {
        if (el.localName === 'style' || el.localName === 'script') return;
        if (el.matches('.dock, .pop') || el.querySelector('.dock')) return;
        if (el.style.opacity || el.style.transition) return;
        const pos = getComputedStyle(el).position;
        if (pos === 'sticky' || pos === 'fixed') return;
        el.setAttribute('data-fx-rv', '');
        revealer.observe(el);
      });
    }
    // Photos fade in when they finish loading.
    root.querySelectorAll('img').forEach((img) => {
      if (img.complete || img.style.opacity) return;
      img.setAttribute('data-fx-img', 'wait');
      const done = () => img.setAttribute('data-fx-img', 'ok');
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  }

  /* ---------- open the envelope slowly ---------- */
  const veil = document.createElement('div');
  veil.className = 'veil';
  veil.setAttribute('aria-hidden', 'true');
  document.body.appendChild(veil);
  let opening = false;
  function openEnvelope(host) {
    if (opening) return;
    opening = true;
    Music.play(true); // the song starts at the tap on the seal, and fades in
    if (REDUCE.matches) { location.hash = '#/kartu'; opening = false; return; }
    host.classList.add('opening');
    setTimeout(() => veil.classList.add('on'), 900);       // fade to cream
    setTimeout(() => {
      quiet = true;
      location.hash = '#/kartu';                             // change page behind the veil
      setTimeout(() => { veil.classList.remove('on'); host.classList.remove('opening'); opening = false; }, 120);
    }, 2000);
  }

  function mountScreen(s) {
    const shadow = s.host.attachShadow({ mode: 'open' });
    const content = s.tpl.content;
    const style = content.querySelector('style');
    if (style) shadow.appendChild(style.cloneNode(true));
    const body = document.createElement('template');
    for (const n of content.childNodes) if (n !== style) body.content.appendChild(n.cloneNode(true));
    const root = document.createElement('div');
    shadow.appendChild(root);
    s.shadow = shadow;
    s.page = window.DC.mount(root, body, window.Pages[s.id]);
    addMotion(s, root);

    shadow.addEventListener('click', (e) => {
      const a = e.composedPath().find((n) => n.tagName === 'A');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (href.startsWith('#') && !href.startsWith('#/')) {
        // section link inside the screen, e.g. the bottom menu
        e.preventDefault();
        const target = shadow.getElementById(href.slice(1));
        if (target) scrollToEl(target);
        return;
      }
      if (s.id === 'pembuka' && href === '#/kartu') { e.preventDefault(); openEnvelope(s.host); }
    });
  }

  /* ---------- smooth scrolling ---------- */
  // Eased scroll to a position: same speed in every browser, and it can stop at any time.
  let anim = 0;
  function stopScroll() { if (anim) cancelAnimationFrame(anim); anim = 0; }
  function glideTo(top, ms) {
    stopScroll();
    const from = window.scrollY, dist = top - from, t0 = performance.now();
    if (REDUCE.matches || Math.abs(dist) < 2) { window.scrollTo(0, top); return; }
    const ease = (t) => 1 - Math.pow(1 - t, 4);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      window.scrollTo(0, from + dist * ease(t));
      anim = t < 1 ? requestAnimationFrame(step) : 0;
    };
    anim = requestAnimationFrame(step);
  }
  function scrollToEl(el) {
    const top = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY));
    const ms = Math.min(2200, 900 + Math.abs(top - window.scrollY) * 0.35);
    glideTo(top, ms);
  }
  // A touch or a key press from the guest stops an eased scroll.
  ['touchstart', 'keydown', 'mousedown'].forEach((t) => window.addEventListener(t, stopScroll, { passive: true }));

  // Mouse wheel on desktop: glide between wheel steps. Touch pads and phones keep native scrolling.
  (function smoothWheel() {
    if (!window.matchMedia('(pointer: fine)').matches) return;
    let target = window.scrollY, cur = target, raf = 0;
    const maxY = () => document.documentElement.scrollHeight - window.innerHeight;
    function innerScroll(path, dy) {
      for (const n of path) {
        if (!(n instanceof Element) || n === document.body) break;
        if (n.getAttribute('aria-modal') === 'true') return true;
        if (n.localName === 'textarea' || n.localName === 'select') return true;
        const oy = getComputedStyle(n).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) {
          if (dy < 0 && n.scrollTop > 0) return true;
          if (dy > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 1) return true;
        }
      }
      return false;
    }
    function step() {
      cur += (target - cur) * 0.07;
      if (Math.abs(target - cur) < 0.6) cur = target;
      window.scrollTo(0, cur);
      raf = cur === target ? 0 : requestAnimationFrame(step);
    }
    window.addEventListener('wheel', (e) => {
      if (REDUCE.matches || e.ctrlKey || e.defaultPrevented) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      const dy = e.deltaY * (e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1);
      if (e.deltaMode === 0 && Math.abs(dy) < 40) return; // touch pad: already smooth
      if (innerScroll(e.composedPath(), dy)) return;
      e.preventDefault();
      stopScroll();
      if (!raf) target = cur = window.scrollY;
      target = Math.max(0, Math.min(maxY(), target + dy));
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: false });
    window.addEventListener('scroll', () => { if (!raf) target = cur = window.scrollY; }, { passive: true });
  })();

  /* ---------- page changes ---------- */
  let current = null;
  let quiet = false;
  function swap(id) {
    if (current) { screens[current].scroll = window.scrollY; screens[current].host.classList.remove('on'); }
    const s = screens[id];
    if (!s.page) mountScreen(s);
    s.host.classList.add('on');
    document.body.classList.toggle('on-pembuka', id === 'pembuka');
    window.scrollTo({ top: s.scroll || 0, behavior: 'instant' });
    current = id;
  }
  function show() {
    const id = byRoute[location.hash || '#/'] || byRoute[(location.hash || '').replace(/\/$/, '')] || 'pembuka';
    if (current === id) return;
    stopScroll();
    // Cross-fade between pages where the browser supports view transitions.
    const useVt = !quiet;
    quiet = false;
    if (useVt && current && document.startViewTransition && !REDUCE.matches) {
      document.documentElement.classList.add('vt');
      document.startViewTransition(() => swap(id));
    } else {
      swap(id);
    }
  }
  window.addEventListener('hashchange', show);
  show();
})();
