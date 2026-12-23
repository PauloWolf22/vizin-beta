// VIZIN · página de boas-vindas (primeira tela do app).
// Base: estrutura do template Softfocus (React Bits Pro). Refinamento: entrada em camadas do motoboy (rua → palavra
// da marca → piloto), fundo em grade cinética, botões com brilho na borda, cartões com luz que segue o cursor,
// manifesto que acende com a rolagem, vitrine em carrossel 3D, checkout animado e planos com preço que rola.
import { html, useState, useEffect, useRef, brl, aviso } from '../ui.js?v=202612232030';
import { Logo, Simbolo } from '../logo.js?v=202612232030';
import { BotaoTema } from '../tema.js?v=202612232030';
import { focoLiquido } from '../foco.js?v=202612232030';
import { BETA } from '../config.js?v=202612232030';
import { FundoGrade, useLuz, NumeroRolante, reduzMovimento } from '../efeitos.js?v=202612232030';
import { REGRAS_PADRAO as R, taxaEntrega, valorEntregador, modalidadesPermitidas, NOME_MODALIDADE } from '../regras.js?v=202612232030';

const ir = (id) => (e) => { e?.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
const entrar = (modo) => (e) => { e?.preventDefault(); location.hash = '#/entrar' + (modo ? '?' + modo : ''); };
const celular = () => innerWidth <= 760;

// revela elementos [data-rv] quando entram na tela (e números [data-contar] contam até o valor)
function useRevelar(raiz) {
  useEffect(() => {
    const reduz = reduzMovimento();
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('visivel');
      if (e.target.dataset.contar) contar(e.target, reduz);
      io.unobserve(e.target);
    }), { threshold: 0.2, rootMargin: '0px 0px -6% 0px' });
    raiz.current.querySelectorAll('[data-rv],[data-contar]').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
}
function contar(el, reduz) {
  const alvo = Number(el.dataset.contar), pre = el.dataset.pre || '', suf = el.dataset.suf || '';
  if (reduz || !alvo) { el.textContent = pre + alvo + suf; return; }
  const t0 = performance.now(), dur = 1400;
  const passo = (t) => { const p = Math.min(1, (t - t0) / dur), v = Math.round(alvo * (1 - Math.pow(1 - p, 3)));
    el.textContent = pre + v + suf; if (p < 1) requestAnimationFrame(passo); };
  requestAnimationFrame(passo);
}

const Seta = () => html`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17L17 7M8 7h9v9"/></svg>`;
const Chevrons = () => html`<span class="vz-chev"><i>›</i><i>›</i><i>›</i></span>`;
const Check = () => html`<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.2 4.2L19 7"/></svg>`;
const Lado = ({ d }) => html`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d=${d < 0 ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} /></svg>`;

// ícones lineares (manual: traço consistente, cantos controlados)
const ICONES = {
  a_pe: 'M13 4.5a1.5 1.5 0 1 0 0-.01M10 21l2-6 2.5 2.5V21M9.5 11.5L11 8l3 1.5 2 3M11 8l-1.5 6.5L7 21M14 9.5l-1 4',
  bicicleta: 'M5.5 17.5a3.5 3.5 0 1 0 0-.01M18.5 17.5a3.5 3.5 0 1 0 0-.01M5.5 17.5L9 9h6l3.5 8.5M9 9l3 8.5h-3M14 6h3',
  bike_eletrica: 'M5.5 17.5a3.5 3.5 0 1 0 0-.01M18.5 17.5a3.5 3.5 0 1 0 0-.01M5.5 17.5L9 9h6l3.5 8.5M9 9l3 8.5M13 2l-2 4h3l-2 4',
  moto: 'M5 17.5a3 3 0 1 0 0-.01M19 17.5a3 3 0 1 0 0-.01M5 17.5h5l3-5h4l2 5M8 12.5h5M15 7.5h3l1 5',
  carro: 'M4 16.5V12l2-5h12l2 5v4.5M4 16.5h16M6.5 19.5v-3M17.5 19.5v-3M4 12h16M7.5 14.2h.01M16.5 14.2h.01',
  vitrine: 'M4 9.5V20h16V9.5M3 4h18l-1.5 5.5a2.5 2.5 0 0 1-4.75 0 2.5 2.5 0 0 1-4.75 0 2.5 2.5 0 0 1-4.75 0zM10 20v-5h4v5',
  pix: 'M12 3l3.5 3.5L12 10 8.5 6.5zM12 14l3.5 3.5L12 21l-3.5-3.5zM3 12l3.5-3.5L10 12l-3.5 3.5zM14 12l3.5-3.5L21 12l-3.5 3.5z',
  pino: 'M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11zM12 12.2a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4z',
  rota: 'M5 19a2 2 0 1 0 0-.01M19 5a2 2 0 1 0 0-.01M7 19h7.5a3.5 3.5 0 0 0 0-7h-5a3.5 3.5 0 0 1 0-7H17',
};
const Icone = ({ n, t = 26 }) => html`<svg width=${t} height=${t} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d=${ICONES[n]} /></svg>`;

