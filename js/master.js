/* ==========================================================================
   MASTER — dossier plein écran du jeu de société + bande-son aléatoire
   - La carte #master (section Projets) garde la page courte : tout le
     contenu vit dans le dossier #dossier, ouvert par-dessus la page.
   - Musique : un morceau au hasard démarre quand on arrive sur la carte
     (ou à l'ouverture du dossier), s'enchaîne au hasard et s'arrête en
     fondu quand on s'éloigne. Si le navigateur bloque la lecture
     automatique, elle démarre au premier clic ou à la première touche.
   - Sur http(s), un analyseur Web Audio anime l'égaliseur et fait
     pulser le fond liquide sur les basses.
   ========================================================================== */
(() => {
  'use strict';
  const D = window.PORTFOLIO && window.PORTFOLIO.master;
  const S = window.Site;
  const L = window.Liquid || { stir() {} };
  if (!D || !S) return;

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const IMG = 'assets/img/master/';
  const C = D.copy || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const listFr = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1];

  /* ==================================================================
     BANDE-SON
     ================================================================== */
  const audio = new Audio();
  audio.preload = 'none';
  const players = $$('[data-player]');
  const card = $('#master');
  // volume par défaut : 30 % (0,55 au départ, puis 0,44, encore jugé un peu fort) ;
  // le visiteur peut le régler, son choix est mémorisé
  const VOL_DEFAUT = 0.30;
  const VOL_KEY = 'master-volume-v2';   // nouvelle clé : les anciens réglages mémorisés (trop forts) sont ignorés
  const FADE_IN = 1300, FADE_OUT = 900, FADE_SWITCH = 550, FADE_END = 1.6; // ms, sauf FADE_END (secondes avant la fin)
  let userVol = VOL_DEFAUT;
  try { const v = parseFloat(localStorage.getItem(VOL_KEY)); if (v >= 0 && v <= 1) userVol = v; } catch (err) { /* stockage bloqué */ }
  let cur = -1, inView = false, dossierOpen = false, blocked = false, failures = 0;
  let userOff = false;
  try { userOff = sessionStorage.getItem('master-son') === 'off'; } catch (err) { /* stockage bloqué */ }
  // playId : chaque demande (lecture, arrêt, changement de morceau) invalide les
  // précédentes, pour qu'un play() ou un fondu en cours ne contredise pas le dernier clic
  let fadeRaf = 0, dwell = 0, playId = 0, outgoing = false, switching = false, endFade = false;
  // le niveau passe par un GainNode quand l'analyseur existe (seul moyen de régler
  // le volume sur iPhone), sinon par audio.volume
  let gainNode = null;
  const getLevel = () => gainNode ? gainNode.gain.value : audio.volume;
  function setLevel(v) { v = Math.max(0, Math.min(1, v)); if (gainNode) gainNode.gain.value = v; else audio.volume = v; }

  function pick() {
    const n = D.tracks.length;
    if (n < 2) return 0;
    let i;
    do { i = Math.floor(Math.random() * n); } while (i === cur);
    return i;
  }
  function load(i) { cur = i; endFade = false; audio.src = D.tracks[i].src; ui(); }
  // fondu en douceur (courbe en S). requestAnimationFrame peut être suspendu
  // (onglet en arrière-plan, page non rendue) : une minuterie de secours termine
  // toujours le fondu, sinon un arrêt pourrait ne jamais mettre en pause.
  let fadeTimer = 0;
  function cancelFade() { cancelAnimationFrame(fadeRaf); clearTimeout(fadeTimer); }
  function fadeTo(v, ms, done) {
    cancelFade();
    const from = getLevel(), t0 = performance.now();
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      cancelFade();
      setLevel(v);
      if (done) done();
    };
    (function step(now) {
      const t = Math.min(1, (now - t0) / ms);
      setLevel(from + (v - from) * (0.5 - Math.cos(Math.PI * t) / 2));
      if (t < 1) fadeRaf = requestAnimationFrame(step);
      else finish();
    })(t0);
    if (!finished) fadeTimer = setTimeout(finish, ms + 120);
  }
  function start() {
    cancelFade();                                  // un fondu de sortie en cours ne doit plus mettre en pause
    outgoing = false; switching = false; endFade = false;
    const id = ++playId;
    if (cur < 0) load(pick());
    if (audio.paused) setLevel(0);
    const p = audio.play();
    Promise.resolve(p).then(() => {
      if (id !== playId) return;
      blocked = false; failures = 0;
      if (!endFade) fadeTo(userVol, FADE_IN);       // tout près de la fin, le fondu de fin garde la main
      ui();
    }).catch(err => {
      if (id !== playId) return;
      if (err && err.name === 'NotAllowedError') blocked = true;   // lecture automatique refusée
      else if (err && err.name !== 'AbortError' && ++failures < D.tracks.length) { load(pick()); start(); return; } // fichier illisible : morceau suivant
      ui();
    });
    ui();
  }
  function stop() {
    switching = false;                             // un changement de morceau en cours est abandonné
    const id = ++playId;
    outgoing = true;
    // onglet masqué : requestAnimationFrame est suspendu, le fondu ne finirait jamais
    if (document.hidden) { cancelFade(); audio.pause(); ui(); return; }
    fadeTo(0, FADE_OUT, () => { if (id === playId) audio.pause(); ui(); });
  }
  const wanted = () => (inView || dossierOpen) && !userOff && !document.hidden;
  function sync() {
    if (wanted()) {
      if (audio.paused || blocked) start();
      else if (outgoing && !switching) start();    // on revient pendant un fondu d'arrêt ; un changement de morceau, lui, va au bout
    } else if (!audio.paused && (!outgoing || switching || document.hidden)) stop();
    ui();
  }
  function setOff(off) {
    userOff = off;
    try { if (off) sessionStorage.setItem('master-son', 'off'); else sessionStorage.removeItem('master-son'); } catch (err) { /* stockage bloqué */ }
  }
  function toggle() {
    gesture();
    // en lecture (y compris pendant un changement de morceau) : couper ; sinon : lancer
    if (!audio.paused && !blocked && (!outgoing || switching)) { switching = false; setOff(true); stop(); }
    else { setOff(false); start(); }
  }
  // changement de morceau : court fondu de sortie, puis fondu d'entrée du suivant
  function switchTo(i) {
    gesture();
    setOff(false);
    if (!audio.paused && !blocked && getLevel() > 0.02) {
      const id = ++playId;
      outgoing = true; switching = true;
      fadeTo(0, FADE_SWITCH, () => { if (id === playId) { load(i); start(); } });
      ui();
    } else { load(i); start(); }
  }
  const next = () => switchTo(pick());
  const playTrack = i => switchTo(i);

  // volume réglé à la main : appliqué tout de suite (sauf pendant un fondu de sortie)
  function setUserVol(v, save) {
    userVol = Math.max(0, Math.min(1, v));
    const pct = Math.round(userVol * 100);
    players.forEach(p => {
      const r = $('.pl-vol input', p);
      if (r) { r.value = pct; r.style.setProperty('--v', pct + '%'); r.setAttribute('aria-valuetext', pct + ' %'); }
      p.classList.toggle('muted', pct === 0);
    });
    if (save) { try { localStorage.setItem(VOL_KEY, String(userVol)); } catch (err) { /* stockage bloqué */ } }
    if (!audio.paused && !blocked && !outgoing && !endFade) { cancelFade(); setLevel(userVol); }
  }

  // fin de morceau : un autre au hasard (sauf si un changement choisi est déjà en cours)
  audio.addEventListener('ended', () => { if (switching) return; load(pick()); if (wanted()) start(); });
  audio.addEventListener('play', () => { ui(); loopViz(); });
  audio.addEventListener('pause', ui);
  audio.addEventListener('timeupdate', () => {
    const d = audio.duration;
    const r = d ? audio.currentTime / d : 0;
    players.forEach(p => { $('.pl-bar span', p).style.transform = `scaleX(${r.toFixed(4)})`; });
    // fondu de sortie juste avant la fin du morceau ; le suivant entrera en fondu
    if (!endFade && !outgoing && !audio.paused && d && isFinite(d) && d - audio.currentTime <= FADE_END) {
      endFade = true;
      fadeTo(0, Math.max(250, (d - audio.currentTime) * 1000));
    }
  });

  function ui() {
    const playing = !audio.paused && !blocked;
    const waiting = blocked && wanted();
    const t = cur >= 0 ? D.tracks[cur] : null;
    players.forEach(p => {
      p.classList.toggle('playing', playing);
      p.classList.toggle('wait', waiting);
      p.classList.toggle('viz', !!analyser && !S.reduceMotion);
      const btn = $('.pl-toggle', p);
      btn.setAttribute('aria-pressed', String(playing));
      btn.setAttribute('aria-label', playing ? 'Couper la musique' : 'Lancer la musique');
      $('.pl-title', p).textContent = t ? t.title : 'Bande-son';
      $('.pl-sub', p).textContent = waiting ? 'Clique n’importe où pour le son'
        : t ? t.sub : `${D.tracks.length} morceaux · lecture aléatoire`;
    });
    $$('[data-track]').forEach(b => {
      const on = +b.dataset.track === cur;
      b.classList.toggle('on', on);
      b.classList.toggle('playing', on && playing);
    });
  }

  players.forEach(p => {
    $('.pl-toggle', p).addEventListener('click', toggle);
    $('.pl-next', p).addEventListener('click', next);
    const range = $('.pl-vol input', p);
    if (range) range.addEventListener('input', () => { gesture(); setUserVol(+range.value / 100, true); });
  });

  // arrivée sur la carte : un temps d'arrêt avant de lancer, pour ne pas
  // déclencher la musique quand on traverse la section en défilant vite
  if (card) {
    new IntersectionObserver(([e]) => {
      clearTimeout(dwell);
      if (e.isIntersecting) dwell = setTimeout(() => { inView = true; sync(); }, 450);
      else { inView = false; sync(); }
    }, { rootMargin: '-28% 0px -28% 0px' }).observe(card);
    // filet : quand la carte quitte complètement l'écran (musique lancée à la main
    // alors que la carte n'était plus au centre), on arrête aussi
    new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) { clearTimeout(dwell); inView = false; sync(); }
    }).observe(card);
  }
  document.addEventListener('visibilitychange', sync);

  // lecture bloquée par le navigateur : le premier vrai geste la débloque.
  // Au toucher, l'autorisation n'arrive qu'au relâchement (click), pas au pointerdown ;
  // Échap n'en donne jamais.
  function unlock(e) {
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
    if (e.type === 'keydown' && (e.key === 'Escape' || e.repeat)) return;
    // les boutons qui lancent déjà la lecture eux-mêmes sont ignorés ; le reste du lecteur
    // (texte « Clique n'importe où », curseur de volume) débloque comme ailleurs
    if (e.target.closest && e.target.closest('.pl-toggle, .pl-next, [data-track], [data-theme-track]')) return;
    if (wanted() || !audio.paused) gesture();
    if (blocked && wanted()) start();
  }
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('click', unlock, true);
  document.addEventListener('keydown', unlock, true);

  /* ---- analyseur (égaliseur réel + fond qui pulse sur les basses) ----
     Créé uniquement pendant un geste de l'utilisateur et seulement en
     http(s) : en file://, la source audio serait muette (règle CORS). */
  let actx = null, analyser = null, freq = null, vizRaf = 0, lastStir = 0, avgBass = 0;
  function gesture() {
    // sans autorisation active, le contexte naîtrait suspendu et couperait le son
    const active = !navigator.userActivation || navigator.userActivation.isActive;
    if (!analyser && active && /^https?:$/.test(location.protocol)) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          actx = new AC();
          const src = actx.createMediaElementSource(audio);
          analyser = actx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.8;
          // source -> analyseur (avant le volume, pour que le fond réagisse pareil
          // quel que soit le réglage) -> gain (volume + fondus) -> sortie
          const g = actx.createGain();
          g.gain.value = audio.volume;
          src.connect(analyser);
          analyser.connect(g);
          g.connect(actx.destination);
          audio.volume = 1;
          gainNode = g;
          freq = new Uint8Array(analyser.frequencyBinCount);
        }
      } catch (err) { analyser = null; }
    }
    if (actx && actx.state === 'suspended') actx.resume();
    if (!audio.paused) loopViz();
    ui();
  }
  function loopViz() {
    cancelAnimationFrame(vizRaf);
    if (!analyser) return;
    const bars = $$('.pl-eq i');
    const bands = [2, 6, 14, 28, 50];
    (function step(now) {
      if (audio.paused) { bars.forEach(b => b.style.removeProperty('--h')); return; }
      analyser.getByteFrequencyData(freq);
      if (!S.reduceMotion) bars.forEach((b, i) => b.style.setProperty('--h', (0.12 + (freq[bands[i % 5]] / 255) * 0.88).toFixed(2)));
      const bass = (freq[1] + freq[2] + freq[3]) / 765;
      avgBass = avgBass * 0.93 + bass * 0.07;
      if (!S.reduceMotion && bass > 0.42 && bass > avgBass * 1.3 && now - lastStir > 300) {
        L.stir(0.16 + bass * 0.32);
        lastStir = now;
      }
      vizRaf = requestAnimationFrame(step);
    })(performance.now());
  }

  /* ==================================================================
     DOSSIER
     ================================================================== */
  const ds = $('#dossier');
  const dsBody = $('.ds-body', ds);
  const tabs = $$('[role="tab"]', ds);
  const panel = name => $('#ds-' + name);
  let built = false, trigger = null, curTab = 'jeu', curPerso = -1;

  // groupes pour la visionneuse existante
  // seuls les plateaux présents dans data.js sont proposés
  const BOARD_LIST = [];
  ['boss', 'arene'].forEach(mode => [2, 3, 4, 0].filter(n => D.boards[mode] && D.boards[mode][n]).forEach(n => {
    const [slug, heroes] = D.boards[mode][n];
    BOARD_LIST.push({ mode, n, slug, heroes });
  }));
  const BOARD_COUNTS = [...new Set(BOARD_LIST.map(b => b.n))];
  S.groups['master-plateaux'] = BOARD_LIST.map(b => ({
    src: `${IMG}${b.slug}.webp`, ratio: b.slug.startsWith('carte') ? 1448 / 1086 : 2000 / 1397,
    kicker: 'Master · ' + (b.mode === 'boss' ? 'Tous contre un' : 'Arène'),
    title: b.n ? `${b.n} héros` : (b.mode === 'boss' ? 'Le terrain du boss' : 'L’arène'),
    text: boardCaption(b)
  }));
  S.groups['master-jeu'] = [
    { src: `${IMG}key-art.webp`, ratio: 1672 / 941, kicker: 'Master · affiche', title: 'Ulgor', text: 'L’affiche du jeu : Ulgor, le boss, au milieu des marbrures.' },
    { src: `${IMG}menu.webp`, ratio: 1672 / 940, kicker: 'Master · version numérique', title: 'Le menu', text: 'Prototype de playtest v0.1.0 : modes, personnages, règles, options et les trois dés.' }
  ];

  function boardCaption(b) {
    if (!b.n) return b.mode === 'boss' ? 'Le terrain du mode Tous contre un' : 'Le terrain du mode Arène';
    return b.mode === 'boss' ? `${listFr(b.heroes)} contre Ulgor` : `${listFr(b.heroes)} dans l’arène`;
  }

  function build() {
    built = true;
    buildJeu(); buildPerso(); buildRegles(); buildPlateaux();
    ui();
  }

  /* ---------- Le jeu ---------- */
  function buildJeu() {
    const facts = [
      ['Depuis', 'Juin 2020'],
      ['Modes', 'Tous contre un · Arène'],
      ['Personnages', '4 héros et 1 boss'],
      ['Version numérique', 'Prototype de playtest v0.1.0']
    ];
    panel('jeu').innerHTML = `
      <div class="ds-jeu">
        <figure class="ds-key" data-zoom="master-jeu" data-index="0" data-cursor="zoom" tabindex="0" role="button" aria-label="Agrandir l’affiche">
          <img src="${IMG}key-art.webp" alt="Affiche de Master : Ulgor au milieu de marbrures bleues, rouges, magenta et jaunes" width="1672" height="941" />
        </figure>
        <div class="ds-copy">
          <p class="ds-lead">${esc(C.pitch || 'Inventé en une nuit blanche, devenu un jeu de société, puis un jeu numérique')}</p>
          <p>Règles, dessins, univers et musiques : tout est de moi, du prototype papier à la version numérique.</p>
          ${C.univers ? `<p>${esc(C.univers)}</p>` : ''}
          <dl class="ds-facts">${facts.map(([k, v]) => `<div><dt class="mono">${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        </div>
        <div class="ds-side">
          <h4 class="ds-h">La bande-son</h4>
          <ol class="ds-tracks">${D.tracks.map((t, i) => `
            <li><button type="button" data-track="${i}">
              <span class="tr-n mono">${String(i + 1).padStart(2, '0')}</span>
              <span class="tr-t"><b>${esc(t.title)}</b><small>${esc(t.sub)}</small></span>
              <span class="tr-d mono" data-dur="${i}">··:··</span>
            </button></li>`).join('')}
          </ol>
          <p class="ds-note mono">Composées sur GarageBand pour iOS</p>
          <figure class="ds-shot" data-zoom="master-jeu" data-index="1" data-cursor="zoom" tabindex="0" role="button" aria-label="Agrandir le menu de la version numérique">
            <img src="${IMG}menu-sm.jpg" alt="Menu de la version numérique de Master" width="1100" height="618" loading="lazy" />
            <figcaption class="mono">Le menu de la version numérique</figcaption>
          </figure>
        </div>
      </div>`;
    $$('[data-track]', panel('jeu')).forEach(b => b.addEventListener('click', () => playTrack(+b.dataset.track)));
    // durées des morceaux (métadonnées seulement)
    D.tracks.forEach((t, i) => {
      const a = new Audio();
      a.preload = 'metadata';
      a.src = t.src;
      a.addEventListener('loadedmetadata', () => {
        const el = $(`[data-dur="${i}"]`, panel('jeu'));
        if (el && isFinite(a.duration)) el.textContent = `${Math.floor(a.duration / 60)}:${String(Math.round(a.duration % 60)).padStart(2, '0')}`;
        a.src = '';
      }, { once: true });
    });
  }

  /* ---------- Personnages ---------- */
  function buildPerso() {
    panel('perso').innerHTML = `
      <div class="ds-perso">
        <div class="ds-roster" role="group" aria-label="Choisir un personnage">
          ${D.characters.map((c, i) => `
            <button type="button" class="ds-rc${c.boss ? ' boss' : ''}" data-i="${i}" style="--c:${c.color}" aria-pressed="false">
              <img src="${IMG}${c.slug}-sm.jpg" alt="" loading="lazy" />
              <span>${esc(c.name)}</span>${c.boss ? '<em class="mono">Boss</em>' : ''}
            </button>`).join('')}
        </div>
        <div class="ds-hero">
          <figure class="ds-portrait"><img alt="" width="1414" height="2000" /></figure>
          <div class="ds-hero-text" aria-live="polite">
            <p class="mono ds-role"></p>
            <h3 class="ds-name"></h3>
            <p class="ds-epithet"></p>
            <p class="ds-lore"></p>
            <div class="ds-weapon">
              <span class="mono">Spécialité</span>
              <b></b>
            </div>
          </div>
        </div>
      </div>`;
    $$('.ds-rc', panel('perso')).forEach(b => b.addEventListener('click', () => selectPerso(+b.dataset.i)));
    selectPerso(0, true);
  }
  function selectPerso(i, silent) {
    if (i < 0 || i >= D.characters.length || i === curPerso) return;
    curPerso = i;
    const c = D.characters[i];
    const info = (C.personnages || {})[c.slug] || {};
    const p = panel('perso');
    const box = $('.ds-perso', p);   // c'est lui qui déclare --c : la couleur doit être posée ici
    box.style.setProperty('--c', c.color);
    $$('.ds-rc', p).forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.i === i)));
    centerRoster(!silent);
    const img = $('.ds-portrait img', p);
    img.src = `${IMG}${c.slug}-sm.jpg`;
    const full = new Image();
    full.onload = () => { if (curPerso === i) img.src = full.src; };
    full.src = `${IMG}${c.slug}.webp`;
    img.alt = `${c.name}, dessin de Christopher Gasq`;
    $('.ds-role', p).textContent = (c.boss ? 'Le boss' : 'Héros') + (c.classe ? ' · ' + c.classe : '');
    $('.ds-name', p).textContent = c.name;
    $('.ds-epithet', p).textContent = info.titre || '';
    $('.ds-lore', p).textContent = info.lore || '';
    $('.ds-weapon b', p).textContent = c.arme;
    if (!silent) {
      S.liquifyBurst(img, 60, 760);
      if (!S.reduceMotion) img.animate([{ opacity: .35, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    if (curTab === 'perso') S.setOverride({ pal: c.pal });
  }

  // rangée horizontale (tablette, mobile) : garder le personnage choisi visible
  function centerRoster(smooth) {
    const p = panel('perso');
    const roster = $('.ds-roster', p), rc = $('.ds-rc[aria-pressed="true"]', p);
    if (!roster || !rc || p.hidden || roster.scrollWidth <= roster.clientWidth) return;
    const rr = roster.getBoundingClientRect(), cr = rc.getBoundingClientRect();
    const left = roster.scrollLeft + (cr.left - rr.left) - (rr.width - cr.width) / 2;
    roster.scrollTo({ left, behavior: smooth && !S.reduceMotion ? 'smooth' : 'auto' });
  }

  /* ---------- Règles ---------- */
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const pipsHtml = '<i></i>'.repeat(9);
  function setPips(die, v) { $$('i', die).forEach((pip, k) => pip.classList.toggle('on', PIPS[v].includes(k))); die.dataset.v = v; }

  function buildRegles() {
    // volontairement succinct : le détail des règles n'est pas publié
    const R = C.regles || {};
    const modes = R.modes || [];
    panel('regles').innerHTML = `
      <div class="ds-regles">
        <div class="ds-rules-text">
          ${R.principe ? `<h4 class="ds-h">Le principe</h4><p class="ds-principe">${esc(R.principe)}</p>` : ''}
          ${modes.length ? `<h4 class="ds-h">Les modes</h4>
          <dl class="ds-modes">${modes.map(m => `<div><dt>${esc(m.name)}</dt><dd>${esc(m.text)}</dd></div>`).join('')}</dl>` : ''}
          ${R.secret ? `<p class="ds-secret mono">${esc(R.secret)}</p>` : ''}
        </div>
        <div class="ds-dice">
          <h4 class="ds-h ds-dice-h">Les dés de la version numérique <small class="mono">clique pour lancer</small></h4>
          ${D.dice.map((d, i) => `
            <div class="die-card${d.boss ? ' boss' : ''}">
              <div class="die-head">
                <h4>${esc(d.name)}</h4>
                <button type="button" class="die" data-die="${i}" aria-label="Lancer le dé ${esc(d.name)}" data-cursor="lancer">${pipsHtml}</button>
              </div>
              <ol class="faces">${d.faces.map((f, j) => `<li data-f="${j + 1}"><span class="mono">${j + 1}</span>${esc(f)}</li>`).join('')}</ol>
              <p class="die-out mono" aria-live="polite"></p>
            </div>`).join('')}
        </div>
      </div>`;
    $$('.die', panel('regles')).forEach(die => {
      setPips(die, 1 + Math.floor(Math.random() * 6));
      die.addEventListener('click', () => roll(die));
    });
  }
  function roll(die) {
    if (die.classList.contains('rolling')) return;
    const d = D.dice[+die.dataset.die];
    const box = die.closest('.die-card');
    const v = 1 + Math.floor(Math.random() * 6);
    $$('.faces li', box).forEach(li => li.classList.remove('hit'));
    const finish = () => {
      setPips(die, v);
      die.classList.remove('rolling');
      $(`.faces li[data-f="${v}"]`, box).classList.add('hit');
      $('.die-out', box).textContent = `Résultat : ${v} · ${d.faces[v - 1]}`;
    };
    if (S.reduceMotion) return finish();
    die.classList.add('rolling');
    let k = 0;
    const spin = setInterval(() => {
      setPips(die, 1 + Math.floor(Math.random() * 6));
      if (++k >= 9) { clearInterval(spin); finish(); }
    }, 70);
  }

  /* ---------- Plateaux ---------- */
  const board = { mode: 'boss', n: Math.max(...BOARD_COUNTS) };
  function buildPlateaux() {
    panel('plateaux').innerHTML = `
      <div class="ds-boards">
        <div class="ds-board-ctrl">
          <div class="seg" role="radiogroup" aria-label="Mode de jeu">
            <button type="button" role="radio" data-mode="boss">Tous contre un</button>
            <button type="button" role="radio" data-mode="arene">Arène</button>
          </div>
          ${BOARD_COUNTS.length > 1 ? `<div class="seg" role="radiogroup" aria-label="Nombre de héros">
            ${BOARD_COUNTS.map(n => `<button type="button" role="radio" data-n="${n}">${n ? n + ' héros' : 'Plateau vide'}</button>`).join('')}
          </div>` : ''}
          <button type="button" class="ds-theme mono" data-theme-track>♪ Écouter le thème de ce mode</button>
        </div>
        <figure class="ds-board" data-cursor="zoom" tabindex="0" role="button" aria-label="Agrandir le plateau">
          <img alt="" width="2000" height="1397" />
          <figcaption></figcaption>
        </figure>
      </div>`;
    const p = panel('plateaux');
    $$('[data-mode]', p).forEach(b => b.addEventListener('click', () => { board.mode = b.dataset.mode; showBoard(); }));
    $$('[data-n]', p).forEach(b => b.addEventListener('click', () => { board.n = +b.dataset.n; showBoard(); }));
    $('[data-theme-track]', p).addEventListener('click', () => {
      const i = D.tracks.findIndex(t => t.src.includes(board.mode === 'boss' ? 'pvb' : 'pvp'));
      if (i >= 0) playTrack(i);
    });
    $('.ds-board', p).addEventListener('click', e => {
      const idx = BOARD_LIST.findIndex(b => b.mode === board.mode && b.n === board.n);
      S.openLightbox('master-plateaux', idx, e);
    });
    // flèches dans les groupes radio
    $$('.seg', p).forEach(seg => seg.addEventListener('keydown', e => {
      const btns = $$('button', seg), at = btns.indexOf(document.activeElement);
      if (at < 0 || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const nb = btns[(at + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + btns.length) % btns.length];
      nb.focus(); nb.click();
    }));
    showBoard(true);
  }
  function showBoard(first) {
    const p = panel('plateaux');
    const b = BOARD_LIST.find(x => x.mode === board.mode && x.n === board.n);
    $$('[data-mode]', p).forEach(x => { const on = x.dataset.mode === board.mode; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
    $$('[data-n]', p).forEach(x => { const on = +x.dataset.n === board.n; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
    $('[data-theme-track]', p).textContent = `♪ Écouter le thème ${board.mode === 'boss' ? 'PvB' : 'PvP'}`;
    const img = $('.ds-board img', p);
    const src = `${IMG}${b.slug}-sm.jpg`;
    img.alt = `Plateau de Master, ${board.mode === 'boss' ? 'mode Tous contre un' : 'mode Arène'} : ${boardCaption(b)}`;
    $('.ds-board figcaption', p).textContent = boardCaption(b);
    if (first || S.reduceMotion) { img.src = src; return; }
    img.animate([{ opacity: 1 }, { opacity: 0.2 }], { duration: 160, fill: 'forwards' }).onfinish = () => {
      img.onload = () => { img.onload = null; img.animate([{ opacity: 0.2, transform: 'scale(.985)' }, { opacity: 1, transform: 'none' }], { duration: 360, fill: 'forwards', easing: 'cubic-bezier(.2,.8,.2,1)' }); };
      img.src = src;
    };
  }


  // agrandir dans la visionneuse (souris, ou Entrée / Espace sur une image focalisée)
  ds.addEventListener('click', e => {
    const z = e.target.closest('[data-zoom]');
    if (z && ds.contains(z)) S.openLightbox(z.dataset.zoom, +z.dataset.index || 0, e);
  });
  ds.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('figure[data-zoom], .ds-board')) {
      e.preventDefault();
      e.target.click();
    }
  });

  /* ---------- Onglets ---------- */
  function showTab(name, focus) {
    curTab = name;
    tabs.forEach(t => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panel(t.dataset.tab).hidden = !on;
      if (on && focus) t.focus();
    });
    dsBody.scrollTop = 0;
    ds.dataset.tab = name;
    if (name === 'perso' && curPerso >= 0) { S.setOverride({ pal: D.characters[curPerso].pal }); centerRoster(false); }
    else S.setOverride(null);
  }
  tabs.forEach(t => {
    t.addEventListener('click', () => showTab(t.dataset.tab));
    t.addEventListener('keydown', e => {
      const i = tabs.indexOf(t);
      let j = null;
      if (e.key === 'ArrowRight') j = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = tabs.length - 1;
      if (j == null) return;
      e.preventDefault();
      showTab(tabs[j].dataset.tab, true);
    });
  });

  /* ---------- Ouverture / fermeture ---------- */
  function openDossier(tab, persoSlug) {
    if (!built) build();
    trigger = document.activeElement;
    dossierOpen = true;
    document.documentElement.classList.add('dossier-open');
    document.body.style.overflow = 'hidden';
    ds.classList.add('open');
    ds.setAttribute('aria-hidden', 'false');
    if (persoSlug) selectPerso(D.characters.findIndex(c => c.slug === persoSlug), true);
    showTab(tab || 'jeu');
    gesture();
    sync();
    setTimeout(() => { const t = $('[role="tab"][aria-selected="true"]', ds); if (t) t.focus({ preventScroll: true }); }, 60);
  }
  function closeDossier() {
    dossierOpen = false;
    ds.classList.remove('open');
    ds.setAttribute('aria-hidden', 'true');
    document.documentElement.classList.remove('dossier-open');
    document.body.style.overflow = '';
    S.setOverride(null);
    sync();
    if (trigger && trigger.focus) trigger.focus({ preventScroll: true });
  }
  $$('[data-ds-open]').forEach(el => el.addEventListener('click', () => openDossier(el.dataset.dsOpen, el.dataset.perso)));
  $('#ds-close').addEventListener('click', closeDossier);
  ds.addEventListener('click', e => { if (e.target === ds) closeDossier(); });

  // Échap et piège du focus (phase de capture : la visionneuse, si elle
  // est ouverte par-dessus, garde la priorité)
  document.addEventListener('keydown', e => {
    if (!dossierOpen || S.isLightboxOpen()) return;
    if (e.key === 'Escape') { e.preventDefault(); closeDossier(); return; }
    if (e.key !== 'Tab') return;
    const f = $$('button, [href], [tabindex]', ds).filter(x => x.tabIndex >= 0 && !x.disabled && x.offsetParent !== null && !x.closest('[hidden]'));
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }, true);

  setUserVol(userVol, false);
  ui();
})();
