// Peças de interface compartilhadas. Preact + htm sem build.
import { html, render, useState, useEffect, useRef, useMemo, useCallback } from 'https://cdn.jsdelivr.net/npm/htm@3.1.1/preact/standalone.module.js';

export { html, render, useState, useEffect, useRef, useMemo, useCallback };

export const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const km = (v) => (v == null ? '—' : `${Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`);
export const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');
export const pct = (v) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;

export const EMOJI_CATEGORIA = {
  distribuidora: '💧', otica: '👓', padaria: '🥖', mercado: '🛒', farmacia: '💊', restaurante: '🍽️', pet: '🐾', conveniencia: '🏪', outros: '🛍️',
};
export const CATEGORIAS = Object.keys(EMOJI_CATEGORIA);

// ---------- Avisos ---------------------------------------------------------
let mostrarAviso = () => {};
export const aviso = (msg, tipo = 'ok') => mostrarAviso({ msg, tipo, id: Math.random() });
export function Avisos() {
  const [lista, setLista] = useState([]);
  useEffect(() => {
    mostrarAviso = (a) => { setLista((l) => [...l, a]); setTimeout(() => setLista((l) => l.filter((x) => x.id !== a.id)), 3800); };
  }, []);
  return html`<div class="avisos">${lista.map((a) => html`<div class=${'aviso ' + a.tipo} key=${a.id}>${a.msg}</div>`)}</div>`;
}

// Executa uma ação da API mostrando erro amigável
export async function tentar(fn, sucesso) {
  try { const r = await fn(); if (sucesso) aviso(sucesso); return r; }
  catch (e) { aviso(e.message || String(e), 'erro'); return undefined; }
}

// ---------- Componentes ------------------------------------------------------
export function Modal({ titulo, aoFechar, children, largo }) {
  useEffect(() => {
    const esc = (e) => e.key === 'Escape' && aoFechar();
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc);
  }, []);
  return html`<div class="modal-fundo" onClick=${(e) => e.target === e.currentTarget && aoFechar()}>
    <div class=${'modal' + (largo ? ' largo' : '')} role="dialog" aria-label=${titulo}>
      <header><h3>${titulo}</h3><button class="icone" onClick=${aoFechar} aria-label="Fechar">✕</button></header>
      <div class="modal-corpo">${children}</div>
    </div></div>`;
}

export function Foto({ src, emoji = '🛍️', classe = '' }) {
  return src ? html`<img class=${'foto ' + classe} src=${src} alt="" loading="lazy" />`
             : html`<div class=${'foto vazia ' + classe}><span>${emoji}</span></div>`;
}

export function Estrelas({ valor, aoEscolher }) {
  return html`<span class="estrelas">${[1, 2, 3, 4, 5].map((n) => html`<button type="button" class=${n <= valor ? 'on' : ''}
    onClick=${() => aoEscolher && aoEscolher(n)} aria-label=${n + ' estrelas'}>★</button>`)}</span>`;
}

export function Vazio({ icone = '🫥', titulo, children }) {
  return html`<div class="vazio"><div class="vazio-icone">${icone}</div><strong>${titulo}</strong><p>${children}</p></div>`;
}

// ---------- Imagens: reduz e converte para WebP no próprio aparelho ------------
export async function comprimirImagem(arquivo, lado = 1200, qualidade = 0.82) {
  const bmp = await createImageBitmap(arquivo);
  const esc = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * esc), h = Math.round(bmp.height * esc);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  cv.getContext('2d').drawImage(bmp, 0, 0, w, h);
  return new Promise((ok) => cv.toBlob(ok, 'image/webp', qualidade));
}

// ---------- Mapa (Leaflet + OpenStreetMap) ---------------------------------------
// O Leaflet (~400 KB) só é baixado quando a primeira tela com mapa abre: a página inicial e o login não esperam por ele.
let L = null, carregandoL = null;
const LEAFLET = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/';
const carregarLeaflet = () => carregandoL ||= (() => {
  let css = document.querySelector('link[data-leaflet]'), estilo = Promise.resolve();
  if (!css) {
    css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.css'; css.dataset.leaflet = '';
    estilo = new Promise((ok) => { css.onload = css.onerror = ok; setTimeout(ok, 4000); });   // mapa montado sem o CSS sai torto
    document.head.insertBefore(css, document.querySelector('link[href^="css/"]'));   // antes do CSS do app, que sobrescreve o do Leaflet
  }
  return Promise.all([import(LEAFLET + 'leaflet-src.esm.js'), estilo]).then(([m]) => (L = m)).catch((e) => { carregandoL = null; throw e; });
})();
const pino = (cor, texto) => L.divIcon({
  className: 'pino-wrap', iconSize: [30, 30], iconAnchor: [15, 28],
  html: `<div class="pino" style="--c:${cor}"><span>${texto || ''}</span></div>`,
});