export function Inicio({ usuario }) {
  const raiz = useRef();
  const [rolou, setRolou] = useState(false);
  const [menu, setMenu] = useState(false);
  useRevelar(raiz);
  useLuz(raiz);
  // desempenho: seções fora da tela pausam as animações em loop (pulso, fluxo da rota, brilho dos botões...)
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('vz-pausa', !e.isIntersecting)), { rootMargin: '120px 0px' });
    raiz.current.querySelectorAll('section, .vz-final, footer').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    const f = () => setRolou(scrollY > 24);
    f(); addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
  const links = [['sobre', 'O que é'], ['como', 'Como funciona'], ['planos', 'Para lojas'], ['entregadores', 'Para entregadores'], ['duvidas', 'Dúvidas']];
  return html`<div class="vz" ref=${raiz}>
    <div class="vz-aurora" aria-hidden="true"><i /><i /><i /></div>
    <${FundoGrade} />
    <header class=${'vz-nav' + (rolou ? ' rolou' : '') + (menu ? ' aberto' : '')}>
      <a href="#" class="vz-nav-logo" aria-label="VIZIN, início" onClick=${(e) => { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); }}><${Logo} altura=${26} /></a>${BETA && html`<span class="vz-beta" title="Versão beta de demonstração">Beta</span>`}
      <nav>${links.map(([id, t]) => html`<a href=${'#' + id} onClick=${(e) => { setMenu(false); ir(id)(e); }}>${t}</a>`)}
        ${!usuario && html`<a class="vz-nav-so-menu" href="#/entrar" onClick=${entrar()}>Entrar</a>`}
        <div class="vz-nav-tema-menu"><span>Tema claro</span><${BotaoTema} /></div></nav>
      <div class="vz-nav-acoes">
        <${BotaoTema} classe="vz-tema-nav" />
        ${usuario
          ? html`<a class="vz-btn" href="#/app">Abrir meu painel</a>`
          : html`<a class="vz-nav-entrar" href="#/entrar" onClick=${entrar()}>Entrar</a>
                 <a class="vz-btn" href="#/entrar?parceiro" onClick=${entrar('parceiro')}>Seja parceiro</a>`}
        <button class="vz-menu" aria-label="Menu" aria-expanded=${menu} onClick=${() => setMenu(!menu)}><span /><span /></button>
      </div>
    </header>
    <main>
      <${Hero} />
      <${Sobre} />
      <${Vitrine} />
      <${Como} />
      <${Entregadores} />
      <${Numeros} />
      <${Planos} />
      <${Duvidas} />
      <${Final} />
    </main>
    <${Rodape} links=${links} />
  </div>`;
}

/* ---------- hero: a rua chega em velocidade, o piloto entra em foco e a marca sobe por trás dele ---------- */
function Hero() {
  const ref = useRef();
  const rastro = useRef();
  useEffect(() => {
    const el = ref.current;
    if (reduzMovimento()) { el.classList.add('pronto'); return; }
    const palco = el.querySelector('.vz-hero-palco');
    const fRua = el.querySelector('#vz-borrao-rua feGaussianBlur'), fPil = el.querySelector('#vz-borrao-piloto feGaussianBlur');
    const suave = (p) => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3);
    const cv = rastro.current, cx = cv.getContext('2d');
    let raf = 0;
    // Entrada: a rua borra na horizontal como em velocidade, o piloto entra em foco antes dela e rastros de luz cruzam a cena.
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = r.width * dpr; cv.height = r.height * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const forca = 70 * Math.min(1, Math.max(0.45, r.width / 1100));   // palco estreito (celular) pede desfoque menor
    const linhas = Array.from({ length: 70 }, () => ({ y: r.height * (0.18 + Math.random() * 0.7), x: Math.random() * r.width, c: 40 + Math.random() * 220,
      v: (Math.random() < 0.5 ? -1 : 1) * (600 + Math.random() * 1400), lima: Math.random() < 0.35, e: 1 + Math.random() * 1.6 }));
    // Depois da entrada: foco líquido. A foto escorre atrás do cursor/dedo (rua e piloto juntos, a palavra fica entre eles) e volta ao foco.
    const foco = focoLiquido({ area: palco, escuta: el, imagens: [...palco.querySelectorAll('.vz-hero-rua img, .vz-hero-piloto img')] });
    el.classList.add('entrando');
    const t0 = performance.now();
    const quadro = (t) => {
      const s = (t - t0) / 1000;
      const rua = forca * (1 - suave((s - 0.2) / 2.0)), pil = forca * (1 - suave((s - 0.05) / 1.15));
      fRua.setAttribute('stdDeviation', `${rua.toFixed(2)} ${(rua * 0.03).toFixed(2)}`);
      fPil.setAttribute('stdDeviation', `${pil.toFixed(2)} ${(pil * 0.03).toFixed(2)}`);
      cx.clearRect(0, 0, r.width, r.height);
      const a = 1 - suave(s / 1.6);
      for (const l of linhas) {
        const x = ((l.x + l.v * s) % (r.width + 300) + r.width + 300) % (r.width + 300) - 150;
        const g = cx.createLinearGradient(x, 0, x + l.c, 0), cor = l.lima ? '184, 243, 74' : '244, 247, 242';
        g.addColorStop(0, `rgba(${cor}, 0)`); g.addColorStop(0.5, `rgba(${cor}, ${0.55 * a})`); g.addColorStop(1, `rgba(${cor}, 0)`);
        cx.fillStyle = g; cx.fillRect(x, l.y, l.c, l.e);
      }
      if (s < 2.4) raf = requestAnimationFrame(quadro);
      else { cx.clearRect(0, 0, r.width, r.height); el.classList.remove('entrando'); el.classList.add('pronto'); foco?.ligar(); }
    };
    raf = requestAnimationFrame(quadro);
    const primeiroToque = () => el.classList.add('tocou');
    el.addEventListener('pointerdown', primeiroToque, { once: true });

    // profundidade: a palavra e a rota se movem um pouco com o cursor (o piloto e a rua ficam presos à foto)
    const mover = (e) => { el.style.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3)); el.style.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3)); };
    const rolar = () => el.style.setProperty('--sy', Math.min(1, scrollY / innerHeight).toFixed(3));
    addEventListener('pointermove', mover, { passive: true }); addEventListener('scroll', rolar, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener('pointermove', mover); removeEventListener('scroll', rolar);
      foco?.destruir(); el.removeEventListener('pointerdown', primeiroToque); };
  }, []);
  return html`<section class="vz-hero" ref=${ref}>
    <svg class="vz-filtros" width="0" height="0" aria-hidden="true">
      <filter id="vz-borrao-rua" x="-10%" y="-2%" width="120%" height="104%"><feGaussianBlur stdDeviation="70 2" /></filter>
      <filter id="vz-borrao-piloto" x="-10%" y="-2%" width="120%" height="104%"><feGaussianBlur stdDeviation="70 2" /></filter>
    </svg>
    <div class="vz-hero-quadro">
      <div class="vz-hero-palco">
        <div class="vz-hero-rua"><img src="img/entregador-bag.jpg" fetchpriority="high" alt="Entregador VIZIN de costas, de moto, com a bag da marca numa rua arborizada do bairro" /></div>
        <svg class="vz-hero-rota" viewBox="0 0 2200 1115" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs><linearGradient id="vz-rota-g" x1="905" y1="958" x2="670" y2="846" gradientUnits="userSpaceOnUse">
            <stop offset="0" stop-color="#B8F34A" stop-opacity="0" /><stop offset=".25" stop-color="#B8F34A" stop-opacity=".95" /><stop offset="1" stop-color="#B8F34A" stop-opacity=".9" /></linearGradient></defs>
          <path class="brilho" d="M905 958 C840 928 760 888 670 846" />
          <path class="linha" d="M905 958 C840 928 760 888 670 846" />
          <path class="fluxo" d="M905 958 C840 928 760 888 670 846" />
          <g class="destino" transform="translate(670 846)"><circle r="26" class="onda" /><circle r="9" /></g>
        </svg>
        <div class="vz-hero-marca" aria-hidden="true"><span>vizin</span></div>
        <div class="vz-hero-piloto" aria-hidden="true"><img src="img/entregador-bag.jpg" alt="" /></div>
        <canvas class="vz-hero-rastro" ref=${rastro} aria-hidden="true" />
        <span class="vz-hero-dica" aria-hidden="true"><i />Deslize o dedo na foto</span>
      </div>
      <div class="vz-hero-texto">
        <span class="vz-hero-selo"><i />Piloto aberto em Taguatinga Norte</span>
        <h1><span>Seu bairro</span><span class="suave">em movimento.</span></h1>
        <p>A VIZIN junta as lojas do bairro e os vizinhos que entregam a pé, de bike, moto ou carro. Quem está perto leva: você pede perto, recebe rápido e acompanha tudo pelo app.</p>
        <div class="vz-hero-cta">
          <a class="vz-btn vz-btn-seta" href="#/entrar?parceiro" onClick=${entrar('parceiro')}><${Chevrons} /><span>Quero ser parceiro</span></a>
          <a class="vz-link" href="#entregadores" onClick=${ir('entregadores')}>Quero entregar <${Seta} /></a>
        </div>
      </div>
      <a class="vz-hero-cartao" href="#como" onClick=${ir('como')}>
        <span class="vz-hero-cartao-mapa" aria-hidden="true">
          <svg viewBox="0 0 60 60"><path d="M10 48 L22 48 L30 32 L40 32 L50 14" /><circle cx="10" cy="48" r="3.5" /><circle cx="50" cy="14" r="4.5" class="fim" /></svg>
        </span>
        <span class="vz-hero-cartao-txt">
          <span class="vz-hero-cartao-topo"><span class="vz-selo lime">Ao vivo</span><small>Pedido #1042</small></span>
          <strong>Saiu da padaria do bairro</strong>
          <small>Chega em 12 minutos · 0,7 km</small>
        </span>
      </a>
    </div>
    <a class="vz-rolar" href="#sobre" onClick=${ir('sobre')} aria-label="Rolar para baixo"><span /></a>
  </section>`;
}

