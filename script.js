(function () {
  const WEBHOOK     = "https://script.google.com/macros/s/AKfycbySANkv8nF6Nlx33OcN6ITdfgLmafoKNJPywLp07FW1pCfdqoKIAraIiLgKps4EyywBfw/exec";
  const STORAGE_KEY = 'lucca_maristela_unlocked';
  const TOTAL       = 5;

  /* ══════════════════════════════════════════════════════════════════════
     BOOT
  ══════════════════════════════════════════════════════════════════════ */
  requestAnimationFrame(() => document.querySelector('.hero').classList.add('loaded'));
  requestAnimationFrame(() => document.getElementById('lock-screen').classList.add('appeared'));

  /* ── Relógio ── */
  function updateClock() {
    const el = document.getElementById('hero-clock');
    if (!el) return;
    el.textContent = 'Curitiba · ' + new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo'
    });
  }
  updateClock();
  setInterval(updateClock, 30000);

  /* ══════════════════════════════════════════════════════════════════════
     REFS GLOBAIS
  ══════════════════════════════════════════════════════════════════════ */
  const hero           = document.getElementById('hero');
  const heroBg         = document.querySelector('.hero-bg');
  const nav            = document.getElementById('nav');
  const progressBar    = document.getElementById('progress');

  /* manifesto */
  const manifesto          = document.getElementById('manifesto');
  const rail               = manifesto.querySelector('.manifesto-rail');
  const track              = document.getElementById('verses-track');
  const verses             = manifesto.querySelectorAll('.verse');
  const stageImgs          = manifesto.querySelectorAll('.stage-img');
  const stageNum           = document.getElementById('stage-num');
  const stageCurrent       = document.getElementById('stage-current');
  const stageBarFill       = document.getElementById('stage-bar-fill');
  const manifestoStage     = document.getElementById('manifesto-stage');

  /* indicadores de progresso */
  const manifestoProgress  = document.getElementById('manifestoProgress');
  const dots               = document.querySelectorAll('.manifesto-dot');
  const counterCur         = document.querySelector('.manifesto-counter-mobile .cur');
  const swipeHint          = document.getElementById('swipeHint');

  const lastIdx        = TOTAL - 1;
  let   currentStage   = -1;
  let   manifestoInView = false;
  let   ticking         = false;

  /* ══════════════════════════════════════════════════════════════════════
     INDICADORES — dots, contador, seta
  ══════════════════════════════════════════════════════════════════════ */
  function updateManifestoUI(idx) {
    dots.forEach((d, i) => {
      d.classList.toggle('active',  i === idx);
      d.classList.toggle('visited', i <  idx);
    });
    if (manifestoProgress) {
      manifestoProgress.classList.toggle('is-last', idx === lastIdx);
    }
    if (counterCur) counterCur.textContent = String(idx + 1).padStart(2, '0');
  }

  /* ── Swipe hint — mostra 1 vez em dispositivos touch ── */
  const isTouchDevice = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const HINT_KEY      = 'lucca_manifesto_hint_seen';

  if (isTouchDevice && !sessionStorage.getItem(HINT_KEY) && swipeHint) {
    const hintObs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setTimeout(() => {
          swipeHint.classList.add('active');
          setTimeout(() => swipeHint.classList.remove('active'), 2600);
          sessionStorage.setItem(HINT_KEY, '1');
        }, 1200);
        hintObs.disconnect();
      }
    }, { threshold: 0.5 });
    hintObs.observe(manifesto);
  }

  /* ── is-ready: fade-in dos dots quando o stage fica visível ── */
  new IntersectionObserver((entries) => {
    if (manifestoStage) {
      manifestoStage.classList.toggle('is-ready', entries[0].isIntersecting);
    }
  }, { threshold: 0.1 }).observe(manifesto);

  /* ══════════════════════════════════════════════════════════════════════
     MANIFESTO IN VIEW (observer)
  ══════════════════════════════════════════════════════════════════════ */
  new IntersectionObserver(
    (entries) => entries.forEach(e => { manifestoInView = e.isIntersecting; }),
    { threshold: 0, rootMargin: '20% 0px 20% 0px' }
  ).observe(manifesto);

  /* ══════════════════════════════════════════════════════════════════════
     MANIFESTO — animação visual baseada em scroll
     (atualiza visuals em tempo real conforme prog muda)
  ══════════════════════════════════════════════════════════════════════ */
  function onManifestoScroll() {
    if (!manifestoInView) return;
    const rect       = rail.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) return;

    /* 0 = início da seção · 1 = fim da seção */
    const prog = Math.max(0, Math.min(1, -rect.top / scrollable));

    /* slide horizontal */
    const translateX = -prog * lastIdx * window.innerWidth;
    if (track) track.style.transform = 'translate3d(' + translateX + 'px,0,0)';

    /* verso central */
    const idx = Math.max(0, Math.min(lastIdx, Math.round(prog * lastIdx)));

    if (idx !== currentStage) {
      currentStage = idx;

      verses.forEach((v, i)    => v.classList.toggle('active',    i === idx));
      stageImgs.forEach((img, i) => img.classList.toggle('is-active', i === idx));

      const numStr = String(idx + 1).padStart(2, '0');
      if (stageNum)     stageNum.textContent     = numStr;
      if (stageCurrent) stageCurrent.textContent = numStr;
      manifesto.dataset.stage = idx;

      updateManifestoUI(idx);
    }

    if (stageBarFill) stageBarFill.style.height = (prog * 100) + '%';
  }

  /* ══════════════════════════════════════════════════════════════════════
     STAGE SNAP / SCROLL HIJACK
     ────────────────────────────────────────────────────────────────────
     Dentro do manifesto, cada gesto (wheel/swipe/tecla) avança
     exatamente 1 estágio. Nas bordas, o scroll natural volta para
     permitir entrada/saída da seção.
  ══════════════════════════════════════════════════════════════════════ */
  let isAnimatingStage = false;
  const SNAP_DURATION  = 650;  // ms — duração da transição entre estágios
  const EDGE_TOLERANCE = 0.002;

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  /* Animação manual de scroll — sobrescreve scroll-behavior do CSS */
  function manualSmoothScrollTo(targetY) {
    const startY   = window.scrollY;
    const distance = targetY - startY;

    if (Math.abs(distance) < 1) {
      isAnimatingStage = false;
      return;
    }

    const startTime = performance.now();

    function step(now) {
      const elapsed = now - startTime;
      const t       = Math.min(1, elapsed / SNAP_DURATION);
      const y       = startY + distance * easeInOutCubic(t);
      window.scrollTo({ top: y, behavior: 'instant' });

      if (t < 1) requestAnimationFrame(step);
      else       isAnimatingStage = false;
    }
    requestAnimationFrame(step);
  }

  function getRailProg() {
    const rect = rail.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) return 0;
    return -rect.top / scrollable;
  }

  function inStickyZone() {
    const p = getRailProg();
    return p >= -0.001 && p <= 1.001;
  }

  function stageFromScroll() {
    const p = Math.max(0, Math.min(1, getRailProg()));
    return Math.round(p * lastIdx);
  }

  function goToStage(idx) {
    idx = Math.max(0, Math.min(lastIdx, idx));

    const rect = rail.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    if (scrollable <= 0) return;

    const targetProg    = idx / lastIdx;
    const railTopOnPage = window.scrollY + rect.top;
    const targetY       = Math.round(railTopOnPage + targetProg * scrollable);

    isAnimatingStage = true;
    manualSmoothScrollTo(targetY);
  }

  /* ── WHEEL HIJACK ─────────────────────────────────────────────────── */
  window.addEventListener('wheel', (e) => {
    if (!manifestoInView || !inStickyZone()) return;

    const prog      = getRailProg();
    const goingDown = e.deltaY > 0;

    /* Permite saída natural pelas bordas */
    if (!goingDown && prog <= EDGE_TOLERANCE) return;
    if ( goingDown && prog >= 1 - EDGE_TOLERANCE) return;

    /* Captura todo wheel dentro da zona */
    e.preventDefault();

    if (isAnimatingStage) return;
    if (Math.abs(e.deltaY) < 4) return;  // filtra micro-deltas

    goToStage(stageFromScroll() + (goingDown ? 1 : -1));
  }, { passive: false });

  /* ── TOUCH HIJACK ─────────────────────────────────────────────────── */
  let touchStartY    = 0;
  let touchStartTime = 0;
  let touchActive    = false;

  window.addEventListener('touchstart', (e) => {
    if (!manifestoInView || !inStickyZone()) { touchActive = false; return; }
    touchActive    = true;
    touchStartY    = e.touches[0].clientY;
    touchStartTime = Date.now();
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!touchActive) return;

    const prog   = getRailProg();
    const deltaY = touchStartY - e.touches[0].clientY;

    /* Permite saída natural */
    if (deltaY < 0 && prog <= EDGE_TOLERANCE) return;
    if (deltaY > 0 && prog >= 1 - EDGE_TOLERANCE) return;

    if (Math.abs(deltaY) > 6) e.preventDefault();
  }, { passive: false });

  window.addEventListener('touchend', (e) => {
    if (!touchActive) return;
    touchActive = false;
    if (isAnimatingStage) return;

    const deltaY  = touchStartY - e.changedTouches[0].clientY;
    if (Math.abs(deltaY) < 25) return;   // threshold de swipe

    const prog      = getRailProg();
    const goingDown = deltaY > 0;
    if (!goingDown && prog <= EDGE_TOLERANCE) return;
    if ( goingDown && prog >= 1 - EDGE_TOLERANCE) return;

    goToStage(stageFromScroll() + (goingDown ? 1 : -1));
  }, { passive: true });

  /* ── KEYBOARD ─────────────────────────────────────────────────────── */
  window.addEventListener('keydown', (e) => {
    if (!manifestoInView || !inStickyZone() || isAnimatingStage) return;

    const advance = e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ';
    const retreat = e.key === 'ArrowUp'   || e.key === 'PageUp';
    if (!advance && !retreat) return;

    const prog = getRailProg();
    if (advance && prog >= 1 - EDGE_TOLERANCE) return;
    if (retreat && prog <= EDGE_TOLERANCE) return;

    e.preventDefault();
    goToStage(stageFromScroll() + (advance ? 1 : -1));
  });

  /* ── SAFETY NET: snap on scroll-end ──────────────────────────────────
     Captura qualquer drift que tenha passado pelo hijack
     (trackpads inerciais, programmatic scroll, etc).
  ─────────────────────────────────────────────────────────────────────── */
  let snapEndTimer;
  window.addEventListener('scroll', () => {
    if (!manifestoInView || isAnimatingStage || !inStickyZone()) return;
    clearTimeout(snapEndTimer);
    snapEndTimer = setTimeout(() => {
      if (isAnimatingStage) return;
      const p = Math.max(0, Math.min(1, getRailProg()));
      if (p < EDGE_TOLERANCE || p > 1 - EDGE_TOLERANCE) return;

      const idx        = Math.round(p * lastIdx);
      const targetProg = idx / lastIdx;
      if (Math.abs(p - targetProg) < 0.006) return;

      goToStage(idx);
    }, 200);
  }, { passive: true });

  /* ══════════════════════════════════════════════════════════════════════
     SCROLL PRINCIPAL (visuals + nav + hero)
  ══════════════════════════════════════════════════════════════════════ */
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const y    = window.scrollY;
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      const vh   = window.innerHeight;

      nav.classList.toggle('scrolled', y > 60);
      progressBar.style.width = (y / docH * 100) + '%';

      /* hero shrink */
      const heroProgress = Math.max(0, Math.min(1, y / (vh * 0.7)));
      hero.style.setProperty('--hero-progress', heroProgress.toFixed(4));

      /* parallax hero */
      if (heroBg && y < vh * 1.2)
        heroBg.style.transform = 'translate3d(0,' + (y * 0.18) + 'px,0)';

      onManifestoScroll();
      ticking = false;
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  /* dispara 1 vez no boot para inicializar tudo */
  onManifestoScroll();
  onScroll();
  updateManifestoUI(0);

  /* ══════════════════════════════════════════════════════════════════════
     REVEAL GENÉRICO (IntersectionObserver)
  ══════════════════════════════════════════════════════════════════════ */
  const revealObs = new IntersectionObserver((entries) => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); revealObs.unobserve(e.target); }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });

  document.querySelectorAll('.reveal, .reveal-stagger').forEach(el => revealObs.observe(el));

  /* ══════════════════════════════════════════════════════════════════════
     MÁSCARA WHATSAPP
  ══════════════════════════════════════════════════════════════════════ */
  document.getElementById('whatsapp').addEventListener('input', function (e) {
    let v = e.target.value.replace(/\D/g, '').slice(0, 11);
    if      (v.length > 10) v = v.replace(/^(\d{2})(\d{5})(\d{4})$/,   '($1) $2-$3');
    else if (v.length >  6) v = v.replace(/^(\d{2})(\d{4})(\d{0,4})/,  '($1) $2-$3');
    else if (v.length >  2) v = v.replace(/^(\d{2})(\d{0,5})/,         '($1) $2');
    else if (v.length >  0) v = '(' + v;
    e.target.value = v;
  });

  /* ══════════════════════════════════════════════════════════════════════
     TOAST
  ══════════════════════════════════════════════════════════════════════ */
  const toastEl = document.getElementById('toast');
  let toastTO;

  function toast(msg) {
    clearTimeout(toastTO);
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    toastTO = setTimeout(() => toastEl.classList.remove('show'), 5000);
  }

  /* ══════════════════════════════════════════════════════════════════════
     UNLOCK DOSSIÊ
  ══════════════════════════════════════════════════════════════════════ */
  const section    = document.getElementById('cafe-section');
  const lockScreen = document.getElementById('lock-screen');
  const dossier    = document.getElementById('dossier');

  function showDossier() {
    lockScreen.style.display = 'none';
    dossier.classList.add('active');
    requestAnimationFrame(() => requestAnimationFrame(() => dossier.classList.add('visible')));
  }

  function unlockCafe(animate) {
    if (animate) {
      section.classList.add('unlocking');
      setTimeout(() => section.classList.add('unlocked'),              1100);
      setTimeout(() => { section.classList.remove('unlocking'); showDossier(); }, 2400);
    } else {
      section.classList.add('unlocked');
      showDossier();
    }
  }

  /* restore session anterior */
  if (localStorage.getItem(STORAGE_KEY) === '1')
    requestAnimationFrame(() => unlockCafe(false));

  /* ══════════════════════════════════════════════════════════════════════
     WEBHOOK
  ══════════════════════════════════════════════════════════════════════ */
  async function enviar(payload) {
    try {
      await fetch(WEBHOOK, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
      return true;
    } catch (err) { console.error('[envio]', err); return false; }
  }

  /* ══════════════════════════════════════════════════════════════════════
     SUBMIT
  ══════════════════════════════════════════════════════════════════════ */
  const btn     = document.getElementById('submit-btn');
  const btnHTML = btn.innerHTML;

  btn.addEventListener('click', async function () {
    const nome     = document.getElementById('nome').value.trim();
    const email    = document.getElementById('email').value.trim();
    const whatsapp = document.getElementById('whatsapp').value.trim();

    if (!nome || !email || !whatsapp)               { toast('Preencha todos os campos'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast('E-mail inválido'); return; }
    if (whatsapp.replace(/\D/g, '').length < 10)    { toast('WhatsApp incompleto'); return; }

    btn.disabled  = true;
    btn.innerHTML = 'Enviando…';

    const ok = await enviar({
      nome, email, whatsapp,
      origem: 'LP Cerrado Mineiro · Lucca Lab'
    });

    btn.disabled = false;

    if (ok) {
      btn.innerHTML = '✓ Recebido';
      localStorage.setItem(STORAGE_KEY, '1');
      ['nome', 'email', 'whatsapp'].forEach(id => { document.getElementById(id).value = ''; });

      setTimeout(() => section.scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
      setTimeout(() => unlockCafe(true),                                                  900);
      setTimeout(() => toast('Lote revelado · Receita a caminho'),                       2800);
      setTimeout(() => { btn.innerHTML = btnHTML; },                                     5000);
    } else {
      btn.innerHTML = btnHTML;
      toast('Erro ao enviar. Tente novamente.');
    }
  });

})();