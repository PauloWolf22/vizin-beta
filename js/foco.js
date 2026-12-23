// VIZIN · foco líquido: a foto "escorre" atrás do cursor ou do dedo e volta ao foco.
// Código próprio (WebGL2): um campo de velocidade pequeno é calculado na CPU a cada quadro
// (decai e se espalha como um fluido) e o shader borra a foto na direção desse campo,
// separando um pouco o vermelho, o verde e o azul. O mesmo campo pode mover várias camadas
// (no início: rua e piloto, com a palavra "vizin" entre as duas).
//
// focoLiquido({ area, imagens, posicao })
//   area     elemento que recebe o cursor/dedo (e define o tamanho do campo)
//   imagens  <img> que ganham um <canvas class="vz-foco"> logo depois delas
//   posicao  [x, y] do object-position da foto (0..1), padrão [.5, .5]
// Retorna { ligar(), semear(forca), destruir() } ou null se o navegador não tiver WebGL2.

const GW = 72, GH = 40;

const VERT = `#version 300 es
in vec2 p; out vec2 vUv;
void main() { vUv = vec2((p.x + 1.) * .5, (1. - p.y) * .5); gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D foto, campo;
uniform vec2 tela, img, pos;
in vec2 vUv; out vec4 cor;
vec2 cobrir(vec2 uv) {
  float rt = tela.x / tela.y, ri = img.x / img.y;
  vec2 s = rt > ri ? vec2(1., ri / rt) : vec2(rt / ri, 1.);
  return clamp(uv * s + pos * (1. - s), 0., 1.);
}
void main() {
  vec2 v = texture(campo, vUv).xy;
  float a = length(v);
  if (a < .0004) { cor = vec4(texture(foto, cobrir(vUv)).rgb, 1.); return; }
  vec3 acc = vec3(0.);
  for (int i = 0; i < 16; i++) {
    float t = float(i) / 15.;
    vec2 o = v * t;
    acc.r += texture(foto, cobrir(vUv - o * 1.18)).r;
    acc.g += texture(foto, cobrir(vUv - o)).g;
    acc.b += texture(foto, cobrir(vUv - o * .82)).b;
  }
  acc /= 16.;
  float k = smoothstep(.004, .07, a);
  acc *= 1. + k * .16;                                   // a trilha acende um pouco
  acc += vec3(.72, .95, .29) * k * k * .10;              // e puxa para o lime da marca
  cor = vec4(acc, 1.);
}`;