/* ---------- o que é: manifesto que acende com a rolagem + quatro cartões com luz ---------- */
function Sobre() {
  const man = useRef();
  const frase = [
    ['A', 'VIZIN', 'é', 'o', 'delivery', 'do', 'seu', 'bairro.'],
    ['Lojas', 'daqui', '[img:comercio]', 'e', 'vizinhos', 'que', 'entregam', '[img:entregador-bag]'],
    ['com', 'cada', 'pedido', 'acompanhado', 'do', 'começo', 'ao', 'fim.'],
  ].flat();
  useEffect(() => {
    const el = man.current, ps = [...el.querySelectorAll('.vz-palavra, .vz-pilula')];
    if (reduzMovimento()) { ps.forEach((p) => p.style.setProperty('--o', 1)); return; }
    const f = () => {
      const r = el.getBoundingClientRect(), c = r.top + r.height / 2;
      const p = Math.min(1, Math.max(0, (innerHeight * 0.9 - c) / (innerHeight * 0.5)));
      const aceso = p * (ps.length + 3);
      ps.forEach((s, i) => { const v = Math.min(1, Math.max(0, aceso - i)).toFixed(3); if (s._o !== v) { s._o = v; s.style.setProperty('--o', v); } });
    };
    f(); addEventListener('scroll', f, { passive: true }); addEventListener('resize', f);
    return () => { removeEventListener('scroll', f); removeEventListener('resize', f); };
  }, []);
  const cartoes = [
    ['vitrine', 'Descobrir', 'O que existe por perto', 'Distribuidora, padaria, ótica, conveniência: as lojas do bairro numa vitrine só.'],
    ['pix', 'Pedir', 'Pague como já paga', 'Pix direto para a loja ou dinheiro na entrega. Sem cadastro de cartão.'],
    ['rota', 'Entregar', 'Quem está perto leva', 'A oferta vai para os vizinhos mais próximos: a pé, de bike, moto ou carro.'],
    ['pino', 'Acompanhar', 'Do aceite à porta', 'Status em tempo real e código de entrega para confirmar quem recebeu.'],
  ];
  return html`<section class="vz-sec vz-sobre" id="sobre">
    <span class="vz-rotulo centro">O que é a VIZIN</span>
    <h2 class="vz-manifesto" ref=${man}>${frase.map((p, i) => p.startsWith('[img:')
      ? html`<span class="vz-pilula"><img src=${`img/${p.slice(5, -1)}.jpg`} alt="" loading="lazy" decoding="async" /></span> `
      : html`<span class=${'vz-palavra' + (i > 7 ? ' suave' : '')}>${p}</span> `)}</h2>
    <p class="vz-sub" data-rv>Uma plataforma de comércio e logística hiperlocal: aproxima pessoas, estabelecimentos e entregadores independentes de um mesmo bairro, sem ser só mais um aplicativo de delivery.</p>
    <div class="vz-grade-cartoes">
      ${cartoes.map(([ic, selo, t, d], i) => html`<article class="vz-cartao vz-luz" data-rv style=${`--i:${i}`}>
        <div class="vz-cartao-topo"><span class="vz-indice">0${i + 1}</span><span class="vz-cartao-icone"><${Icone} n=${ic} t=${22} /></span></div>
        <div class="vz-cartao-corpo"><span class="vz-cartao-selo">${selo}</span><h3>${t}</h3><p>${d}</p></div>
      </article>`)}
    </div>
  </section>`;
}