export function Mapa({ centro, zoom = 14, marcadores = [], circulos = [], linhas = [], poligonos = [], aoClicar, altura = 260 }) {
  const ref = useRef(null);
  const mapa = useRef(null);
  const camada = useRef(null);
  const clique = useRef(aoClicar);
  clique.current = aoClicar;
  const [pronto, setPronto] = useState(!!L);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (!L) { let vivo = true; carregarLeaflet().then(() => vivo && setPronto(true)).catch(() => vivo && setFalhou(true)); return () => { vivo = false; }; }
    const m = L.map(ref.current, { zoomControl: true, attributionControl: true }).setView([centro.lat, centro.lng], zoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(m);
    camada.current = L.layerGroup().addTo(m);
    m.on('click', (e) => clique.current && clique.current({ lat: +e.latlng.lat.toFixed(6), lng: +e.latlng.lng.toFixed(6) }));
    mapa.current = m;
    const t = setTimeout(() => m.invalidateSize(), 50);
    // Se a pessoa troca de tela no meio do zoom, o Leaflet termina a animação 250 ms depois e quebra (_leaflet_pos):
    // espera o zoom acabar para desmontar.
    return () => { clearTimeout(t); mapa.current = camada.current = null; m.stop(); if (m._animatingZoom) setTimeout(() => m.remove(), 320); else m.remove(); };
  }, [pronto]);

  // formas (áreas, raios e rotas) só são refeitas quando mudam; os pinos são reaproveitados e apenas andam:
  // recriar tudo a cada posição de GPS fazia o mapa piscar e fechava o rótulo aberto.
  const formas = useRef(null), pinos = useRef(new Map());
  const chaveFormas = JSON.stringify([circulos, linhas, poligonos]);
  useEffect(() => {
    const g = camada.current; if (!g) return;
    if (formas.current) g.removeLayer(formas.current);
    const f = formas.current = L.layerGroup().addTo(g);
    poligonos.forEach((p) => L.polygon(p.pontos, { color: p.cor || '#B8F34A', weight: 1.5, fillOpacity: 0.04 }).addTo(f));
    circulos.forEach((c) => L.circle([c.lat, c.lng], { radius: c.raioKm * 1000, color: c.cor, weight: 1, fillOpacity: 0.08, dashArray: '4 4' }).addTo(f));
    linhas.forEach((l) => L.polyline(l.pontos.map((p) => [p.lat, p.lng]), { color: l.cor, weight: l.solida ? 4 : 3, dashArray: l.solida ? null : '6 6' }).addTo(f));
  }, [pronto, chaveFormas]);
  useEffect(() => {
    const g = camada.current; if (!g) return;
    const vistos = new Set();
    marcadores.forEach((mk, i) => {
      const k = `${mk.icone || ''}|${mk.cor || ''}|${i}`; vistos.add(k);
      let x = pinos.current.get(k);
      if (!x || !g.hasLayer(x)) { x = L.marker([mk.lat, mk.lng], { icon: pino(mk.cor || '#B8F34A', mk.icone) }).addTo(g); pinos.current.set(k, x); }
      else { const a = x.getLatLng(); if (a.lat !== mk.lat || a.lng !== mk.lng) x.setLatLng([mk.lat, mk.lng]); }
      if (mk.rotulo) { if (x.getTooltip()) x.setTooltipContent(mk.rotulo); else x.bindTooltip(mk.rotulo); } else if (x.getTooltip()) x.unbindTooltip();
    });
    for (const [k, x] of pinos.current) if (!vistos.has(k)) { g.removeLayer(x); pinos.current.delete(k); }
  }, [pronto, JSON.stringify(marcadores)]);
  useEffect(() => () => { pinos.current.clear(); formas.current = null; }, [pronto]);

  return html`<div class="mapa" ref=${ref} style=${`height:${altura}px`}>${!pronto && html`<div class="mapa-carregando">${falhou ? "Não deu para carregar o mapa agora. Confira a internet." : "Carregando mapa…"}</div>`}</div>`;
}