export function focoLiquido({ area, imagens, posicao = [0.5, 0.5], escuta = area }) {
  const vx = new Float32Array(GW * GH), vy = new Float32Array(GW * GH);
  const tx = new Float32Array(GW * GH), ty = new Float32Array(GW * GH);
  const pacote = new Float32Array(GW * GH * 2);
  const camadas = [];
  let semente = 0;   // entrada pedida antes da foto carregar

  for (const im of imagens) {
    const cv = document.createElement('canvas');
    cv.className = 'vz-foco'; cv.setAttribute('aria-hidden', 'true');
    im.after(cv);
    const gl = cv.getContext('webgl2', { premultipliedAlpha: false, antialias: false });
    if (!gl) { camadas.forEach((c) => c.cv.remove()); cv.remove(); return null; }
    const sh = (tipo, src) => { const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { camadas.forEach((c) => c.cv.remove()); cv.remove(); return null; }
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    const tex = (unidade) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unidade); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const tFoto = tex(0), tCampo = tex(1);
    gl.uniform1i(gl.getUniformLocation(pr, 'foto'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'campo'), 1);
    gl.uniform2f(gl.getUniformLocation(pr, 'pos'), posicao[0], posicao[1]);
    const c = { cv, gl, tFoto, tCampo, uTela: gl.getUniformLocation(pr, 'tela'), uImg: gl.getUniformLocation(pr, 'img'), pronta: false };
    const carregar = () => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tFoto);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.uniform2f(c.uImg, im.naturalWidth, im.naturalHeight); c.pronta = true;
      if (semente && camadas.every((k) => k.pronta)) { const f = semente; semente = 0; semear(f); } else desenhar();
    };
    if (im.complete && im.naturalWidth) carregar(); else im.addEventListener('load', carregar, { once: true });
    camadas.push(c);
  }

  // ---- campo de velocidade
  let energia = 0, decaimento = 0.94, raf = 0, ligado = false;
  const medir = () => {
    const r = area.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 1.5);
    for (const c of camadas) {
      const b = c.cv.getBoundingClientRect();
      c.cv.width = Math.max(1, Math.round(b.width * dpr)); c.cv.height = Math.max(1, Math.round(b.height * dpr));
      c.gl.viewport(0, 0, c.cv.width, c.cv.height); c.gl.uniform2f(c.uTela, c.cv.width, c.cv.height);
    }
    return r;
  };
  let caixa = medir();

  function passo() {
    // decai e espalha (média com os vizinhos) para parecer um fluido
    let e = 0;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const i = y * GW + x;
      const l = x > 0 ? i - 1 : i, r = x < GW - 1 ? i + 1 : i, u = y > 0 ? i - GW : i, d = y < GH - 1 ? i + GW : i;
      tx[i] = (vx[i] * 0.76 + (vx[l] + vx[r] + vx[u] + vx[d]) * 0.06) * decaimento;
      ty[i] = (vy[i] * 0.76 + (vy[l] + vy[r] + vy[u] + vy[d]) * 0.06) * decaimento;
      e = Math.max(e, Math.abs(tx[i]) + Math.abs(ty[i]));
    }
    vx.set(tx); vy.set(ty); energia = e;
    if (decaimento > 0.94) decaimento = Math.max(0.94, decaimento - 0.00035);
  }

  function desenhar() {
    for (let i = 0; i < GW * GH; i++) { pacote[i * 2] = vx[i]; pacote[i * 2 + 1] = vy[i]; }
    for (const c of camadas) {
      if (!c.pronta) continue;
      const gl = c.gl;
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.tCampo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, GW, GH, 0, gl.RG, gl.FLOAT, pacote);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  function quadro() {
    passo(); desenhar();
    raf = energia > 0.0003 ? requestAnimationFrame(quadro) : 0;
    if (!raf) { vx.fill(0); vy.fill(0); desenhar(); }
  }
  const acordar = () => { if (!raf && ligado) raf = requestAnimationFrame(quadro); };

  // empurra o campo ao longo do caminho do cursor (em px da área)
  function empurrar(x0, y0, x1, y1) {
    const W = caixa.width, H = caixa.height; if (!W || !H) return;
    const dx = (x1 - x0) / W, dy = (y1 - y0) / H;
    const vel = Math.hypot(x1 - x0, y1 - y0); if (vel < 0.5) return;
    const raio = H * 0.16, passos = Math.min(8, 1 + Math.floor(vel / 14));
    const k = 1.25 / passos;
    for (let s = 1; s <= passos; s++) {
      const px = x0 + (x1 - x0) * s / passos, py = y0 + (y1 - y0) * s / passos;
      const gx = px / W * GW, gy = py / H * GH, rx = raio / W * GW, ry = raio / H * GH;
      for (let y = Math.max(0, Math.floor(gy - ry * 2)); y < Math.min(GH, Math.ceil(gy + ry * 2)); y++)
        for (let x = Math.max(0, Math.floor(gx - rx * 2)); x < Math.min(GW, Math.ceil(gx + rx * 2)); x++) {
          const q = ((x + 0.5 - gx) / rx) ** 2 + ((y + 0.5 - gy) / ry) ** 2;
          const g = Math.exp(-q * 1.6) * k, i = y * GW + x;
          vx[i] += dx * g; vy[i] += dy * g;
          const m = Math.hypot(vx[i], vy[i]); if (m > 0.13) { vx[i] *= 0.13 / m; vy[i] *= 0.13 / m; }
        }
    }
    acordar();
  }

  // toque: uma onda que abre para os lados a partir do dedo
  function estourar(px, py, forca = 0.05) {
    const W = caixa.width, H = caixa.height; if (!W || !H) return;
    const gx = px / W * GW, gy = py / H * GH, rx = H * 0.22 / W * GW, ry = GH * 0.22;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const ux = (x + 0.5 - gx) / rx, uy = (y + 0.5 - gy) / ry, q = ux * ux + uy * uy;
      if (q > 9) continue;
      const g = Math.exp(-q * 0.9) * forca, m = Math.sqrt(q) || 1, i = y * GW + x;
      vx[i] += (ux / m) * g * (H / W); vy[i] += (uy / m) * g;
    }
    acordar();
  }

  // entrada "começa borrado, termina em foco": faixas horizontais em velocidade
  function semear(forca = 0.09) {
    for (let y = 0; y < GH; y++) {
      const faixa = (Math.random() * 0.6 + 0.4) * forca * (Math.random() < 0.5 ? -1 : 1);
      for (let x = 0; x < GW; x++) { const i = y * GW + x; vx[i] = faixa * (0.75 + Math.random() * 0.25); vy[i] = 0; }
    }
    decaimento = 0.975; acordar();
  }

  let ult = null;
  let sujo = false;   // rolou a página: a caixa é medida de novo só quando o cursor mexer (evita layout forçado a cada rolagem)
  const rel = (e) => { if (sujo) { caixa = area.getBoundingClientRect(); sujo = false; } return [e.clientX - caixa.left, e.clientY - caixa.top]; };
  const mover = (e) => {
    if (!ligado) return;
    const [x, y] = rel(e);
    if (ult) empurrar(ult[0], ult[1], x, y);
    ult = [x, y];
  };
  const tocar = (e) => { if (!ligado) return; caixa = area.getBoundingClientRect(); const [x, y] = rel(e); ult = [x, y]; if (e.pointerType !== 'mouse') estourar(x, y); };
  const sair = () => { ult = null; };
  const ro = new ResizeObserver(() => { caixa = medir(); desenhar(); });
  const atualizarCaixa = () => { caixa = area.getBoundingClientRect(); };
  const rolou = () => { sujo = true; };
  escuta.addEventListener('pointermove', mover, { passive: true });
  escuta.addEventListener('pointerdown', tocar, { passive: true });
  escuta.addEventListener('pointerleave', sair);
  escuta.addEventListener('pointerenter', atualizarCaixa);
  addEventListener('scroll', rolou, { passive: true });
  ro.observe(area);

  return {
    ligar() { ligado = true; camadas.forEach((c) => c.cv.classList.add('ligado')); caixa = medir(); desenhar(); },
    semear(f = 0.09) { ligado = true; camadas.forEach((c) => c.cv.classList.add("ligado")); if (camadas.every((c) => c.pronta)) semear(f); else semente = f; },
    destruir() {
      cancelAnimationFrame(raf); ro.disconnect();
      escuta.removeEventListener('pointermove', mover); escuta.removeEventListener('pointerdown', tocar);
      escuta.removeEventListener('pointerleave', sair); escuta.removeEventListener('pointerenter', atualizarCaixa);
      removeEventListener('scroll', rolou);
      camadas.forEach((c) => { c.gl.getExtension('WEBGL_lose_context')?.loseContext(); c.cv.remove(); });
    },
  };
}