/* ---------- vitrine: carrossel 3D com as fotos do bairro ---------- */
const VITRINE = [
  ['distribuidora', 'Distribuidora', 'Bebidas, água, gás e gelo', 'Loja âncora do piloto'],
  ['loja-acougue', 'Açougue', 'Picanha, linguiça e cortes do dia', 'Na bag térmica'],
  ['comercio', 'Padaria e café', 'Pão quente sem sair de casa', 'Pedido em poucos toques'],
  ['loja-roupas', 'Loja de roupas', 'Da vitrine do bairro para a sua porta', 'Moda local'],
  ['entregador-bag', 'Entrega do bairro', 'A pé, de bike, moto ou carro', 'Quem está perto leva'],
  ['loja-drogaria', 'Drogaria', 'Higiene, cuidados e farmácia do dia a dia', 'Perto de casa'],
  ['loja-varejao', 'Varejão', 'Fruta, verdura e legume fresquinhos', 'Direto da banca'],
  ['onibus', 'VIZIN na rua', 'Uma marca que o bairro reconhece', 'Presença local'],
];
function Vitrine() {
  const n = VITRINE.length;
  const [atual, setAtual] = useState(0);
  const [dx, setDx] = useState(0);
  const arr = useRef(null);
  const mover = (d) => setAtual((a) => (a + d + n) % n);
  const soltar = () => { if (arr.current == null) return; if (Math.abs(dx) > 50) mover(dx < 0 ? 1 : -1); setDx(0); arr.current = null; };
  return html`<section class="vz-sec vz-vitrine">
    <div class="vz-vitrine-cab" data-rv>
      <div><span class="vz-rotulo">Vitrine do bairro</span><h2>Tudo do bairro,<br/><span class="suave">num app só.</span></h2></div>
      <p>Cada loja sobe as próprias fotos e monta o catálogo. O cliente vê o que existe por perto, quanto custa e quanto tempo leva.</p>
    </div>
    <div class="vz-warp" tabIndex="0" role="region" aria-roledescription="carrossel" aria-label="Fotos da vitrine"
      onKeyDown=${(e) => { if (e.key === 'ArrowRight') mover(1); if (e.key === 'ArrowLeft') mover(-1); }}
      onPointerDown=${(e) => { arr.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove=${(e) => arr.current != null && setDx(e.clientX - arr.current)} onPointerUp=${soltar} onPointerCancel=${soltar}>
      <div class="vz-warp-palco">
        ${VITRINE.map((c, i) => {
          let rel = (i - atual + n) % n; if (rel > n / 2) rel -= n;
          const p = rel + dx / 320, ab = Math.abs(p);
          const st = `--p:${p.toFixed(3)}; --ab:${Math.min(ab, 2).toFixed(3)}; z-index:${10 - Math.round(ab * 2)}; opacity:${ab > 1.6 ? 0 : 1}`;
          return html`<figure class=${'vz-warp-carta' + (rel === 0 ? ' centro' : '') + (dx ? ' arrastando' : '')} style=${st} onClick=${() => rel !== 0 && !dx && mover(rel)}>
            <img src=${`img/${c[0]}.jpg`} alt=${c[1]} draggable="false" loading="lazy" decoding="async" />
            <span class="vz-warp-chip">${c[3]}</span>
            <figcaption><strong>${c[1]}</strong><small>${c[2]}</small></figcaption>
          </figure>`;
        })}
      </div>
      <div class="vz-warp-controle">
        <button class="vz-redondo" aria-label="Anterior" onClick=${() => mover(-1)}><${Lado} d=${-1} /></button>
        <div class="vz-warp-pontos">${VITRINE.map((_, i) => html`<i class=${i === atual ? 'on' : ''} />`)}</div>
        <button class="vz-redondo" aria-label="Próxima" onClick=${() => mover(1)}><${Lado} d=${1} /></button>
      </div>
    </div>
  </section>`;
}

