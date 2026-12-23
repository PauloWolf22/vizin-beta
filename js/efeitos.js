// Efeitos visuais da página de boas-vindas: fundo em grade cinética, luz que segue o cursor nos cartões
// e número que rola dígito a dígito. Tudo leve (canvas 2D e CSS) e desligado com "reduzir movimento".
import { html, useEffect, useRef } from './ui.js?v=202612222349';
import { useTema } from './tema.js?v=202612222349';

export const reduzMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Grade de pontos que se curva na direção do cursor e faz uma onda a cada clique (cores da marca)
export function FundoGrade() {
  const ref = useRef();
  const tema = useTema();
  useEffect(() => {
    const cv = ref.current, cx = cv.getContext('2d');
    const claro = tema === 'claro';
    const base = claro ? '16, 29, 50' : '244, 247, 242';
    const lima = claro ? '74, 125, 10' : '184, 243, 74';
    const PASSO = 36, RAIO = 170, FORCA = 16;
    let W = 0, H = 0, dpr = 1, mx = -9999, my = -9999, alvoX = -9999, alvoY = -9999, ondas = [], raf = 0, parado = false;
    // Só anima enquanto há movimento (cursor chegando ou onda do clique); depois desenha o último quadro e descansa.
    const acordar = () => { if (!raf && !parado) raf = requestAnimationFrame(desenhar); };
    const medir = () => {
      dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
      cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (parado) desenhar(performance.now()); else acordar();
    };
    const desenhar = (t) => {
      raf = 0;
      mx += (alvoX - mx) * 0.12; my += (alvoY - my) * 0.12;
      if (Math.abs(alvoX - mx) < 0.3 && Math.abs(alvoY - my) < 0.3) { mx = alvoX; my = alvoY; }
      ondas = ondas.filter((o) => t - o.t < 1600);
      cx.clearRect(0, 0, W, H);
      const ox = (W % PASSO) / 2, oy = (H % PASSO) / 2;
      for (let y = oy; y < H + PASSO; y += PASSO) for (let x = ox; x < W + PASSO; x += PASSO) {
        let dx = 0, dy = 0, brilho = 0;
        const ax = mx - x, ay = my - y, d = Math.hypot(ax, ay);
        if (d < RAIO * 1.6) { const f = Math.exp(-(d * d) / (2 * RAIO * RAIO * 0.35)); dx += (ax / (d || 1)) * f * FORCA; dy += (ay / (d || 1)) * f * FORCA; brilho = f; }
        for (const o of ondas) {
          const r = (t - o.t) * 0.55, dd = Math.hypot(x - o.x, y - o.y), k = Math.exp(-((dd - r) ** 2) / 900) * (1 - (t - o.t) / 1600);
          if (k > 0.01) { dx += ((x - o.x) / (dd || 1)) * k * 12; dy += ((y - o.y) / (dd || 1)) * k * 12; brilho = Math.max(brilho, k); }
        }
        const a = (claro ? 0.13 : 0.13) + brilho * 0.6;
        cx.fillStyle = brilho > 0.08 ? `rgba(${lima}, ${a})` : `rgba(${base}, ${a})`;
        const s = 1.1 + brilho * 1.4;
        cx.fillRect(x + dx - s / 2, y + dy - s / 2, s, s);
      }
      const mexendo = ondas.length > 0 || mx !== alvoX || my !== alvoY;
      if (mexendo && !parado) raf = requestAnimationFrame(desenhar);
    };
    const mover = (e) => { if (e.pointerType === 'touch') return; alvoX = e.clientX; alvoY = e.clientY; if (mx < -999) { mx = alvoX; my = alvoY; } acordar(); };
    const sair = () => { alvoX = alvoY = -9999; mx = my = -9999; acordar(); };
    const clicar = (e) => { if (!reduzMovimento()) ondas.push({ x: e.clientX, y: e.clientY, t: performance.now() }); acordar(); };
    const visib = () => { parado = document.hidden; if (parado) { cancelAnimationFrame(raf); raf = 0; } else acordar(); };
    medir();
    addEventListener('resize', medir); addEventListener('pointermove', mover, { passive: true });
    addEventListener('pointerdown', clicar, { passive: true }); document.addEventListener('pointerleave', sair);
    document.addEventListener('visibilitychange', visib);
    if (reduzMovimento()) { parado = true; desenhar(0); } else acordar();
    return () => { cancelAnimationFrame(raf); parado = true; removeEventListener('resize', medir); removeEventListener('pointermove', mover);
      removeEventListener('pointerdown', clicar); document.removeEventListener('pointerleave', sair); document.removeEventListener('visibilitychange', visib); };
  }, [tema]);
  return html`<canvas class="vz-grade" ref=${ref} aria-hidden="true" />`;
}

