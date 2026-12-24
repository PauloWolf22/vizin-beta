// VIZIN · motor da apresentação comercial (sem biblioteca).
// Uma posição contínua (pos) move todos os slides: o que chega cobre o que sai, o fundo anda mais devagar
// que o slide e as camadas .pz andam em profundidades diferentes (data-d). O dedo arrasta a posição ao vivo.
// Só transform/opacity, e só nos slides visíveis; o rAF para quando nada se mexe.
(() => {
  const palco = document.getElementById('palco');
  const slides = [...palco.querySelectorAll('.s')];
  const N = slides.length;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const raiz = document.documentElement;

  // camadas de cada slide (lidas uma vez)
  const info = slides.map((s, i) => {
    const sombra = document.createElement('div'); sombra.className = 'sombra-saida'; s.appendChild(sombra);
    s.style.zIndex = i + 1;
    return { s, fundo: s.querySelector(':scope > .fundo'), pz: [...s.querySelectorAll('.pz')].map((el) => ({ el, d: Number(el.dataset.d) || 1 })), sombra, conteudo: s.querySelector('.conteudo') };
  });

  // ---------- pontos laterais ----------
  const pontos = $('pontos');
  slides.forEach((s, i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-label', `Ir para ${s.dataset.titulo}`);
    b.innerHTML = `<span>${String(i + 1).padStart(2, '0')} · ${s.dataset.titulo}</span>`;
    b.onclick = () => ir(i);
    pontos.appendChild(b);
  });
  $('total').textContent = String(N).padStart(2, '0');

  // ---------- estado ----------
  const inicial = Math.min(N - 1, Math.max(0, (parseInt(location.hash.slice(1), 10) || 1) - 1));
  let pos = inicial, alvo = inicial, H = innerHeight;
  let tween = null;                 // { de, para, t0, dur }
  let arrasto = null;               // { y0, x0, pos0, t0, eixo }
  let mx = 0, my = 0, mxA = 0, myA = 0;
  let rodando = false, ativoAtual = -1, ultimoAtivo = -1;

  const ease = (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2);   // easeInOutQuart

  function ir(i, dur) {
    i = Math.max(0, Math.min(N - 1, i));
    if (i === alvo && !arrasto && Math.abs(pos - i) < 0.001) return;
    alvo = i;
    const dist = Math.abs(i - pos);
    tween = { de: pos, para: i, t0: performance.now(), dur: dur ?? (reduz ? 420 : Math.min(1500, 1050 + (dist - 1) * 180)) };
    acordar();
  }
  const proximo = () => ir(alvo + 1);
  const anterior = () => ir(alvo - 1);

  // ---------- desenho ----------
  function desenhar() {
    for (let i = 0; i < N; i++) {
      const c = info[i], p = i - pos;
      const visivel = p > -1 && p < 1;
      if (!visivel) { if (c.s.classList.contains('visivel')) { c.s.classList.remove('visivel', 'ativo'); c.s.style.transform = ''; } continue; }
      c.s.classList.add('visivel');
      if (p >= 0) {
        // chegando por baixo: cobre o slide anterior; o fundo anda 45% menos e as camadas atrasam conforme a profundidade
        c.s.style.transform = `translate3d(0, ${p * H}px, 0)`;
        if (c.fundo) c.fundo.style.transform = `translate3d(0, ${reduz ? 0 : -p * H * 0.45}px, 0) scale(${1 + p * 0.08})`;
        for (const l of c.pz) l.el.style.transform = `translate3d(0, ${reduz ? 0 : p * H * 0.22 * l.d}px, 0)`;
        c.sombra.style.opacity = 0;
        if (c.conteudo) c.conteudo.style.opacity = 1;
      } else {
        // saindo para cima: sobe devagar, encolhe um pouco e escurece sob o próximo
        const q = -p;
        c.s.style.transform = `translate3d(0, ${-q * H * 0.32}px, 0) scale(${1 - q * 0.05})`;
        if (c.fundo) c.fundo.style.transform = `translate3d(0, ${reduz ? 0 : q * H * 0.12}px, 0)`;
        for (const l of c.pz) l.el.style.transform = `translate3d(0, ${reduz ? 0 : -q * H * 0.14 * l.d}px, 0)`;
        c.sombra.style.opacity = q * 0.78;
        if (c.conteudo) c.conteudo.style.opacity = 1 - q * 0.6;
      }
    }
    // moldura
    const perto = Math.round(pos);
    $('barra').style.width = `${(pos / (N - 1)) * 100}%`;
    if (perto !== ultimoAtivo) {
      ultimoAtivo = perto;
      $('atual').textContent = String(perto + 1).padStart(2, '0');
      $('secao').textContent = perto === 0 ? 'Apresentação comercial' : slides[perto].dataset.titulo;
      [...pontos.children].forEach((b, k) => b.classList.toggle('on', k === perto));
    }
    // ativa as entradas quando o slide já ocupa quase toda a tela
    const ativo = Math.abs(pos - perto) < 0.18 ? perto : -1;
    if (ativo !== -1 && ativo !== ativoAtual) { ativoAtual = ativo; slides[ativo].classList.add('ativo'); contar(slides[ativo]); }
    for (let i = 0; i < N; i++) if (i !== ativoAtual && Math.abs(i - pos) >= 1) slides[i].classList.remove('ativo');
    if (ativoAtual !== -1 && Math.abs(ativoAtual - pos) >= 1) ativoAtual = -1;
  }

  function quadro(t) {
    let mexendo = false;
    if (tween) {
      const k = Math.min(1, (t - tween.t0) / tween.dur);
      pos = tween.de + (tween.para - tween.de) * ease(k);
      if (k >= 1) { pos = tween.para; tween = null; history.replaceState(null, '', '#' + (alvo + 1)); }
      else mexendo = true;
    }
    if (arrasto) mexendo = true;
    // parallax do mouse (suavizado)
    mxA += (mx - mxA) * 0.08; myA += (my - myA) * 0.08;
    if (Math.abs(mx - mxA) > 0.001 || Math.abs(my - myA) > 0.001) { raiz.style.setProperty('--mx', mxA.toFixed(4)); raiz.style.setProperty('--my', myA.toFixed(4)); mexendo = true; }
    desenhar();
    if (mexendo) requestAnimationFrame(quadro); else rodando = false;
  }
  function acordar() { if (!rodando) { rodando = true; requestAnimationFrame(quadro); } }

  // ---------- contadores ----------
  const moeda = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
  function contar(s) {
    s.querySelectorAll('[data-conta]').forEach((el) => {
      const fim = Number(el.dataset.conta), dinheiro = el.hasAttribute('data-moeda');
      const t0 = performance.now() + 350, dur = 1400;
      const passo = (t) => {
        const k = Math.max(0, Math.min(1, (t - t0) / dur)), v = Math.round(fim * (1 - Math.pow(1 - k, 3)));
        el.textContent = dinheiro ? moeda(v) : v.toLocaleString('pt-BR');
        if (k < 1 && s.classList.contains('ativo')) requestAnimationFrame(passo); else el.textContent = dinheiro ? moeda(fim) : fim.toLocaleString('pt-BR');
      };
      requestAnimationFrame(passo);
    });
  }

  // ---------- roda do mouse / trackpad ----------
  // Dispara na "subida" do gesto e ignora a inércia do trackpad (deltas decrescentes logo depois).
  let ultimoDelta = 0, ultimaRoda = 0, travaAte = 0;
  addEventListener('wheel', (e) => {
    e.preventDefault();
    const agora = performance.now();
    const d = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    const novoGesto = agora - ultimaRoda > 220 || Math.abs(d) > Math.abs(ultimoDelta) * 1.6;
    ultimaRoda = agora; ultimoDelta = d;
    if (agora < travaAte || Math.abs(d) < 6 || !novoGesto) return;
    travaAte = agora + 650;
    d > 0 ? proximo() : anterior();
  }, { passive: false });

  // ---------- teclado ----------
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(k) || (k === ' ' && !e.shiftKey)) { e.preventDefault(); proximo(); }
    else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(k) || (k === ' ' && e.shiftKey)) { e.preventDefault(); anterior(); }
    else if (k === 'Home') { e.preventDefault(); ir(0); }
    else if (k === 'End') { e.preventDefault(); ir(N - 1); }
    else if (k === 'f' || k === 'F') telaCheia();
  });

  // ---------- toque: arrasta ao vivo e solta com impulso ----------
  addEventListener('touchstart', (e) => {
    if (e.target.closest?.('a, button')) return;
    const t = e.touches[0];
    arrasto = { y0: t.clientY, x0: t.clientX, pos0: pos, t0: performance.now(), eixo: null, ultY: t.clientY, ultT: performance.now(), vel: 0 };
    tween = null; acordar();
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!arrasto) return;
    const t = e.touches[0], dy = t.clientY - arrasto.y0, dx = t.clientX - arrasto.x0;
    if (!arrasto.eixo && Math.hypot(dx, dy) > 8) arrasto.eixo = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
    if (!arrasto.eixo) return;
    const delta = arrasto.eixo === 'y' ? dy : dx, dim = arrasto.eixo === 'y' ? H : innerWidth;
    let p = arrasto.pos0 - delta / dim;
    if (p < 0) p *= 0.3; if (p > N - 1) p = N - 1 + (p - N + 1) * 0.3;   // resistência nas pontas
    pos = p;
    const agora = performance.now(), cur = arrasto.eixo === 'y' ? t.clientY : t.clientX;
    arrasto.vel = (cur - arrasto.ultY) / Math.max(1, agora - arrasto.ultT); arrasto.ultY = cur; arrasto.ultT = agora;
  }, { passive: true });
  addEventListener('touchend', () => {
    if (!arrasto) return;
    const a = arrasto; arrasto = null;
    if (!a.eixo) { ir(alvo, 300); return; }
    let destino = Math.round(pos);
    if (performance.now() - a.ultT > 120) a.vel = 0;   // parou o dedo antes de soltar: sem impulso
    if (Math.abs(a.vel) > 0.35) destino = a.vel < 0 ? Math.ceil(pos - 0.02) : Math.floor(pos + 0.02);   // deslize rápido: muda mesmo com pouco arrasto
    destino = Math.max(0, Math.min(N - 1, destino));
    alvo = -1; ir(destino, reduz ? 300 : 620 + Math.abs(destino - pos) * 380);
  });

  // ---------- mouse (profundidade) ----------
  if (matchMedia('(pointer: fine)').matches && !reduz) {
    addEventListener('pointermove', (e) => { mx = (e.clientX / innerWidth - 0.5) * 2; my = (e.clientY / innerHeight - 0.5) * 2; acordar(); }, { passive: true });
    document.addEventListener('pointerleave', () => { mx = my = 0; acordar(); });
  }

  // ---------- botões ----------
  $('prox').onclick = proximo;
  $('ant').onclick = anterior;
  function telaCheia() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); }
  $('cheia').onclick = telaCheia;
  addEventListener('resize', () => { H = innerHeight; desenhar(); });
  addEventListener('hashchange', () => { const n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== alvo) ir(n - 1); });

  // ---------- QR code da versão de teste ----------
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  s.onload = () => { const q = window.qrcode(0, 'M'); q.addData(new URL('./#/teste', location.href).href); q.make(); $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); };
  document.head.appendChild(s);

  // decodifica as fotos dos próximos slides com a página parada, para a primeira passagem não engasgar
  addEventListener('load', () => {
    const urls = [...new Set([...document.querySelectorAll('.foto')].map((el) => el.style.backgroundImage.slice(5, -2)))];
    const fila = () => { const u = urls.shift(); if (!u) return; const i = new Image(); i.src = u; i.decode().catch(() => {}).finally(() => (window.requestIdleCallback || setTimeout)(fila)); };
    fila();
  });

  desenhar();
  requestAnimationFrame(() => desenhar());
})();