/* ---------- como funciona: processo fixado em quatro passos ---------- */
const PASSOS = [
  ['Pedido', 'O cliente escolhe na vitrine das lojas do bairro, vê a taxa antes de fechar e paga por Pix direto para a loja ou na entrega.'],
  ['Loja aceita', 'A loja recebe o pedido no painel, informa o tempo de preparo e avisa quando está pronto para retirada.'],
  ['Oferta', `A corrida vai para os ${R.oferta.grupo} entregadores mais próximos e aptos para a distância e o peso. Quem aceitar primeiro leva.`],
  ['Entrega', 'O entregador navega pelo Google Maps ou Waze e conclui com o código do cliente. Tudo fica registrado.'],
];
function Como() {
  const ref = useRef();
  const t0 = useRef();
  const [passo, setPasso] = useState(0);
  const taxa = taxaEntrega(0.7), itens = 27;
  const [total, setTotal] = useState(itens);
  useEffect(() => {
    const f = () => {
      const r = ref.current.getBoundingClientRect();
      const p = Math.min(0.999, Math.max(0, -r.top / (r.height - innerHeight)));
      setPasso(Math.floor(p * PASSOS.length));
    };
    // no celular a seção não fica fixada: os passos giram sozinhos
    if (celular()) { const t = setInterval(() => setPasso((p) => (p + 1) % PASSOS.length), 4200); return () => clearInterval(t); }
    f(); addEventListener('scroll', f, { passive: true });
    return () => removeEventListener('scroll', f);
  }, []);
  useEffect(() => {
    if (passo !== 0) return;
    setTotal(itens);
    // checkout: a taxa de entrega "voa" até o total (caminho medido na hora, já com o layout final)
    const tela = t0.current, de = tela.querySelector('.vz-item.entrega b'), para = tela.querySelector('.vz-tela-pe b');
    const ponto = (el) => { const r = el.getBoundingClientRect(), base = tela.getBoundingClientRect(), k = base.width / tela.offsetWidth; return [(r.left + r.width / 2 - base.left) / k, (r.top + r.height / 2 - base.top) / k]; };
    const [x1, y1] = ponto(de), [x2, y2] = ponto(para);
    tela.style.setProperty('--voo', `path('M ${x1} ${y1} C ${x1 - 200} ${y1 - 40}, ${x2 - 230} ${y2 + 50}, ${x2} ${y2}')`);
    if (reduzMovimento()) { setTotal(itens + taxa); return; }
    let raf; const atraso = setTimeout(() => {
      const ini = performance.now();
      const f = (t) => { const p = Math.min(1, (t - ini) / 600); setTotal(itens + taxa * (1 - Math.pow(1 - p, 3))); if (p < 1) raf = requestAnimationFrame(f); };
      raf = requestAnimationFrame(f);
    }, 1450);
    return () => { clearTimeout(atraso); cancelAnimationFrame(raf); };
  }, [passo]);
  const irPara = (i) => { if (celular()) return setPasso(i); const r = ref.current; scrollTo({ top: r.offsetTop + (i + 0.5) * ((r.offsetHeight - innerHeight) / PASSOS.length), behavior: 'smooth' }); };
  return html`<section class="vz-como" id="como" ref=${ref}>
    <div class="vz-como-fixo">
      <div class="vz-como-esq">
        <span class="vz-rotulo">Como funciona</span>
        <h2>Do pedido<br/>à porta em <span class="suave">quatro passos</span></h2>
        <ol>${PASSOS.map(([t, d], i) => html`<li class=${i === passo ? 'on' : ''} onClick=${() => irPara(i)}>
          <span class="vz-indice">0${i + 1}</span><div><strong>${t}</strong><p>${d}</p></div>
          ${i === passo && html`<i class="vz-li-barra" />`}</li>`)}</ol>
      </div>
      <div class="vz-como-tela vz-escuro" data-passo=${passo}>
        <div class="vz-tela-fundo" />
        <div class=${'vz-tela vz-t0' + (passo === 0 ? ' on' : '')} ref=${t0}>
          <div class="vz-tela-cab"><span>Distribuidora Parceira</span><small>Aberta · 0,5 km</small></div>
          <div class="vz-item"><span>Galão de água 20 L</span><b>${brl(14)}</b></div>
          <div class="vz-item"><span>Fardo de refrigerante</span><b>${brl(13)}</b></div>
          <div class="vz-item entrega"><span>Entrega · 0,7 km de rota</span><b>${brl(taxa)}</b></div>
          <div class="vz-tela-pe"><span>Pix para a loja</span><b>${brl(total)}</b></div>
          <small class="vz-tela-dica"><${Check} /> ${brl(taxa)} da entrega vão 100% para o entregador</small>
          <div class="vz-tela-botoes"><i class="branco">Fazer pedido</i></div>
          <div class="vz-voo" aria-hidden="true"><b>+ ${brl(taxa)}</b>${Array.from({ length: 12 }, (_, k) => html`<i style=${`--k:${k}`} />`)}</div>
        </div>
        <div class=${'vz-tela vz-t1' + (passo === 1 ? ' on' : '')}>
          <div class="vz-tela-cab"><span>Novo pedido #1042</span><small>há 20 s</small></div>
          <div class="vz-previsao"><span>Tempo de preparo</span><div>${[10, 15, 20, 30].map((m) => html`<i class=${m === 15 ? 'on' : ''}>${m} min</i>`)}</div></div>
          <div class="vz-tela-botoes"><i>Recusar</i><i class="pri">Aceitar pedido</i></div>
        </div>
        <div class=${'vz-tela vz-t2' + (passo === 2 ? ' on' : '')}>
          <div class="vz-tela-cab"><span>Nova corrida</span><small>Bike elétrica · 0,7 km</small></div>
          <div class="vz-oferta-valor">${brl(valorEntregador(taxa))}</div>
          <div class="vz-barra"><i /></div>
          <small class="suave">Responda em ${R.oferta.segundos} s · retirada na Distribuidora Parceira</small>
          <div class="vz-tela-botoes"><i>Recusar</i><i class="pri">Aceitar corrida</i></div>
        </div>
        <div class=${'vz-tela vz-t3' + (passo === 3 ? ' on' : '')}>
          <div class="vz-tela-cab"><span>Entrega concluída</span><small>12 min</small></div>
          <div class="vz-codigo">${'4827'.split('').map((d) => html`<i>${d}</i>`)}</div>
          <div class="vz-ok"><${Check} /> Recebido por Ana · código confere</div>
        </div>
        <div class="vz-tela-contador">${passo + 1} de ${PASSOS.length}<span><i style=${`width:${((passo + 1) / PASSOS.length) * 100}%`} /></span></div>
      </div>
    </div>
  </section>`;
}