// Hook: recarrega dados quando qualquer coisa muda (outra aba, tempo real)
export function useDados(api, carregar, deps = []) {
  const [dados, setDados] = useState(undefined);   // undefined = carregando; null = não existe
  const [versao, setVersao] = useState(0);
  useEffect(() => api.ouvir(() => setVersao((v) => v + 1)), []);
  useEffect(() => {
    let vivo = true;
    Promise.resolve(carregar()).then((d) => vivo && setDados(d)).catch((e) => aviso(e.message, 'erro'));
    return () => { vivo = false; };
  }, [versao, ...deps]);
  return [dados, () => setVersao((v) => v + 1)];
}

export const minutos = (iso) => (iso ? Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)) : 0);

// Re-renderiza a cada segundo (contagens regressivas)
export function useRelogio(ms = 1000) {
  const [, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((v) => v + 1), ms); return () => clearInterval(t); }, []);
}

export function LinhaTempo({ eventos }) {
  const NOMES = { aguardando_loja: 'Pedido enviado', em_preparo: 'Loja aceitou', pronto: 'Pronto', em_entrega: 'Saiu para entrega', entregue: 'Entregue',
    oferta_enviada: 'Oferta enviada', oferta_recusada: 'Entregador recusou', entregador_atribuido: 'Entregador aceitou', entregador_desistiu: 'Entregador desistiu',
    intervencao: 'Sem entregador: operador acionado', atribuicao_manual: 'Atribuído pelo operador', pagamento_confirmado: 'Pagamento confirmado',
    falha_entrega: 'Entrega não realizada', cancelado: 'Cancelado', recusado: 'Recusado', ocorrencia: 'Ocorrência aberta' };
  const det = (e) => {
    const d = e.dados || {};
    if (e.tipo === 'oferta_enviada') return Array.isArray(d.entregadores) ? (d.entregadores.length ? `rodada ${d.rodada + 1}: ${d.entregadores.join(', ')}` : `rodada ${d.rodada + 1}: ninguém elegível`) : `rodada ${d.rodada + 1}`;
    return d.entregador || d.motivo || d.recebedor || (d.previsao_min ? `previsão ${d.previsao_min} min` : '') || '';
  };
  return html`<ul class="linha-tempo">${eventos.map((e) => html`<li><time>${hora(e.criado_em)}</time><span>${NOMES[e.tipo] || e.tipo}${det(e) ? ' · ' + det(e) : ''}</span></li>`)}</ul>`;
}

// ---------- QR code do Pix (biblioteca pequena, baixada só quando um QR aparece) ----------
let carregandoQr = null;
const carregarQr = () => carregandoQr ||= new Promise((ok, erro) => {
  if (window.qrcode) return ok(window.qrcode);
  const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  s.onload = () => ok(window.qrcode); s.onerror = () => { carregandoQr = null; erro(new Error('QR indisponível')); };
  document.head.appendChild(s);
});
export function QrPix({ texto, teste = false }) {
  const ref = useRef(null);
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    let vivo = true;
    carregarQr().then((qrcode) => { if (!vivo || !ref.current) return; const q = qrcode(0, 'M'); q.addData(texto); q.make(); ref.current.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); })
      .catch(() => { if (vivo && ref.current) ref.current.textContent = 'Use o Pix copia e cola abaixo.'; });
    return () => { vivo = false; };
  }, [texto]);
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2000); } catch { aviso('Selecione o código e copie', 'erro'); } };
  return html`<div class=${'qr-pix' + (teste ? ' teste' : '')}>
    <div class="qr-pix-img" ref=${ref} aria-label="QR code do Pix"></div>
    ${teste && html`<span class="selo amarelo">QR DE TESTE · não pague</span>`}
    <label class="qr-pix-codigo">Pix copia e cola<textarea readonly rows="3" onFocus=${(e) => e.target.select()}>${texto}</textarea></label>
    <button type="button" class="sec pequeno" onClick=${copiar}>${copiado ? 'Copiado ✓' : 'Copiar código'}</button>
  </div>`;
}