// Luz que acompanha o cursor: cada elemento .vz-luz recebe --lx/--ly relativos a ele
export function useLuz(raiz) {
  useEffect(() => {
    let pend = null, raf = 0;
    const aplicar = () => {
      raf = 0; const e = pend;
      // primeiro mede todos, depois escreve (ler e escrever intercalado forçava um layout por cartão)
      const els = [...(raiz.current?.querySelectorAll('.vz-luz') || [])], rs = els.map((el) => el.getBoundingClientRect());
      els.forEach((el, i) => {
        const r = rs[i];
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        el.style.setProperty('--lx', (e.clientX - r.left).toFixed(0) + 'px');
        el.style.setProperty('--ly', (e.clientY - r.top).toFixed(0) + 'px');
      });
    };
    const mover = (e) => { pend = e; if (!raf) raf = requestAnimationFrame(aplicar); };
    addEventListener('pointermove', mover, { passive: true });
    return () => { removeEventListener('pointermove', mover); cancelAnimationFrame(raf); };
  }, []);
}

// Número que rola dígito a dígito quando muda (ex.: preço ao trocar de aba)
export function NumeroRolante({ valor, prefixo = '', sufixo = '' }) {
  const txt = String(valor);
  return html`<span class="vz-rola" aria-label=${prefixo + txt + sufixo}>
    ${prefixo && html`<span class="vz-rola-fixo">${prefixo}</span>`}
    ${txt.split('').map((c, i) => /\d/.test(c)
      ? html`<span class="vz-rola-col" key=${txt.length - i} aria-hidden="true"><span style=${`transform: translateY(${-Number(c) * 10}%)`}>${'0123456789'.split('').map((d) => html`<i>${d}</i>`)}</span></span>`
      : html`<span class="vz-rola-fixo" aria-hidden="true">${c}</span>`)}
    ${sufixo && html`<span class="vz-rola-fixo">${sufixo}</span>`}
  </span>`;
}

// Botões com brilho (glow): em repouso os dois brilhos dão a volta na borda devagar (CSS, animação "orbitar").
// Quando o cursor toca o botão, eles deslizam suavemente de onde estão até o topo (menos de uma volta e meia);
// ao sair, voltam a orbitar a partir do topo. Um único ouvinte no documento serve para todos os botões.
const ORBITA_S = 7, TOPO = 318;   // 318° = o centro do primeiro brilho fica no topo do botão
let brilhoAtivo = false;
const BOTOES = '.vz-btn, .vz-sistema .pri, .vz-sistema .sec';   // botões do site e do sistema
export function ativarBrilhoBotoes() {
  if (brilhoAtivo || reduzMovimento()) return; brilhoAtivo = true;
  const giro = new WeakMap();
  const angulo = (b) => parseFloat(getComputedStyle(b).getPropertyValue('--g1')) || 0;
  const entrar = (b) => {
    cancelAnimationFrame(giro.get(b));
    const a0 = angulo(b) % 360, d = (TOPO - a0 + 360) % 360, alvo = a0 + (d < 90 ? d + 360 : d), t0 = performance.now(), dur = 1100;
    b.classList.remove('no-topo'); b.classList.add('girando');
    const q = (t) => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      b.style.setProperty('--g1', (a0 + (alvo - a0) * e).toFixed(2) + 'deg');
      if (p < 1) giro.set(b, requestAnimationFrame(q)); else { b.classList.remove('girando'); b.classList.add('no-topo'); }
    };
    giro.set(b, requestAnimationFrame(q));
  };
  const sair = (b) => {
    cancelAnimationFrame(giro.get(b));
    const a = angulo(b) % 360;
    b.classList.remove('girando', 'no-topo');
    if (getComputedStyle(b).animationName === 'none') { b.style.setProperty('--g1', a.toFixed(2) + 'deg'); return; }   // aro parado (sistema): fica onde está
    b.style.removeProperty('--g1');
    b.style.animationDelay = `${-(a / 360) * ORBITA_S}s`;   // continua a órbita de onde parou
  };
  document.addEventListener('pointerover', (e) => {
    const b = e.target.closest?.(BOTOES); if (!b || b.contains(e.relatedTarget)) return; entrar(b);
  });
  document.addEventListener('pointerout', (e) => {
    const b = e.target.closest?.(BOTOES); if (!b || b.contains(e.relatedTarget)) return; sair(b);
  });
}