/* ---------- entregadores: modalidades, recebimento e simulador ---------- */
function Entregadores() {
  const [km, setKm] = useState(1.5);   // começa numa corrida curta: o "a pé" (diferencial) aparece ativo
  const taxa = taxaEntrega(km * R.taxa_entrega.fator_rota);
  const pode = modalidadesPermitidas(km * R.taxa_entrega.fator_rota, 5, []);
  const trilho = useRef();
  const arr = useRef(null);
  const recebimento = [
    ['Veja antes de aceitar', 'A oferta mostra o valor da corrida, a loja e a distância. Aceita só o que compensa.'],
    ['Entregue com código', 'O cliente informa o código de 4 dígitos. Sem código, a entrega não fecha: proteção para você.'],
    ['Receba por Pix da loja', `A taxa de entrega é 100% sua, com mínimo de ${brl(R.remuneracao.minimo)}. A loja paga o Pix logo após a entrega.`],
    ['Confirme no app', `Você marca que recebeu e tudo fica no histórico. Cliente ausente? Você recebe ${R.remuneracao.falha_pct * 100}% da corrida.`],
  ];
  const pct = ((km - 0.5) / 7.5) * 100;
  return html`<section class="vz-sec vz-entreg" id="entregadores">
    <div class="vz-cab-sec" data-rv>
      <span class="vz-rotulo">Para entregadores</span>
      <h2>Entregue no seu bairro.<br/><span class="suave">Receba por corrida.</span></h2>
      <p>Sem chefe, sem meta e sem mensalidade. Fique online quando quiser e receba ofertas perto de você, conforme o seu veículo. <b class="vz-destaque-ape">Não tem veículo? Entregue a pé</b>: pedidos leves, a poucas quadras de casa.</p>
    </div>
    <div class="vz-trilho" ref=${trilho}
      onPointerDown=${(e) => { arr.current = { x: e.clientX, s: trilho.current.scrollLeft }; }}
      onPointerMove=${(e) => { if (arr.current) trilho.current.scrollLeft = arr.current.s - (e.clientX - arr.current.x); }}
      onPointerUp=${() => (arr.current = null)} onPointerLeave=${() => (arr.current = null)}>
      ${R.modalidades_ativas.map((m, i) => html`<div class=${'vz-modal vz-luz' + (pode.includes(m) ? ' apto' : '') + (m === 'a_pe' ? ' vz-modal-ape' : '')}>
        <div class="vz-modal-topo"><span class="vz-modal-icone"><${Icone} n=${m} /></span><span class="vz-indice">0${i + 1}</span></div>
        <strong>${NOME_MODALIDADE[m]}</strong>${m === 'a_pe' && html`<span class="vz-selo-ape" title="Só em pedidos pagos pelo app">Diferencial VIZIN</span>`}
        <dl><div><dt>Distância</dt><dd>até ${R.limite_km[m]} km</dd></div><div><dt>Carga</dt><dd>até ${R.carga_max_kg[m]} kg</dd></div></dl>
        <span class="vz-modal-estado">${pode.includes(m) ? 'Pode levar esta corrida' : 'Fora do limite desta corrida'}</span>
      </div>`)}
    </div>
    <div class="vz-recebe">
      <div class="vz-recebe-passos">
        <h3>Como funciona o recebimento</h3>
        ${recebimento.map(([t, d], i) => html`<div class="vz-recebe-passo" data-rv style=${`--i:${i}`}><span>${i + 1}</span><div><strong>${t}</strong><p>${d}</p></div></div>`)}
        <p class="vz-nota">A VIZIN não fica com o seu dinheiro: o cliente paga a loja, a loja paga você e o app registra cada repasse.</p>
      </div>
      <div class="vz-calc vz-luz vz-escuro" data-rv>
        <span class="vz-rotulo">Simule uma corrida</span>
        <label>Distância da loja até o cliente<b>${km.toLocaleString('pt-BR')} km</b>
          <input type="range" min="0.5" max="8" step="0.5" value=${km} style=${`--pct:${pct}%`} onInput=${(e) => setKm(Number(e.target.value))} /></label>
        <div class="vz-calc-valor"><small>Você recebe</small><strong>${brl(valorEntregador(taxa))}</strong></div>
        <div class="vz-calc-regra">${brl(R.taxa_entrega.base)} + ${brl(R.taxa_entrega.por_km)} por km de rota · mínimo ${brl(R.taxa_entrega.minimo)} · máximo ${brl(R.taxa_entrega.maximo)}</div>
        <div class="vz-calc-mods">${R.modalidades_ativas.map((m) => html`<span class=${pode.includes(m) ? 'on' : ''}>${NOME_MODALIDADE[m]}</span>`)}</div>
        <a class="vz-btn lime largo" href="#/entrar?entregador" onClick=${entrar('entregador')}>Quero entregar</a>
      </div>
    </div>
  </section>`;
}

