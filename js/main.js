/* ==========================================================================
   MAIN - interactions du portfolio
   ========================================================================== */
(function () {
  'use strict';

  const D = window.PORTFOLIO;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------------
     Mode lisible : bouton de l'en-tête, choix gardé d'une visite à l'autre
     ------------------------------------------------------------------ */
  (function () {
    const root = document.documentElement;
    const btn = document.getElementById('a11y-toggle');
    if (!btn) return;
    const live = document.createElement('p');
    live.className = 'sr-only'; live.setAttribute('aria-live', 'polite');
    document.body.appendChild(live);
    const sync = () => {
      const on = root.classList.contains('a11y');
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.title = on ? 'Revenir au mode animé' : 'Mode lisible';
    };
    sync();
    btn.addEventListener('click', () => {
      const on = root.classList.toggle('a11y');
      try { localStorage.setItem('a11y', on ? '1' : '0'); } catch (e) {}
      sync();
      live.textContent = on ? 'Mode lisible activé : site figé, animations coupées.' : 'Mode lisible désactivé.';
    });
  })();
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const L = window.Liquid || { setPalette() {}, stir() {}, chaos() {}, onPalette() {} };
  const IMG = 'assets/img/';

  /* ------------------------------------------------------------------
     Découpe des titres en lettres
     ------------------------------------------------------------------ */
  // Chaque mot est regroupé dans un .word insécable : le navigateur ne peut plus
  // couper entre deux lettres (sinon une lettre se retrouve seule à la ligne).
  function split(el) {
    // data-break="n" : coupure possible après n lettres (le HTML garde le mot entier, lisible par les robots)
    const brk = parseInt(el.dataset.break, 10);
    const raw = el.textContent;
    const text = brk > 0 ? raw.slice(0, brk) + '|' + raw.slice(brk) : raw;
    el.textContent = '';
    // texte lisible gardé dans un span masqué (aria-label est interdit sur un span)
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = text.replace(/\|/g, '').replace(/\s+/g, ' ').trim();
    el.appendChild(sr);
    let i = 0, word = null;
    for (const ch of text) {
      if (ch === '|') { word = null; const br = document.createElement('span'); br.className = 'br'; el.appendChild(br); continue; }
      if (/[ \t\n\r]/.test(ch)) { word = null; el.appendChild(document.createTextNode(' ')); continue; }
      if (!word) {
        word = document.createElement('span');
        word.className = 'word';
        word.setAttribute('aria-hidden', 'true');
        el.appendChild(word);
      }
      const s = document.createElement('span');
      s.className = 'char';
      s.textContent = ch;
      s.style.setProperty('--i', i++);
      word.appendChild(s);
    }
  }
  $$('[data-split]').forEach(split);

  // Un titre dont le mot le plus long dépasse la largeur disponible rétrécit.
  function fitTitles() {
    $$('.sec-title, .contact-title').forEach(el => {
      el.style.fontSize = '';
      const avail = el.clientWidth;
      const widest = Math.max(0, ...$$('.word', el).map(w => w.offsetWidth));
      if (!avail || !widest || widest <= avail * 0.98) return;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      el.style.fontSize = (fs * avail * 0.98 / widest) + 'px';
    });
  }
  fitTitles();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTitles);
  window.addEventListener('resize', fitTitles);

  /* ------------------------------------------------------------------
     Ajustement du nom du hero à la largeur
     ------------------------------------------------------------------ */
  const heroName = $('.hero-name');
  function fitHero() {
    if (!heroName) return;
    const line = $('.line-1', heroName);
    heroName.style.fontSize = '';
    const avail = heroName.parentElement.clientWidth - parseFloat(getComputedStyle(heroName.parentElement).paddingLeft) * 2;
    const w = line.scrollWidth;
    if (!w) return;
    const fs = parseFloat(getComputedStyle(heroName).fontSize);
    heroName.style.fontSize = Math.min(fs * (avail / w) * 0.995, 260) + 'px';
  }
  fitHero();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHero);
  window.addEventListener('resize', fitHero);

  /* ------------------------------------------------------------------
     Loader
     ------------------------------------------------------------------ */
  const loader = $('#loader');
  const pctEl = $('#loader-pct');
  const bar = $('.loader-bar span');
  let loaded = false, pct = 0;
  window.addEventListener('load', () => { loaded = true; });
  setTimeout(() => { loaded = true; }, 2600);
  function tickLoader() {
    const target = loaded ? 100 : 86;
    pct = Math.min(target, pct + (loaded ? 6 : 2.2) * Math.random() + 0.6);
    pctEl.textContent = Math.round(pct) + '%';
    bar.style.width = pct + '%';
    if (pct >= 100) { setTimeout(endLoader, 160); return; }
    setTimeout(tickLoader, reduceMotion ? 5 : 26);
  }
  function endLoader() {
    loader.classList.add('done');
    setTimeout(() => loader.classList.add('gone'), 1100);
    startHero();
  }
  tickLoader();

  /* ------------------------------------------------------------------
     Hero : apparition + lettres « gelée » au survol
     ------------------------------------------------------------------ */
  let heroStarted = false;
  function startHero() {
    if (heroStarted) return;
    heroStarted = true;
    $$('[data-split]', $('#hero')).forEach(el => el.classList.add('split-in'));
    setTimeout(armJelly, 1700);
    L.stir(1.5);
  }

  // Les lettres se déforment comme un liquide à l'approche du curseur.
  const heroSection = $('#hero');
  const jelly = $$('.hero-name .char').map(el => ({ el, line: el.closest('.line'), x: 0, y: 0, w: 0, h: 0, ty: 0, y0: 0, sy: 1 }));
  let heroPointer = null, heroVisible = true, jellyActive = false, jellyReady = false;
  function measureJelly() {
    jelly.forEach(j => { j.x = j.el.offsetLeft; j.y0 = j.el.offsetTop; j.w = j.el.offsetWidth; j.h = j.el.offsetHeight; });
  }
  function armJelly() {
    // après l'animation d'entrée, on reprend la main sur la transformation
    jelly.forEach(j => { j.el.style.transition = 'none'; });
    measureJelly();
    jellyReady = true;
  }
  if (heroName && finePointer && !reduceMotion) {
    window.addEventListener('pointermove', e => { heroPointer = { x: e.clientX, y: e.clientY }; if (heroVisible && jellyReady) startJelly(); }, { passive: true });
    new IntersectionObserver(es => { heroVisible = es[0].isIntersecting; }).observe(heroName);
    window.addEventListener('resize', () => { if (jellyReady) setTimeout(measureJelly, 150); });
  }
  function startJelly() { if (!jellyActive) { jellyActive = true; requestAnimationFrame(jellyLoop); } }
  function jellyLoop() {
    let moving = false;
    const hr = heroSection.getBoundingClientRect();
    const sigma = Math.max(110, window.innerWidth * 0.085);
    jelly.forEach(j => {
      // _py : décalage de la ligne par la parallaxe (offsetTop ne le voit pas)
      const cx = hr.left + j.x + j.w / 2, cy = hr.top + j.y0 + j.h / 2 + ((j.line && j.line._py) || 0);
      const dx = heroPointer.x - cx, dy = heroPointer.y - cy;
      const inf = Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
      const ty = -inf * j.h * 0.11, tsy = 1 + inf * 0.24;   // pas d’inclinaison : elle ressemblerait à de l’italique
      j.ty = lerp(j.ty, ty, 0.16); j.sy = lerp(j.sy, tsy, 0.16);
      if (Math.abs(j.ty - ty) > 0.05 || Math.abs(j.sy - tsy) > 0.001) moving = true;
      j.el.style.transform = `translateY(${j.ty.toFixed(2)}px) scaleY(${j.sy.toFixed(3)})`;
    });
    if (moving) requestAnimationFrame(jellyLoop); else jellyActive = false;
  }

  // petit coup de « liquéfier » sur GASQ au survol
  const disp = $('#disp');
  const outlineWord = $('.hero-name .outline');
  let liquifyRaf = 0;
  function liquifyBurst(el, dispEl, peak, dur) {
    if (reduceMotion || !dispEl) return;
    cancelAnimationFrame(liquifyRaf);
    const t0 = performance.now();
    el.style.filter = `url(#${dispEl.parentElement.id})`;
    (function step(now) {
      const t = Math.min(1, (now - t0) / dur);
      dispEl.setAttribute('scale', (Math.sin(t * Math.PI) * peak).toFixed(1));
      if (t < 1) liquifyRaf = requestAnimationFrame(step);
      else { dispEl.setAttribute('scale', '0'); el.style.filter = ''; }
    })(t0);
  }
  if (outlineWord) outlineWord.addEventListener('pointerenter', () => liquifyBurst(outlineWord, disp, 38, 1100));

  /* ------------------------------------------------------------------
     Curseur
     ------------------------------------------------------------------ */
  const cursor = $('.cursor');
  const cursorLabel = $('.cursor-label');
  if (finePointer && cursor) {
    document.documentElement.classList.add('has-cursor');
    let cx = innerWidth / 2, cy = innerHeight / 2, tx = cx, ty = cy;
    window.addEventListener('pointermove', e => { tx = e.clientX; ty = e.clientY; cursor.classList.remove('hidden'); }, { passive: true });
    window.addEventListener('mouseout', e => { if (!e.relatedTarget) cursor.classList.add('hidden'); });
    (function loop() {
      cx = lerp(cx, tx, 0.22); cy = lerp(cy, ty, 0.22);
      cursor.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
      requestAnimationFrame(loop);
    })();
    document.addEventListener('pointerover', e => {
      const t = e.target.closest('[data-cursor], a, button, .slot, .vcard, .frame');
      cursor.classList.remove('is-link', 'is-label');
      if (!t) return;
      const label = t.getAttribute('data-cursor');
      if (label && label !== 'go') { cursorLabel.textContent = label; cursor.classList.add('is-label'); }
      else cursor.classList.add('is-link');
    });
  }

  /* ------------------------------------------------------------------
     Boutons magnétiques
     ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$('.magnetic').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.28;
        const y = (e.clientY - r.top - r.height / 2) * 0.38;
        el.style.transform = `translate(${x}px, ${y}px)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
  }

  /* ------------------------------------------------------------------
     Palettes du fond selon la section
     ------------------------------------------------------------------ */
  let sectionKey = 'hero', overridePal = null, appliedKey = '';
  function applyPalette() {
    const sec = D.sections[sectionKey] || D.sections.hero;
    const pal = overridePal ? overridePal.pal : sec.pal;
    const vein = overridePal ? overridePal.vein : sec.vein;
    const key = pal.join() + vein;
    if (key === appliedKey) return;
    appliedKey = key;
    L.setPalette(pal, { vein });
  }
  function setOverride(p) { overridePal = p; applyPalette(); }

  const navLinks = $$('.nav-links a');
  const visible = new Set();
  const secEls = $$('[data-section]');
  const secObserver = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
    let pick = null;
    secEls.forEach(el => { if (visible.has(el)) pick = el; });   // le plus profond / le dernier dans le DOM
    if (!pick) return;
    sectionKey = pick.dataset.section;
    applyPalette();
    const navKey = { presse: 'photo', master: 'projets', please: 'projets' }[sectionKey] || sectionKey;
    navLinks.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + navKey));
  }, { rootMargin: '-49% 0px -49% 0px' });
  secEls.forEach(el => secObserver.observe(el));

  /* ------------------------------------------------------------------
     Barre de progression + nav mobile
     ------------------------------------------------------------------ */
  const progress = $('.progress span');
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    updateAtelier();
    parallax.update();
  }
  window.addEventListener('scroll', onScroll, { passive: true });

  const burger = $('#burger'), mm = $('#mobile-menu');
  burger.addEventListener('click', () => {
    const open = !mm.classList.contains('open');
    mm.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    mm.setAttribute('aria-hidden', !open);
  });
  $$('a', mm).forEach(a => a.addEventListener('click', () => {
    mm.classList.remove('open'); burger.setAttribute('aria-expanded', 'false'); mm.setAttribute('aria-hidden', 'true');
  }));

  /* ------------------------------------------------------------------
     Apparitions au défilement
     ------------------------------------------------------------------ */
  $$('.gitlog .gl-row').forEach((r, i) => r.style.setProperty('--r', i));
  const revealObs = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target;
      if (el.hasAttribute('data-split')) el.classList.add('split-in');
      else el.classList.add('in');
      if (el.classList.contains('dq')) fillXP();
      revealObs.unobserve(el);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
  $$('.reveal').forEach(el => revealObs.observe(el));
  $$('[data-split]').forEach(el => { if (!el.closest('#hero')) revealObs.observe(el); });

  function fillXP() {
    $('#xp-fill').style.width = (10 / 14 * 100) + '%';
    countTo($('#xp-val'), 10, 1400);
  }
  function countTo(el, to, dur) {
    const t0 = performance.now();
    (function step(now) {
      const t = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - t, 3)));
      if (t < 1) requestAnimationFrame(step);
    })(t0);
  }

  /* ------------------------------------------------------------------
     Galerie vectorielle
     ------------------------------------------------------------------ */
  const vgrid = $('#vgrid');
  vgrid.textContent = '';   // remplace la version statique (lisible sans JS, pour les moteurs)
  D.vectoriel.forEach((v, i) => {
    const fig = document.createElement('figure');
    fig.className = 'vcard' + (v.wide ? ' wide' : '');
    fig.tabIndex = 0;
    fig.setAttribute('aria-label', `${v.title} - ouvrir et décompiler`);
    fig.dataset.cursor = 'décompiler';
    const sw = v.layers.map(([h, p]) => `<i style="flex:${Math.max(p, 2)};background:${h}"></i>`).join('');
    fig.innerHTML = `
      <img src="${IMG}vectoriel/${v.slug}-sm.jpg" alt="${v.title} - ${v.sub}" loading="lazy" width="${v.w}" height="${v.h}" />
      <figcaption class="vc-cap"><h3>${v.title}</h3><p>${v.sub}</p><div class="vc-sw">${sw}</div></figcaption>`;
    vgrid.appendChild(fig);

    fig.addEventListener('pointerenter', () => setOverride(v));
    fig.addEventListener('pointerleave', () => { if (!lb.open) setOverride(null); fig.style.removeProperty('--rx'); fig.style.removeProperty('--ry'); });
    fig.addEventListener('focus', () => setOverride(v));
    fig.addEventListener('blur', () => { if (!lb.open) setOverride(null); });
    if (finePointer && !reduceMotion) {
      fig.addEventListener('pointermove', e => {
        const r = fig.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        fig.style.setProperty('--rx', ((0.5 - y) * 9).toFixed(2) + 'deg');
        fig.style.setProperty('--ry', ((x - 0.5) * 11).toFixed(2) + 'deg');
      });
    }
    const open = e => openLightbox('vec', i, e);
    fig.addEventListener('click', open);
    fig.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e); } });
  });

  /* ------------------------------------------------------------------
     Atelier - défilement horizontal épinglé
     ------------------------------------------------------------------ */
  const atelier = $('#atelier');
  const track = $('#atelier-track');
  track.textContent = '';   // idem : version statique remplacée
  D.atelier.forEach((a, i) => {
    const fig = document.createElement('figure');
    fig.className = 'frame';
    fig.style.setProperty('--rot', (i % 2 ? 1.6 : -1.4) + 'deg');
    fig.style.width = `calc((min(52vh, 520px) - 74px) * ${a.ratio} + 28px)`;
    fig.dataset.cursor = 'voir';
    fig.tabIndex = 0;
    fig.setAttribute('aria-label', `${a.title} - ${a.tech}`);
    fig.innerHTML = `
      <div class="pic"><img src="${IMG}art/${a.src}-sm.jpg" alt="${a.title}, ${a.tech.toLowerCase()}" loading="lazy" />
      ${a.alt ? `<img class="alt" src="${IMG}art/${a.alt}-sm.jpg" alt="" loading="lazy" />` : ''}</div>
      <figcaption><b>${a.title}</b><span>${a.tech}</span></figcaption>`;
    fig.addEventListener('click', e => openLightbox('atelier', i, e));
    fig.addEventListener('keydown', e => { if (e.key === 'Enter') openLightbox('atelier', i, e); });
    track.appendChild(fig);
  });
  const mqDesktop = window.matchMedia('(min-width: 761px)');
  let atelierTravel = 0;
  function layoutAtelier() {
    if (!mqDesktop.matches) { atelier.style.height = ''; track.style.transform = ''; return; }
    atelierTravel = Math.max(0, track.scrollWidth - innerWidth);
    atelier.style.height = (atelierTravel + innerHeight * 1.15) + 'px';
    updateAtelier();
  }
  function updateAtelier() {
    if (!mqDesktop.matches || !atelierTravel) return;
    const top = atelier.offsetTop;
    const span = atelier.offsetHeight - innerHeight;
    const p = clamp((scrollY - top) / span, 0, 1);
    track.style.transform = `translate3d(${(-p * atelierTravel).toFixed(1)}px, 0, 0)`;
  }
  window.addEventListener('resize', layoutAtelier);
  window.addEventListener('load', layoutAtelier);
  setTimeout(layoutAtelier, 300);

  /* ------------------------------------------------------------------
     Studio photo (Scandal) - transition « liquéfiée »
     ------------------------------------------------------------------ */
  const studioImg = $('#studio-img');
  const studioSwitch = $('.studio-switch');
  const dispImg = $('#disp-img');
  let studioIdx = 2;
  // texte lisible sur la couleur de remplissage (foncé sur couleur claire, clair sur couleur foncée)
  const inkOn = hex => {
    const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#07030c' : '#fff';
  };
  // Chaque bouton contient un « liquide » de sa couleur (l'ancienne pastille), qui monte
  // pendant la pose de la prise affichée puis se vide quand on passe à la suivante.
  const studioBtns = D.scandal.map((s, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', i === studioIdx);
    b.style.setProperty('--c', s.pal[0]);
    b.style.setProperty('--fg', inkOn(s.pal[0]));
    b.innerHTML = `<span class="sw-lbl">${s.label}</span><span class="sw-fill" aria-hidden="true"><span class="sw-lbl">${s.label}</span></span>`;
    b.addEventListener('click', () => { setStudio(i); studioAuto.restart(); });
    studioSwitch.appendChild(b);
    const pre = new Image(); pre.src = `${IMG}photos/${s.src}-sm.jpg`;
    return { b, fill: $('.sw-fill', b), level: 0, phase: i * 1.7 };
  });

  // Défilement automatique des prises + niveau du liquide
  const studioAuto = (function () {
    const DUR = 5200;   // durée d'affichage d'une prise (ms)
    const studioCard = $('.studio');
    let t = 0, last = 0, raf = 0, visible = false, hover = false;
    const paused = () => hover || lb.open || document.documentElement.classList.contains('dossier-open');

    function draw(now) {
      studioBtns.forEach((o, i) => {
        const lv = clamp(o.level, 0, 1);
        if (lv <= 0.001) { o.fill.style.clipPath = 'inset(100% 0 0 0)'; return; }
        if (lv >= 0.999) { o.fill.style.clipPath = 'none'; return; }
        // surface ondulée : la vague est plus forte à mi-hauteur, nulle vide ou plein
        const amp = 9 * Math.sin(Math.PI * lv) + 2;
        const base = (1 - lv) * 100;
        const pts = ['0% 100%', '100% 100%'];
        for (let k = 12; k >= 0; k--) {
          const x = k / 12;
          const y = base + amp * Math.sin(x * Math.PI * 2.2 + now / 260 + o.phase) * 0.5
                         + amp * Math.sin(x * Math.PI * 4.1 - now / 410 + o.phase) * 0.25;
          pts.push(`${(x * 100).toFixed(1)}% ${clamp(y, -5, 105).toFixed(1)}%`);
        }
        o.fill.style.clipPath = `polygon(${pts.join(',')})`;
      });
    }
    function loop(now) {
      raf = 0;
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      if (!paused()) t += dt / DUR;
      if (t >= 1) { t = 0; setStudio((studioIdx + 1) % studioBtns.length); }
      studioBtns.forEach((o, i) => {
        // la prise affichée se remplit au rythme du minuteur, les autres se vident
        o.level = i === studioIdx
          ? (o.level > t ? Math.max(t, o.level - dt / 260) : t)
          : Math.max(0, o.level - dt / 380);
      });
      draw(now);
      if (visible) raf = requestAnimationFrame(loop);
    }
    function start() { if (!raf) { last = 0; raf = requestAnimationFrame(loop); } }

    if (reduceMotion) {
      // pas de défilement automatique : la prise choisie est simplement pleine
      const still = () => { studioBtns.forEach((o, i) => { o.level = i === studioIdx ? 1 : 0; }); draw(0); };
      still();
      return { restart: still };
    }
    studioCard.addEventListener('pointerenter', () => { hover = true; });
    studioCard.addEventListener('pointerleave', () => { hover = false; });
    // pause au clavier seulement (un clic/tap laisse le focus sur le bouton)
    studioCard.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) hover = true; });
    studioCard.addEventListener('focusout', () => { hover = false; });
    new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) start(); }, { threshold: 0.25 }).observe(studioCard);
    draw(0);
    return { restart() { t = 0; } };
  })();

  function setStudio(i) {
    if (i === studioIdx) return;
    studioIdx = i;
    const s = D.scandal[i];
    $$('button', studioSwitch).forEach((b, j) => b.setAttribute('aria-selected', j === i));
    D.sections.photo.pal = s.pal;
    if (sectionKey === 'photo') applyPalette();
    $('.studio-stage').style.background = `radial-gradient(circle at 50% 45%, ${s.pal[0]}55, transparent 62%)`;
    if (reduceMotion) { studioImg.src = `${IMG}photos/${s.src}-sm.jpg`; return; }
    liquifyBurst(studioImg, dispImg, 120, 900);
    studioImg.animate([{ opacity: 1 }, { opacity: 0.15 }, { opacity: 1 }], { duration: 900, easing: 'ease-in-out' });
    setTimeout(() => { studioImg.src = `${IMG}photos/${s.src}-sm.jpg`; studioImg.alt = s.src === 'demo' ? "Making-of : l'installation lumière et l'appareil photo" : `Packshot du parfum Scandal - ${s.label}`; }, 430);
    L.stir(1);
  }
  $('.studio-stage').addEventListener('click', e => openLightbox('studio', studioIdx, e));

  /* ------------------------------------------------------------------
     Inventaire
     ------------------------------------------------------------------ */
  const RAR = { Dev: '#5fe0d6', IA: '#b98cff', Création: '#ff4d4d', Bureautique: '#ffcc33', Langue: '#7ee08a', Libre: '#777' };
  // Logos officiels téléchargés dans assets/img/logos/ (sources : SOURCES.md du même dossier)
  const LOGOS = IMG + 'logos/';
  const ITEMS = [
    [['typescript.svg'], 'TypeScript', 'Dev', 'Du JavaScript typé, plus sûr à faire grandir.'],
    [['nextjs.svg'], 'Next.js', 'Dev', 'Framework React avec l’App Router, pour des applications web rapides.'],
    [['tailwindcss.svg'], 'Tailwind CSS', 'Dev', 'Des classes utilitaires pour monter une interface propre, vite.'],
    [['prisma.svg'], 'Prisma', 'Dev', 'ORM pour relier une application à sa base de données.'],
    [['git.svg', 'github.svg'], 'Git & GitHub', 'Dev', 'Versionner, documenter, publier. Mes dépôts : github.com/ChrisGasq.'],
    [['visualstudiocode.svg'], 'VS Code', 'Dev', 'L’éditeur du quotidien.'],
    [['claude-code.svg'], 'Claude Code', 'IA', 'Assistant de développement IA dans le terminal.'],
    [['codex.svg'], 'Codex', 'IA', 'L’agent de code IA d’OpenAI.'],
    [['moon-ai.png'], 'Moon AI', 'IA', 'L’IA de Stellarr studio, l’entreprise où je suis en alternance.'],
    [['photoshop.svg'], 'Photoshop', 'Création', 'Retouche, peinture numérique… et l’outil Fluidité qui a inspiré ce fond.'],
    [['illustrator.svg'], 'Illustrator', 'Création', 'Le vectoriel : silhouettes, aplats, marbrures.'],
    [['procreate.png'], 'Procreate', 'Création', 'Le dessin sur tablette, du croquis à l’encrage.'],
    [['openoffice.svg'], 'OpenOffice', 'Bureautique', 'Documents, tableurs, présentations.'],
    [['english.svg'], 'Anglais', 'Langue', 'Niveau intermédiaire.'],
    [null, 'Emplacement libre', 'Libre', 'Réservé à la prochaine compétence. L’alternance s’en charge.']
  ];
  const inv = $('#inv-grid'), invCat = $('#inv-cat'), invName = $('#inv-name'), invDesc = $('#inv-desc'), invInfo = $('#inv-info');
  inv.textContent = '';     // idem : version statique remplacée
  ITEMS.forEach(([logos, name, cat, desc]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'slot' + (cat === 'Libre' ? ' locked' : '');
    b.style.setProperty('--rar', RAR[cat]);
    const ico = logos
      ? `<span class="slot-ico${logos.length > 1 ? ' duo' : ''}${cat === 'Langue' ? ' flag' : ''}">` +
        logos.map(f => `<img src="${LOGOS}${f}" alt="" width="64" height="64" loading="lazy" decoding="async" draggable="false" />`).join('') +
        `</span>`
      : '<b>+</b>';
    b.innerHTML = `${ico}<small>${name}</small>`;
    b.setAttribute('aria-label', `${name} - ${cat}`);
    const show = () => {
      $$('.slot', inv).forEach(s => s.classList.remove('sel'));
      b.classList.add('sel');
      invInfo.style.setProperty('--rar', RAR[cat]);
      invCat.textContent = cat;
      scramble(invName, name);
      invDesc.textContent = desc;
    };
    b.addEventListener('pointerenter', show);
    b.addEventListener('focus', show);
    b.addEventListener('click', show);
    inv.appendChild(b);
  });
  function scramble(el, text) {
    if (reduceMotion) { el.textContent = text; return; }
    const glyphs = '<>/{}[]=+*01';   // signes étroits : le mot brouillé ne s'élargit pas
    let f = 0; const total = 14;
    clearInterval(el._s);
    el._s = setInterval(() => {
      f++;
      el.textContent = text.split('').map((c, i) => (c === ' ' || i < (f / total) * text.length) ? c : glyphs[Math.floor(Math.random() * glyphs.length)]).join('');
      if (f >= total) { clearInterval(el._s); el.textContent = text; }
    }, 28);
  }

  /* ------------------------------------------------------------------
     Visionneuse (+ décompilation en calques)
     ------------------------------------------------------------------ */
  const GROUPS = {
    vec: D.vectoriel.map(v => ({ type: 'vec', v })),
    atelier: D.atelier.map(a => ({ src: `${IMG}art/${a.src}.jpg`, ratio: a.ratio, kicker: 'Atelier : fait main', title: a.title, text: a.tech })),
    dq: [
      ['acceuil', 'Accueil', 'La liste des quêtes du jour, avec tri et filtres.'],
      ['nouvelle-mission', 'Nouvelle mission', 'Intitulé, date, heure, note et catégorie.'],
      ['themes', 'Thèmes', 'Huit ambiances : Héros, Nature, Démon, Pirate, Steampunk, Samouraï, Ancien, Cyberpunk.'],
      ['profil', 'Profil', 'Titre actuel, quêtes accomplies, séries, EXP totale et niveau.'],
      ['999', 'Admin LVL 999', 'Le compte administrateur, titre « Légende absolue », thème doré.']
    ].map(([s, t, x]) => ({ src: `${IMG}dailyquest/${s}.jpg`, ratio: 1080 / 2340, kicker: 'DailyQuest : écran', title: t, text: x })),
    live: [1, 2].map(n => ({ src: `${IMG}photos/granel-${n}.jpg`, ratio: 0.75, kicker: 'Photo : concert', title: 'Granel', text: 'Sur scène : lumière, fumée, mouvement.' })),
    fig: [{ src: `${IMG}photos/soldat-76-rouge.jpg`, ratio: 0.667, kicker: 'Photo : figurine', title: 'Soldat 76', text: 'Une figurine, une seule source de lumière rouge.' }],
    press: [1, 2, 3].map(n => ({ src: `${IMG}articles/mon-premier-${n}.jpg`, ratio: [0.738, 1.425, 1.576][n - 1], kicker: 'Presse : mon premier article', title: 'La prépa de la Maison des arts', text: 'Reportage sur la classe préparatoire Solange-Baudoux (Évreux), où je suis interviewé pendant un atelier de gouache.' })),
    studio: D.scandal.map(s => ({ src: `${IMG}photos/${s.src}.jpg`, ratio: s.src === 'demo' ? 1 : 0.667, kicker: 'Photo : studio', title: s.src === 'demo' ? 'Making-of' : 'Scandal - ' + s.label, text: s.src === 'demo' ? "L'installation : boîte à lumière, fond, appareil." : 'Packshot produit, lumière contrôlée.', pal: s.pal }))
  };
  // ouverture depuis les éléments marqués data-group
  $$('[data-group]').forEach(el => {
    el.addEventListener('click', e => openLightbox(el.dataset.group, +el.dataset.index || 0, e));
  });

  const lbEl = $('#lightbox'), stage = $('#lb-stage'), stack = $('#lb-stack');
  const lbKicker = $('#lb-kicker'), lbTitle = $('#lb-title'), lbExtra = $('#lb-extra');
  const lb = { open: false, group: null, idx: 0, exploded: false, trigger: null, timer: 0 };

  function openLightbox(group, idx, e) {
    lb.trigger = document.activeElement;
    lb.prevOverride = overridePal;   // rétabli à la fermeture (ex. palette d'un personnage du dossier Master)
    lb.group = group; lb.idx = idx;
    if (e && e.clientX != null) {
      lbEl.style.setProperty('--cx', e.clientX + 'px');
      lbEl.style.setProperty('--cy', e.clientY + 'px');
    }
    lbEl.classList.toggle('single', GROUPS[group].length < 2);
    render();
    lb.open = true;
    lbEl.classList.add('open');
    lbEl.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('#lb-close').focus(), 60);
  }
  function closeLightbox() {
    lb.open = false;
    clearTimeout(lb.timer);
    lbEl.classList.remove('open');
    lbEl.setAttribute('aria-hidden', 'true');
    // le dossier Master peut être ouvert sous la visionneuse : la page reste alors bloquée
    document.body.style.overflow = document.documentElement.classList.contains('dossier-open') ? 'hidden' : '';
    setOverride(lb.prevOverride || null);
    lb.prevOverride = null;
    if (lb.trigger && lb.trigger.focus) lb.trigger.focus({ preventScroll: true });
  }
  function nav(d) {
    const n = GROUPS[lb.group].length;
    lb.idx = (lb.idx + d + n) % n;
    render();
  }

  function fitStack(ratio) {
    const sw = stage.clientWidth * 0.94, sh = stage.clientHeight * 0.94;
    let w = sw, h = w / ratio;
    if (h > sh) { h = sh; w = h * ratio; }
    stack.style.width = Math.round(w) + 'px';
    stack.style.height = Math.round(h) + 'px';
    stack.style.setProperty('--gap', Math.round(Math.min(w, h) * 0.13) + 'px');
  }

  function render() {
    clearTimeout(lb.timer);
    const item = GROUPS[lb.group][lb.idx];
    lb.exploded = false;
    stack.className = 'lb-stack';
    stack.style.transform = '';
    stack.innerHTML = '';
    if (item.type === 'vec') return renderVec(item.v);

    fitStack(item.ratio || 1);
    const img = new Image();
    img.className = 'base';
    img.alt = item.title;
    img.src = item.src;
    img.onload = () => fitStack(img.naturalWidth / img.naturalHeight);
    stack.appendChild(img);
    lbKicker.textContent = item.kicker;
    lbTitle.textContent = item.title;
    lbExtra.innerHTML = `<p>${item.text}</p><p class="lb-meta">${String(lb.idx + 1).padStart(2, '0')} / ${String(GROUPS[lb.group].length).padStart(2, '0')} - ← → pour naviguer - Échap pour fermer</p>`;
    setOverride(item.pal ? { pal: item.pal } : null);
  }

  function renderVec(v) {
    fitStack(v.w / v.h);
    const base = new Image();
    base.className = 'base';
    base.alt = `${v.title} - ${v.sub}`;
    base.src = `${IMG}vectoriel/${v.slug}.jpg`;
    stack.appendChild(base);
    const n = v.layers.length;
    v.layers.forEach((l, k) => {
      const d = document.createElement('div');
      d.className = 'layer';
      d.style.setProperty('--l', (k - (n - 1) / 2).toFixed(2));
      d.innerHTML = `<img src="${IMG}vectoriel/layers/${v.slug}-${k}.png" alt="" />`;
      stack.appendChild(d);
    });
    setOverride(v);

    lbKicker.textContent = `Vectoriel : ${v.sub}`;
    lbTitle.textContent = v.title;
    const max = Math.max(...v.layers.map(l => l[1]));
    const rows = v.layers.map(([h, p], k) =>
      `<div class="cl row" data-k="${k}"><span class="sw" style="background:${h}"></span><span class="s">"${h}"</span><span class="p">,</span><span class="pct">${p.toFixed(1).padStart(4, ' ')} %<span class="bar" style="width:${Math.max(3, p / max * 46)}px;color:${h}"></span></span></div>`).join('');
    lbExtra.innerHTML = `
      <p>Chaque couleur de l'œuvre est isolée sur son propre calque, du plus clair (au fond) au plus foncé (devant), comme une sérigraphie. <b>Survole une ligne</b> pour isoler son calque.</p>
      <div class="code" role="list">
        <div class="cl"><span class="c">// decompile("${v.slug}.png")</span></div>
        <div class="cl"><span class="k">const</span>&nbsp;calques = [</div>
        ${rows}
        <div class="cl">];&nbsp;<span class="c">// ${n} calques</span></div>
      </div>
      <div class="lb-actions">
        <button class="btn btn-ink" id="lb-explode" type="button">Recomposer</button>
        <span class="lb-meta">← → naviguer - D décompiler - Échap fermer</span>
      </div>`;
    const btn = $('#lb-explode');
    btn.addEventListener('click', () => explode(!lb.exploded));
    $$('.cl.row', lbExtra).forEach(row => {
      const k = +row.dataset.k;
      const on = () => {
        if (!lb.exploded) explode(true);
        stack.classList.add('focus');
        $$('.layer', stack).forEach((l, j) => l.classList.toggle('on', j === k));
        $$('.cl.row', lbExtra).forEach(r => r.classList.toggle('on', r === row));
      };
      const off = () => { stack.classList.remove('focus'); $$('.cl.row', lbExtra).forEach(r => r.classList.remove('on')); };
      row.addEventListener('pointerenter', on);
      row.addEventListener('pointerleave', off);
      row.addEventListener('click', on);
    });
    // ouverture : on montre l'œuvre, puis on la décompile
    lb.timer = setTimeout(() => explode(true), reduceMotion ? 0 : 750);
  }

  function explode(on) {
    lb.exploded = on;
    stack.classList.toggle('exploded', on);
    if (!on) { stack.classList.remove('focus'); stack.style.transform = ''; }
    const btn = $('#lb-explode');
    if (btn) btn.textContent = on ? 'Recomposer' : 'Décompiler';
    if (on) L.stir(0.8);
  }

  stage.addEventListener('pointermove', e => {
    if (!lb.exploded || reduceMotion) return;
    const r = stage.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    stack.style.transform = `rotateX(${(56 - y * 22).toFixed(2)}deg) rotateZ(${(-34 + x * 30).toFixed(2)}deg) scale(.72)`;
  });
  stage.addEventListener('pointerleave', () => { if (lb.exploded) stack.style.transform = ''; });
  stage.addEventListener('click', e => { if (e.target === stage) closeLightbox(); });
  $('#lb-close').addEventListener('click', closeLightbox);
  $('#lb-prev').addEventListener('click', () => nav(-1));
  $('#lb-next').addEventListener('click', () => nav(1));
  lbEl.addEventListener('click', e => { if (e.target === lbEl || e.target.classList.contains('lb-inner')) closeLightbox(); });
  window.addEventListener('resize', () => { if (lb.open) { const it = GROUPS[lb.group][lb.idx]; fitStack(it.type === 'vec' ? it.v.w / it.v.h : (it.ratio || 1)); } });

  // piège à focus minimal + raccourcis
  document.addEventListener('keydown', e => {
    if (!lb.open) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowRight') nav(1);
    else if (e.key === 'ArrowLeft') nav(-1);
    else if ((e.key === 'd' || e.key === 'D') && lb.group === 'vec') explode(!lb.exploded);
    else if (e.key === 'Tab') {
      const f = $$('button, [href], [tabindex]:not([tabindex="-1"])', lbEl).filter(x => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ------------------------------------------------------------------
     Parallaxe au défilement
     ------------------------------------------------------------------ */
  // Deux familles :
  //  - « couches » : l'élément glisse verticalement à sa propre vitesse
  //    (s > 0 : il traîne derrière, comme un plan éloigné ; s < 0 : il passe devant) ;
  //  - « fenêtres » : l'image bouge à l'intérieur de son cadre (overflow caché),
  //    agrandie juste assez pour ne jamais laisser voir le bord.
  // On passe par la propriété CSS `translate`, indépendante de `transform` :
  // les rotations, survols et apparitions existants ne sont pas touchés.
  const parallax = (function () {
    if (reduceMotion || !CSS.supports('translate', '0 1px')) return { update() {} };
    const items = [];
    // top : élément du premier écran, à sa place exacte quand la page est tout en haut
    const layer = (sel, s, top) => $$(sel).forEach(el => items.push({ el, box: el, s, win: 0, top: !!top }));
    const windowed = (sel, s, zoom) => $$(sel).forEach(el => {
      el.classList.add('px-img');
      el.style.setProperty('--px-zoom', zoom);
      items.push({ el, box: el.parentElement, s, win: (zoom - 1) / 2 });
    });

    // Accueil : le nom s'éloigne (les deux lignes s'écartent sans se chevaucher),
    // la carte de présentation passe devant
    layer('.hero-top', 0.08, true);
    layer('.hero-name .line-1', 0.15, true);
    layer('.hero-name .line-2', 0.2, true);
    layer('.hero-card', -0.05, true);
    layer('.badge', 0.12, true);
    layer('.marquee.m1', -0.05);
    layer('.marquee.m2', 0.05);
    // Titres de section (sauf l'atelier, épinglé) : ils traînent derrière le contenu
    layer('.section .sec-title', 0.1);
    layer('.section .sec-intro', 0.06);
    layer('.statement', 0.1);
    layer('.profil-card', -0.05);
    // Projets : éventail de téléphones en profondeur
    layer('.phone.p1, .phone.p5', 0.1);
    layer('.phone.p2, .phone.p4', 0.05);
    layer('.phone.p3', -0.04);
    // Presse : pages superposées
    layer('.pg2', 0.12);
    layer('.pg1', 0.05);
    layer('.pg3', -0.05);
    // Contact : le titre d'un bloc (ses lignes, très serrées, se chevaucheraient)
    layer('.contact-title', 0.08);
    // Images dans leur cadre
    windowed('.vcard img', 0.16, 1.2);
    windowed('.live-pair img', 0.1, 1.14);
    windowed('.figurine img', 0.12, 1.16);
    windowed('.ms-art img', 0.08, 1.12);

    const grain = $('.grain');
    let raf = 0;
    function frame() {
      raf = 0;
      const vh = innerHeight, y = scrollY;
      const k = mqDesktop.matches ? 1 : 0.6;   // plus discret sur mobile
      // 1) lectures (toutes d'abord, pour un seul calcul de mise en page)
      const reads = items.map(it => {
        const r = it.box.getBoundingClientRect();
        const own = it.box === it.el ? (it.el._py || 0) : 0;
        return { top: r.top - own, h: r.height };
      });
      // 2) écritures
      items.forEach((it, i) => {
        const { top, h } = reads[i];
        if (!h || top > vh * 1.6 || top + h < -vh * 0.6) return;   // hors de l'écran : on ne touche à rien
        // un élément du premier écran part de sa place (décalage nul en haut de page),
        // les autres sont à leur place quand ils passent au milieu de l'écran
        const anchor = it.top ? top + y + h / 2 : vh / 2;
        const d = top + h / 2 - anchor;
        let py = -d * it.s * k;
        if (it.win) { const m = it.win * h; py = clamp(py, -m, m); }
        it.el._py = py;
        it.el.style.translate = `0 ${py.toFixed(1)}px`;
      });
      if (grain) grain.style.backgroundPosition = `0 ${(-y * 0.25).toFixed(1)}px`;
    }
    const update = () => { if (!raf) raf = requestAnimationFrame(frame); };
    window.addEventListener('resize', update);
    window.addEventListener('load', update);
    document.documentElement.classList.add('has-parallax');
    return { update };
  })();

  /* ------------------------------------------------------------------
     PLEASE : les pistes s'enchaînent dans l'ordre, une seule proposée
     ------------------------------------------------------------------ */
  (function () {
    const main = $('[data-ost-main]');
    if (!main) return;
    const liste = $('[data-ost-list]');
    const label = $('[data-ost-label]');
    const fin = $('[data-ost-end]');
    const sommaire = $$('[data-ost-go]');
    const items = $$('.ost-list > li');
    if (!items.length || !liste) return;
    let courant = -1;

    const arreter = (bouton) => {
      const f = bouton.querySelector('iframe');
      if (f) f.remove();
      bouton.classList.remove('playing');
      bouton.setAttribute('aria-label', 'Lire ' + bouton.dataset.title);
      document.documentElement.classList.remove('cursor-off');
    };

    const ecouter = (bouton) => {
      if (bouton.classList.contains('playing')) return;
      document.documentElement.classList.add('cursor-off');
      const f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + bouton.dataset.yt + '?autoplay=1&rel=0&modestbranding=1&playsinline=1';
      f.title = 'PLEASE - ' + bouton.dataset.title;
      f.loading = 'lazy';
      f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      f.setAttribute('allowfullscreen', '');
      bouton.appendChild(f);
      bouton.classList.add('playing');
      bouton.setAttribute('aria-label', 'PLEASE - ' + bouton.dataset.title + ' (en lecture)');
    };

    const afficher = (i, anime, jouer) => {
      if (i === courant || !items[i]) return;
      const poser = () => {
        courant = i;
        main.innerHTML = '';
        document.documentElement.classList.remove('cursor-off');
        const grand = items[i].querySelector('.ost-card').cloneNode(true);
        grand.addEventListener('click', (e) => {
          if (e.target.closest('.ost-close')) { arreter(grand); return; }
          ecouter(grand);
        });
        main.appendChild(grand);
        main.classList.remove('swap');
        if (jouer) ecouter(grand);

        liste.innerHTML = '';
        const suite = items[i + 1];
        if (suite) {
          liste.appendChild(suite);
          liste.hidden = false;
          fin.hidden = true;
          label.textContent = 'À suivre';
        } else {
          liste.hidden = true;
          fin.hidden = false;
          label.textContent = 'Dernier titre';
        }
        sommaire.forEach((b) => {
          const on = Number(b.dataset.ostGo) === i;
          b.classList.toggle('is-on', on);
          if (on) b.setAttribute('aria-current', 'true');
          else b.removeAttribute('aria-current');
        });
      };
      if (anime) {
        main.classList.add('swap');
        setTimeout(poser, 170);
      } else {
        poser();
      }
    };

    items.forEach((li, i) => {
      const b = li.querySelector('.ost-card');
      if (b) b.addEventListener('click', () => afficher(i, true, true));
    });
    sommaire.forEach((b) => b.addEventListener('click', () => afficher(Number(b.dataset.ostGo), true, false)));

    afficher(0, false, false);
  })();

  /* ------------------------------------------------------------------
     Divers : toast, Konami, console
     ------------------------------------------------------------------ */
  let toastEl;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.setAttribute('role', 'status');
      Object.assign(toastEl.style, {
        position: 'fixed', left: '50%', bottom: '28px', transform: 'translate(-50%, 30px)', zIndex: 600,
        background: '#0b0203', color: '#fee7e7', padding: '10px 18px', borderRadius: '999px',
        fontFamily: 'var(--f-mono)', fontSize: '.8rem', opacity: 0, transition: 'all .4s cubic-bezier(.2,.8,.2,1)', pointerEvents: 'none',
        boxShadow: '4px 4px 0 #f20202'
      });
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    requestAnimationFrame(() => { toastEl.style.opacity = 1; toastEl.style.transform = 'translate(-50%, 0)'; });
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => { toastEl.style.opacity = 0; toastEl.style.transform = 'translate(-50%, 30px)'; }, 1800);
  }

  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let kpos = 0;
  document.addEventListener('keydown', e => {
    if (lb.open) return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    kpos = k === KONAMI[kpos] ? kpos + 1 : (k === KONAMI[0] ? 1 : 0);
    if (kpos === KONAMI.length) {
      kpos = 0;
      const on = L.chaos();
      toast(on ? '✺ MODE CHAOS ACTIVÉ ✺' : 'mode chaos désactivé');
      if (!on) { appliedKey = ''; applyPalette(); }
    }
  });

  console.log('%c CG %c Christopher Gasq - dev full stack & artiste ', 'background:#f20202;color:#fee7e7;font:800 14px sans-serif;padding:4px 6px', 'background:#0b0203;color:#fee7e7;font:500 12px monospace;padding:5px 8px');
  console.log('%cCode fait main : HTML/CSS/JS natif + simulation de fluide WebGL. Indice : ↑↑↓↓←→←→ B A', 'color:#8f0a0c;font:12px monospace');

  // outils partagés avec js/master.js (dossier du jeu Master)
  window.Site = {
    groups: GROUPS,
    openLightbox,
    isLightboxOpen: () => lb.open,
    setOverride,
    getOverride: () => overridePal,
    toast,
    liquifyBurst: (el, peak, dur) => liquifyBurst(el, $('#disp-img'), peak, dur),
    reduceMotion,
    finePointer
  };

  onScroll();
})();
