// Peças usadas por cliente e entregador: chat do pedido e mapa de rastreamento.
import { html, useState, useEffect, useRef, km, hora, tentar, Modal, Mapa, useDados, useRelogio } from '../ui.js?v=202612232030';
import { ICONE_MODALIDADE, NOME_MODALIDADE, VELOCIDADE_KMH, GPS_ATUAL_SEG, distanciaKm, kmRestante } from '../regras.js?v=202612232030';

// ---------- chat cliente ↔ entregador ------------------------------------------------
export function Chat({ api, pedido, fechar }) {
  const [c] = useDados(api, () => api.mensagens(pedido.id), [pedido.id]);
  const [texto, setTexto] = useState('');
  const lista = useRef(null);
  useEffect(() => { if (c) { api.marcarLidas(pedido.id); lista.current?.scrollTo(0, 1e6); } }, [c?.lista.length]);
  const enviar = async (e) => {
    e.preventDefault(); const t = texto.trim(); if (!t) return;
    setTexto(''); await tentar(() => api.enviarMensagem(pedido.id, t));
  };
  return html`<${Modal} titulo=${c ? `Conversa com ${c.outro || (c.papel === 'cliente' ? 'o entregador' : 'o cliente')}` : 'Conversa'} aoFechar=${fechar}>
    <p class="dica">Pedido #${pedido.codigo}. Os telefones não aparecem aqui: números digitados são ocultados.</p>
    <div class="chat-lista" ref=${lista}>
      ${!c ? html`<p class="dica">Carregando…</p>` : !c.lista.length ? html`<p class="dica chat-vazio">Nenhuma mensagem ainda.</p>`
        : c.lista.map((m) => html`<div class=${'chat-msg' + (m.minha ? ' minha' : '')}><b>${m.minha ? 'Você' : m.autor_nome}<small> · ${m.papel === 'cliente' ? 'cliente' : 'entregador'}</small></b>
          <p>${m.texto}</p><time>${new Date(m.em).toLocaleDateString('pt-BR')} ${hora(m.em)}${m.minha && m.lida_por.length > 1 ? ' · lida' : ''}</time></div>`)}
    </div>
    ${c && (c.aberto ? html`<form class="chat-envio" onSubmit=${enviar}>
        <input value=${texto} maxlength="500" onInput=${(e) => setTexto(e.target.value)} placeholder="Escreva uma mensagem" aria-label="Mensagem" />
        <button class="pri" type="submit" disabled=${!texto.trim()}>Enviar</button></form>`
      : html`<p class="faixa-info">Conversa encerrada: fica aberta só durante a entrega. O histórico fica guardado por 30 dias.</p>`)}
  <//>`;
}

// botão com contador de não lidas
export function BotaoChat({ pedido, abrir, rotulo = 'Mensagens' }) {
  if (!pedido.tem_chat) return null;
  return html`<button class="sec pequeno com-selo" onClick=${abrir}>💬 ${rotulo}${pedido.nao_lidas ? html`<span class="selo-contador">${pedido.nao_lidas}</span>` : ''}</button>`;
}

// ---------- rastreamento ---------------------------------------------------------------
// Mostra loja, destino, rota planejada, caminho feito, distância e previsão. Posição antiga nunca aparece como atual.
export function Rastreio({ api, pedido }) {
  const [r] = useDados(api, () => api.rastreio(pedido.id), [pedido.id]);
  useRelogio(5000);
  if (!r) return null;
  if (r.estado === 'encerrado') return html`<p class="dica">Rastreamento encerrado: a entrega terminou.</p>`;
  if (r.estado === 'sem_entregador') return html`<p class="dica">O mapa com o entregador aparece quando alguém aceitar a entrega.</p>`;
  const u = r.ultima;
  const idade = u ? (Date.now() - Date.parse(u.em)) / 1000 : null;
  const atual = u && idade <= GPS_ATUAL_SEG && r.compartilhando;
  const alvo = r.estado === 'coletada' ? r.destino : r.loja_local;
  const restante = u ? (r.estado === 'coletada' ? kmRestante(r.rota_planejada, u) : distanciaKm(u, r.loja_local) * 1.3) : null;
  const eta = atual && restante != null ? Math.max(1, Math.round((restante / (VELOCIDADE_KMH[r.modalidade] || 12)) * 60)) : null;
  const marcadores = [
    { ...r.loja_local, icone: '🏪', rotulo: r.loja_nome },
    { ...r.destino, icone: '🏠', cor: '#5fa8d9', rotulo: 'Entrega' },
    ...(u ? [{ lat: u.lat, lng: u.lng, icone: ICONE_MODALIDADE[r.modalidade], cor: atual ? '#B8F34A' : '#8a94a3', rotulo: atual ? `${r.entregador_nome} · agora` : `${r.entregador_nome} · última posição às ${hora(u.em)}` }] : []),
  ];
  return html`<div class="rastreio">
    <div class="rastreio-info">
      <span class=${'gps-ponto' + (atual ? ' vivo' : '')}></span>
      ${!u ? html`<span>${r.entregador_nome} ainda não compartilhou a localização.</span>`
        : atual ? html`<span><b>${r.entregador_nome}</b> ${ICONE_MODALIDADE[r.modalidade]} ${r.estado === 'coletada' ? 'está a caminho' : 'está indo à loja'}
            · ${km(restante)} ${r.estado === 'coletada' ? 'até você' : 'até a loja'}${eta ? html` · chega em ~${eta} min` : ''}</span>`
        : html`<span class="vermelho">Sem localização atual${!r.compartilhando ? ' (compartilhamento pausado)' : ' (GPS desligado ou sem conexão)'}. Última posição às ${hora(u.em)}, há ${Math.round(idade / 60)} min.</span>`}
    </div>
    <${Mapa} centro=${u && atual ? u : alvo} zoom=${15} altura=${260} marcadores=${marcadores}
      linhas=${[{ pontos: r.rota_planejada, cor: '#5fa8d9' }, ...(r.percorrido.length > 1 ? [{ pontos: r.percorrido, cor: '#B8F34A', solida: true }] : [])]} />
    <p class="dica">Azul: trajeto planejado (${r.km_fonte === 'rota real' ? 'rota pelas ruas' : 'estimado'}). Verde: caminho já feito. ${NOME_MODALIDADE[r.modalidade] || ''}</p>
  </div>`;
}