/* ---------- números: grade de linhas finas, no estilo editorial ---------- */
function Numeros() {
  const dados = [
    { v: 0, suf: '%', t: 'de comissão por pedido para as lojas fundadoras' },
    { v: 100, suf: '%', t: 'da taxa de entrega vai para quem entrega' },
    { v: 0, pre: 'R$ ', t: 'de implantação para a loja fundadora' },
    { v: R.oferta.segundos, suf: ' s', t: 'para o entregador responder cada oferta' },
  ];
  return html`<section class="vz-sec vz-numeros">
    <div class="vz-numeros-cab" data-rv><span class="vz-rotulo">Por que a VIZIN</span><h2>Feito para o bairro<br/><span class="suave">que já se conhece</span></h2></div>
    <div class="vz-numeros-grade">
      <article class="vz-aviso vz-luz" data-rv>
        <div class="vz-aviso-app"><${Simbolo} tamanho=${22} /><span>VIZIN · agora</span></div>
        <p>“Seu pedido saiu da padaria do bairro e chega em 12 minutos.”</p>
        <footer><span class="vz-avatar"><${Simbolo} tamanho=${20} /></span><div><strong>É assim que a VIZIN fala com você</strong><small>Direto, útil e perto</small></div></footer>
      </article>
      <div class="vz-stats">
        ${dados.map((d, i) => html`<div class="vz-stat vz-luz" data-rv style=${`--i:${i}`}>
          <span class="vz-indice">0${i + 1}</span>
          <strong data-contar=${d.v} data-pre=${d.pre || ''} data-suf=${d.suf || ''}>${(d.pre || '') + '0' + (d.suf || '')}</strong>
          <span>${d.t}</span>
        </div>`)}
      </div>
    </div>
  </section>`;
}

/* ---------- planos ---------- */
function Preco({ valor }) {
  const [v, setV] = useState(0);
  useEffect(() => { const t = setTimeout(() => setV(valor), 80); return () => clearTimeout(t); }, [valor]);
  return valor ? html`<${NumeroRolante} valor=${String(v).padStart(String(valor).length, '0')} prefixo="R$ " />` : html`<span>Grátis</span>`;
}
function Planos() {
  const [aba, setAba] = useState('lojas');
  const lojas = [
    { nome: 'Fundador', desc: 'Para as primeiras lojas do piloto.', preco: 149, unid: 'por mês, nos 6 primeiros meses', itens: ['0% de comissão por pedido', 'Implantação grátis', 'Painel de pedidos e catálogo com fotos', 'Equipe com dono, gerente e atendente', 'Repasses aos entregadores organizados'], cta: 'Quero ser fundador', destaque: true },
    { nome: 'Parceiro', desc: 'Depois do piloto, para qualquer loja do bairro.', preco: 249, unid: 'por mês (valor de referência)', itens: ['Tudo do plano Fundador', 'Entregadores do bairro sob demanda', 'Indicadores de vendas e entregas', 'Suporte da operação VIZIN'], cta: 'Falar com a VIZIN' },
    { nome: 'Loja adicional', desc: 'Para quem tem mais de uma loja na mesma empresa.', preco: 49, unid: 'por mês, por loja', itens: ['Mesma conta e mesma equipe', 'Catálogo e horários próprios', 'Ex.: distribuidora + ótica'], cta: 'Adicionar loja' },
  ];
  const entreg = [
    { nome: 'Entregador', desc: 'Para quem quer fazer renda extra no bairro.', preco: 0, unid: 'sem mensalidade e sem taxa', itens: ['100% da taxa de entrega é sua', `Mínimo de ${brl(R.remuneracao.minimo)} por corrida`, 'Fique online quando quiser', 'Ofertas perto de você'], cta: 'Quero entregar', destaque: true, modo: 'entregador' },
  ];
  const lista = aba === 'lojas' ? lojas : entreg;
  return html`<section class="vz-sec vz-planos" id="planos">
    <div class="vz-planos-cab">
      <div data-rv><span class="vz-rotulo">Planos</span><h2>Planos simples,<br/><span class="suave">sem surpresa</span></h2>
        <p>A loja paga uma assinatura fixa. Sem comissão escondida no piloto, e a taxa de entrega vai inteira para quem entrega.</p></div>
      <div class="vz-seletor" role="tablist" style=${`--x:${aba === 'lojas' ? 0 : 1}`}>
        <i class="vz-seletor-fundo" />
        <button role="tab" aria-selected=${aba === 'lojas'} class=${aba === 'lojas' ? 'on' : ''} onClick=${() => setAba('lojas')}>Lojas</button>
        <button role="tab" aria-selected=${aba === 'entreg'} class=${aba === 'entreg' ? 'on' : ''} onClick=${() => setAba('entreg')}>Entregadores</button>
      </div>
    </div>
    <div class=${'vz-planos-grade n' + lista.length} key=${aba}>
      ${lista.map((p, i) => html`<article class=${'vz-plano vz-luz' + (p.destaque ? ' destaque vz-escuro' : '')} style=${`--i:${i}`}>
        ${p.destaque && html`<div class="vz-plano-foto"><img src="img/entregador-bag.jpg" alt="" loading="lazy" decoding="async" /></div>`}
        <div class="vz-plano-topo"><h3>${p.nome}</h3>${p.destaque && aba === 'lojas' && html`<span class="vz-selo lime">Vagas do piloto</span>`}</div>
        <p class="vz-plano-desc">${p.desc}</p>
        <div class="vz-preco"><strong><${Preco} valor=${p.preco} /></strong><small>${p.unid}</small></div>
        <ul>${p.itens.map((t) => html`<li><span class="vz-check"><${Check} /></span>${t}</li>`)}</ul>
        ${p.destaque
          ? html`<a class="vz-btn lime largo" href="#/entrar" onClick=${entrar(p.modo || 'parceiro')}>${p.cta}</a>`
          : html`<a class="vz-btn largo" href="#/entrar" onClick=${entrar('parceiro')}>${p.cta}</a>`}
      </article>`)}
    </div>
    <p class="vz-nota centro">Valores do piloto em Taguatinga Norte, sujeitos à proposta comercial assinada. A comissão por pedido, se houver depois do piloto, é definida em contrato.</p>
  </section>`;
}

