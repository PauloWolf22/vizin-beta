// Tema claro/escuro, o mesmo em todas as telas (boas-vindas, login e sistema).
// Ordem: ?tema=claro|escuro na URL > escolha salva > escuro (padrão da marca).
import { html, useState, useEffect } from './ui.js?v=202612232130';

const CHAVE = 'vizin-tema';
const daUrl = new URLSearchParams(location.search).get('tema');
const ouvintes = new Set();

export const temaAtual = () => document.documentElement.dataset.tema || 'escuro';

export function aplicarTema(t, salvar = true) {
  const tema = t === 'claro' ? 'claro' : 'escuro';
  document.documentElement.dataset.tema = tema;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tema === 'claro' ? '#F4F7F2' : '#101D32');
  if (salvar) localStorage.setItem(CHAVE, tema);
  ouvintes.forEach((f) => f(tema));
}
aplicarTema(daUrl || localStorage.getItem(CHAVE) || 'escuro', !daUrl);

export function useTema() {
  const [t, setT] = useState(temaAtual);
  useEffect(() => { ouvintes.add(setT); return () => ouvintes.delete(setT); }, []);
  return t;
}

// interruptor com sol e lua
export function BotaoTema({ classe = '' }) {
  const t = useTema();
  const claro = t === 'claro';
  return html`<button type="button" class=${'vz-tema ' + classe + (claro ? ' claro' : '')} onClick=${() => aplicarTema(claro ? 'escuro' : 'claro')}
    aria-label=${claro ? 'Mudar para o tema escuro' : 'Mudar para o tema claro'} title=${claro ? 'Tema escuro' : 'Tema claro'}>
    <span class="vz-tema-bola">
      <svg class="sol" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
      <svg class="lua" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>
    </span>
  </button>`;
}
