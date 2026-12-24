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
  if (new URLSearchParams(location.search).has('pdf')) { modoPdf(); return; }   // versão para imprimir em PDF (ver o fim do arquivo)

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

  // ---------- versão PDF interativa (apresentacao.html?pdf) ----------
  // Cada slide vira uma página 1600×900 já no estado final das animações. Em cada página: cabeçalho com
  // Anterior / Sumário / Próximo, pontos laterais que levam a qualquer slide, e os links e o QR code apontando
  // para o site publicado (o PDF é gerado no servidor local, então nada pode ficar relativo).
  function modoPdf() {
    const BASE = 'https://paulowolf22.github.io/vizin-beta/';
    const dois = (n) => String(n).padStart(2, '0');
    raiz.classList.add('modo-pdf');
    document.querySelectorAll('a[href^="./"]').forEach((a) => { a.href = BASE + a.getAttribute('href').slice(2); a.removeAttribute('target'); });
    document.querySelectorAll('[data-conta]').forEach((el) => {
      const v = Number(el.dataset.conta);
      el.textContent = el.hasAttribute('data-moeda') ? v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) : v.toLocaleString('pt-BR');
    });
    const logo = document.querySelector('.ap-marca svg').outerHTML;
    const seta = (d) => `<svg viewBox="0 0 24 24"><path d="${d}"/></svg>`;

    slides.forEach((s, i) => {
      s.id = 'slide-' + (i + 1);
      // marcador do leitor de PDF: o Edge monta os marcadores pelos títulos, então cada página ganha um título invisível
      // com o nome do slide, e os títulos visíveis deixam de contar
      s.querySelectorAll('h1, h2').forEach((h) => h.setAttribute('role', 'none'));
      s.insertAdjacentHTML('afterbegin', `<h1 class="pdf-marcador">${dois(i + 1)} · ${s.dataset.titulo}</h1>`);
      s.classList.add('visivel', 'ativo');
      const ant = i > 0 ? `<a class="pdf-btn" href="#slide-${i}" title="Slide anterior">${seta('M15 6l-6 6 6 6')}Anterior</a>` : '<span class="pdf-btn off">' + seta('M15 6l-6 6 6 6') + 'Anterior</span>';
      const prox = i < N - 1 ? `<a class="pdf-btn" href="#slide-${i + 2}" title="Próximo slide">Próximo${seta('M9 6l6 6-6 6')}</a>` : `<a class="pdf-btn" href="#slide-1" title="Voltar à capa">Início${seta('M9 6l6 6-6 6')}</a>`;
      const topo = document.createElement('nav');
      topo.className = 'pdf-topo';
      topo.innerHTML = `<a class="pdf-marca" href="${BASE}" title="Abrir o site da VIZIN">${logo}</a><span class="pdf-secao">${i === 0 ? 'Apresentação comercial' : s.dataset.titulo}</span>
        <div class="pdf-ctrl"><a class="pdf-btn" href="#sumario" title="Ver o sumário">Sumário</a>${ant}<span class="pdf-num"><b>${dois(i + 1)}</b> / ${dois(N)}</span>${prox}</div>`;
      const pontos = document.createElement('nav');
      pontos.className = 'pdf-pontos';
      pontos.innerHTML = slides.map((x, k) => `<a href="#slide-${k + 1}" class="${k === i ? 'on' : ''}" title="${dois(k + 1)} · ${x.dataset.titulo}"></a>`).join('');
      s.append(topo, pontos);
    });

    // sumário clicável logo depois da capa
    const desc = ['Seu bairro em movimento', 'Quanto custa vender pelos grandes apps', 'Lojas, vizinhos e dinheiro direto na loja', 'Quem está perto leva', 'Do pedido à porta em 6 passos', 'Painel completo para o balcão', 'Vitrine, rastreio e código de entrega', 'Renda no bairro, 100% da taxa', 'Split do Mercado Pago e formas de pagar', 'Seis garantias em cada etapa', 'Quanto fica na sua mão', 'R$ 149/mês e 0% de comissão', 'Sua loja no ar em 4 passos', 'Teste a versão beta agora'];
    const sum = document.createElement('section');
    sum.className = 's s-sumario visivel ativo';
    sum.id = 'sumario';
    sum.innerHTML = `<div class="fundo"><div class="grade-fundo"></div><div class="luz l1"></div><div class="luz l2"></div></div>
      <nav class="pdf-topo"><a class="pdf-marca" href="${BASE}">${logo}</a><span class="pdf-secao">Sumário</span><div class="pdf-ctrl"><a class="pdf-btn" href="#slide-1">${seta('M15 6l-6 6 6 6')}Capa</a><a class="pdf-btn" href="#slide-2">Começar${seta('M9 6l6 6-6 6')}</a></div></nav>
      <h1 class="pdf-marcador">Sumário</h1><div class="conteudo largo"><span class="rotulo">Sumário · clique para ir ao slide</span><h2 role="none">O que você vai ver</h2>
      <ol class="sumario-lista">${slides.map((x, k) => `<li><a href="#slide-${k + 1}"><span class="n">${dois(k + 1)}</span><span><b>${x.dataset.titulo}</b><small>${desc[k] || ''}</small></span></a></li>`).join('')}</ol>
      <p class="nota">Navegue pelos botões do topo de cada página, pelos pontos à direita ou pelos marcadores do leitor de PDF. Os botões verdes abrem o site e a versão de teste.</p></div>`;
    slides[0].after(sum);

    fotosComVeu();
    luzesComoImagem();

    // QR code apontando para a versão de teste publicada, também clicável
    const qr = $('qr');
    const link = document.createElement('a'); link.href = BASE + '#/teste'; link.title = 'Abrir a versão de teste';
    qr.parentNode.insertBefore(link, qr); link.appendChild(qr);
    const sc = document.createElement('script');
    sc.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
    sc.onload = () => { const q = window.qrcode(0, 'M'); q.addData(BASE + '#/teste'); q.make(); qr.innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); raiz.classList.add('pdf-pronto'); };
    document.head.appendChild(sc);
  }

  // Foto + véu num JPEG por slide (só no PDF). Reproduz em canvas os véus do CSS (.veu-*) e a foto "à direita" com
  // a borda esfumada, na mesma posição em que aparecem na tela (o .fundo tem 12% a mais em cima e embaixo).
  async function fotosComVeu() {
    const W = 1600, H = 900, K = 1.5, EXTRA = H * 0.12;
    const cor = (a) => `rgba(8, 15, 28, ${a})`;
    const linear = (g, x0, y0, x1, y1, paradas) => { const gr = g.createLinearGradient(x0, y0, x1, y1); paradas.forEach(([p, a]) => gr.addColorStop(p, cor(a))); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
    const receitas = {
      's-capa': (g) => { linear(g, 0, 0, W, 0, [[0, .92], [.38, .6], [.66, 0], [1, 0]]); linear(g, 0, H, 0, 0, [[0, .7], [.4, 0], [1, 0]]); },
      's-solucao': (g) => linear(g, 0, 0, W, 0, [[0, .95], [.45, .75], [1, .2]]),
      's-entregador': (g) => linear(g, 0, 0, W, 0, [[0, .9], [.5, .55], [.8, 0], [1, 0]]),
      's-fundador': (g) => linear(g, 0, 0, 0, H, [[0, .82], [1, .9]]),
      's-final': (g) => linear(g, 0, 0, W, 0, [[0, .9], [.5, .55], [.8, 0], [1, 0]]),
    };
    for (const s of slides) {
      const nome = Object.keys(receitas).find((c) => s.classList.contains(c));
      const foto = s.querySelector(':scope > .fundo .foto');
      if (!nome || !foto) continue;
      const img = new Image(); img.src = foto.style.backgroundImage.slice(5, -2);
      try { await img.decode(); } catch { continue; }
      const c = document.createElement('canvas'); c.width = W * K; c.height = H * K;
      const g = c.getContext('2d'); g.scale(K, K);
      g.fillStyle = '#0a1424'; g.fillRect(0, 0, W, H);
      const direita = foto.classList.contains('foto-direita');
      const bx = direita ? W * 0.38 : 0, bw = W - bx, bh = H + 2 * EXTRA;
      const esc = Math.max(bw / img.width, bh / img.height), iw = img.width * esc, ih = img.height * esc;
      const posX = direita ? 0.72 : 0.5;
      const dx = bx + (bw - iw) * posX, dy = -EXTRA + (bh - ih) / 2;
      if (direita) {
        // foto num canvas à parte, esfumada nos primeiros 35% da largura, como a máscara do CSS
        const f = document.createElement('canvas'); f.width = c.width; f.height = c.height;
        const fg = f.getContext('2d'); fg.scale(K, K);
        fg.save(); fg.beginPath(); fg.rect(bx, 0, bw, H); fg.clip(); fg.drawImage(img, dx, dy, iw, ih); fg.restore();
        fg.globalCompositeOperation = 'destination-in';
        const m = fg.createLinearGradient(bx, 0, bx + bw * 0.35, 0); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000');
        fg.fillStyle = m; fg.fillRect(bx, 0, bw, H);
        g.drawImage(f, 0, 0, W, H);
      } else g.drawImage(img, dx, dy, iw, ih);
      receitas[nome](g);
      const camada = document.createElement('div'); camada.className = 'pdf-foto';
      camada.style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.86)})`;
      s.prepend(camada); s.classList.add('com-foto-pdf');
    }
  }

  // Brilhos de fundo (.luz) como imagem: o gradiente radial com transparência também sai errado no pdf.js.
  function luzesComoImagem() {
    const cores = { l1: [184, 243, 74, .45], l2: [64, 140, 255, .42], l3: [127, 230, 207, .35] };
    const cache = {};
    document.querySelectorAll('.luz').forEach((el) => {
      const k = Object.keys(cores).find((c) => el.classList.contains(c)); if (!k) return;
      if (!cache[k]) {
        const [r, g, b, a] = cores[k], c = document.createElement('canvas'); c.width = c.height = 256;
        const x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128 * Math.SQRT2 * 0.65);
        gr.addColorStop(0, `rgba(${r},${g},${b},${a})`); gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
        x.fillStyle = gr; x.fillRect(0, 0, 256, 256); cache[k] = c.toDataURL('image/png');
      }
      el.style.background = `url(${cache[k]}) center / 100% 100% no-repeat`;
    });
  }
})();