/* ---------- dúvidas ---------- */
const PERGUNTAS = [
  ['Onde a VIZIN funciona?', 'Começamos por Taguatinga Norte. Taguatinga Sul é a próxima área. Fora da área atendida o app mostra as lojas, mas ainda não aceita pedidos.'],
  ['Quanto custa para a minha loja?', 'No piloto, a loja fundadora paga R$ 149 por mês nos 6 primeiros meses, sem comissão por pedido e sem taxa de implantação. Depois, o valor de referência é R$ 249 por mês.'],
  ['Como o cliente paga?', 'Por Pix direto para a chave da loja ou em dinheiro na entrega, se a loja aceitar. A VIZIN não fica com o dinheiro do pedido: só registra cada pagamento.'],
  ['Quanto o entregador recebe e quando?', `A taxa de entrega inteira, com mínimo de ${brl(R.remuneracao.minimo)}. A loja paga por Pix depois da entrega e o entregador confirma no app que recebeu.`],
  ['Quem pode entregar?', 'Maiores de 18 anos, a pé ou com bicicleta, bicicleta elétrica, moto ou carro, aprovados pela equipe VIZIN depois do envio dos documentos. Cada veículo tem limite de distância e de peso.'],
  ['E se ninguém aceitar a corrida?', 'A oferta vai para um grupo pequeno de entregadores próximos. Se ninguém aceitar, o raio aumenta em novas rodadas e, por fim, a operação VIZIN assume e atribui o pedido.'],
  ['A loja pode usar o próprio entregador?', 'Pode. A loja escolhe usar entregador próprio sempre, só quando precisar ou nunca. Itens como gás vão sempre pela equipe da loja.'],
];
function Duvidas() {
  const [aberta, setAberta] = useState(0);
  return html`<section class="vz-sec vz-duvidas" id="duvidas">
    <div class="vz-duvidas-esq">
      <span class="vz-rotulo">Dúvidas</span>
      <h2 data-rv>Perguntas,<br/><span class="suave">respondidas</span></h2>
      <p>O resumo do que lojas e entregadores perguntam antes de entrar na VIZIN.</p>
      <a class="vz-contato vz-luz" href="#/entrar?parceiro" onClick=${entrar('parceiro')}>
        <div><strong>Ainda com dúvida?</strong><small>Deixe o seu contato no cadastro de parceiro e a equipe VIZIN responde em até um dia útil.</small></div>
        <span class="vz-contato-seta"><${Seta} /></span>
      </a>
    </div>
    <div class="vz-faq">${PERGUNTAS.map(([p, r], i) => html`<div class=${'vz-faq-item' + (aberta === i ? ' on' : '')}>
      <button onClick=${() => setAberta(aberta === i ? -1 : i)} aria-expanded=${aberta === i}><span class="vz-indice">0${i + 1}</span><span>${p}</span><i>+</i></button>
      <div class="vz-faq-r"><div><p>${r}</p></div></div>
    </div>`)}</div>
  </section>`;
}

function Final() {
  return html`<section class="vz-final">
    <div class="vz-final-quadro vz-escuro">
      <img src="img/entregador-bag.jpg" alt="" loading="lazy" decoding="async" />
      <div class="vz-final-texto" data-rv>
        <h2>Coloque o seu bairro<br/><span class="suave">em movimento</span></h2>
        <p>Cadastre a sua loja ou comece a entregar perto de casa. O piloto em Taguatinga Norte já está aberto.</p>
        <div class="vz-hero-cta centro">
          <a class="vz-btn vz-btn-seta" href="#/entrar?parceiro" onClick=${entrar('parceiro')}><${Chevrons} /><span>Quero ser parceiro</span></a>
          <a class="vz-btn vidro" href="#/entrar?entregador" onClick=${entrar('entregador')}>Quero entregar</a>
        </div>
      </div>
    </div>
  </section>`;
}

function Rodape({ links }) {
  const [email, setEmail] = useState('');
  const enviar = (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) return aviso('Digite um e-mail válido', 'erro');
    const l = JSON.parse(localStorage.getItem('vizin-interesse') || '[]');
    localStorage.setItem('vizin-interesse', JSON.stringify([...new Set([...l, email])]));
    setEmail(''); aviso('Anotado! Avisamos quando a VIZIN chegar perto de você.');
  };
  return html`<footer class="vz-rodape">
    <div class="vz-rodape-topo">
      <div class="vz-rodape-news">
        <${Logo} altura=${30} />
        <h3>Quer a VIZIN no seu bairro?</h3>
        <form onSubmit=${enviar}><input type="email" placeholder="seu@email.com" value=${email} onInput=${(e) => setEmail(e.target.value)} aria-label="Seu e-mail" /><button class="vz-btn">Me avise</button></form>
      </div>
      <div class="vz-rodape-cols">
        <div><h4>VIZIN</h4>${links.slice(0, 3).map(([id, t]) => html`<a href=${'#' + id} onClick=${ir(id)}>${t}</a>`)}</div>
        <div><h4>Participe</h4><a href="#/entrar?parceiro" onClick=${entrar('parceiro')}>Cadastrar loja</a><a href="#/entrar?entregador" onClick=${entrar('entregador')}>Ser entregador</a><a href="#/entrar" onClick=${entrar()}>Entrar</a></div>
        <div><h4>Ajuda</h4><a href="#duvidas" onClick=${ir('duvidas')}>Dúvidas</a><a href="#entregadores" onClick=${ir('entregadores')}>Recebimento</a><a href="#" onClick=${(e) => { e.preventDefault(); scrollTo({ top: 0, behavior: 'smooth' }); }}>Voltar ao topo</a></div>
      </div>
    </div>
    <div class="vz-rodape-marca" aria-hidden="true">vizin</div>
    <div class="vz-rodape-base"><span>© 2026 VIZIN. Todos os direitos reservados.</span><span>Seu bairro em movimento.</span></div>
  </footer>`;
}
