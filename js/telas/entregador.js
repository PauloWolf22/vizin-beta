import { html, useState, brl, km, hora, tentar, Modal, Vazio, Mapa, useDados, useRelogio, comprimirImagem } from '../ui.js';
import { NOME_MODALIDADE, ICONE_MODALIDADE, STATUS_PEDIDO, OCORRENCIAS, FALHAS_ENTREGA, METODOS, linkMaps, linkWaze } from '../regras.js';

export function TelaEntregador({ api, usuario }) {
  const [ent] = useDados(api, () => api.meuEntregador());
  const [aba, setAba] = useState('painel');
  if (ent === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!ent) return html`<${Cadastro} api=${api} />`;
  return html`
    <nav class="sub-abas">
      ${[['painel', 'Entregas'], ['repasses', 'Repasses'], ['historico', 'Histórico'], ['cadastro', 'Meu cadastro']].map(([k, t]) => html`<button class=${aba === k ? 'on' : ''} onClick=${() => setAba(k)}>${t}</button>`)}
    </nav>
    ${aba === 'painel' && html`<${Painel} api=${api} ent=${ent} usuario=${usuario} />`}
    ${aba === 'repasses' && html`<${Repasses} api=${api} />`}
    ${aba === 'historico' && html`<${Historico} api=${api} />`}
    ${aba === 'cadastro' && html`<${Cadastro} api=${api} ent=${ent} />`}`;
}

const TERMOS = [
  'Respeito as leis de trânsito e uso equipamento de segurança da minha modalidade.',
  'Sou autônomo: aceito ou recuso cada oferta livremente; não há exclusividade nem jornada.',
  'Só entrego bebida alcoólica para maiores de 18 anos e confiro o documento quando houver dúvida.',
  'Uso o código de entrega do cliente para concluir; nunca concluo sem entregar.',
  'Meus dados são usados só para cadastro, segurança e pagamento (LGPD). Minha localização só é usada enquanto estou online.',
];

function Cadastro({ api, ent }) {
  const r = api.regras();
  const [d, setD] = useState({ modalidade: ent?.modalidade || 'bicicleta', placa: ent?.placa || '', cpf: '', nascimento: '', termos: !!ent });
  const docs = ent?.documentos || [];
  const doc = (t) => docs.find((x) => x.tipo === t);
  const subir = (tipo) => async (e) => { const a = e.target.files[0]; if (!a) return; const blob = await comprimirImagem(a, 1400); await tentar(() => api.subirDocumento(blob, tipo), 'Documento enviado para análise'); };
  return html`<div class="onboarding">
    ${!ent ? html`<h2>Entregue no seu bairro</h2><p>Ganhe por entrega perto de casa, no seu horário. O cadastro é analisado pelo VIZIN antes da primeira oferta.</p>`
      : html`<h2>Meu cadastro <span class=${'selo ' + (ent.status === 'aprovado' ? 'verde' : ent.status === 'pendente' ? 'amarelo' : 'vermelho')}>${ent.status}</span></h2>
        ${ent.motivo_status && html`<p class="vermelho">${ent.motivo_status}</p>`}
        <p class="meta">${ent.entregas_concluidas} entregas concluídas · idade ${ent.idade_verificada ? 'verificada' : 'não verificada'} · termos ${ent.termos_versao} aceitos em ${new Date(ent.termos_aceitos_em).toLocaleDateString('pt-BR')}</p>`}
    <h4>Modalidade</h4>
    <div class="veiculos">${r.modalidades_ativas.map((m) => html`<button class=${'veiculo' + (d.modalidade === m ? ' on' : '')} onClick=${() => setD({ ...d, modalidade: m })}>
      <span class="grande">${ICONE_MODALIDADE[m]}</span><strong>${NOME_MODALIDADE[m]}</strong>
      <small>até ${r.limite_km[m]} km · ${r.carga_max_kg[m]} kg</small></button>`)}</div>
    ${ent && d.modalidade !== ent.modalidade && html`<p class="faixa-info">Trocar de modalidade volta o cadastro para análise.</p>`}
    <div class="form-grade">
      ${['moto', 'carro'].includes(d.modalidade) && html`<label>Placa<input value=${d.placa} onInput=${(e) => setD({ ...d, placa: e.target.value.toUpperCase() })} placeholder="ABC1D23" /></label>`}
      ${!ent && html`<label>CPF<input inputmode="numeric" value=${d.cpf} onInput=${(e) => setD({ ...d, cpf: e.target.value })} /></label>
        <label>Data de nascimento<input type="date" value=${d.nascimento} onInput=${(e) => setD({ ...d, nascimento: e.target.value })} /></label>`}
    </div>
    ${ent && html`<h4>Documentos</h4><div class="docs">
      ${[['documento_foto', 'Documento com foto'], ['selfie', 'Selfie'], ...(['moto', 'carro'].includes(d.modalidade) ? [['cnh', 'CNH']] : [])].map(([t, n]) => html`<figure>
        ${doc(t)?.path ? html`<img src=${api.urlFoto(doc(t).path)} />` : html`<div class="sem-doc">${doc(t) ? '✓' : '—'}</div>`}
        <span>${n}: <b>${doc(t)?.status || 'não enviado'}</b></span>
        <label class="link" style="margin:0">enviar<input type="file" accept="image/*" hidden onChange=${subir(t)} /></label></figure>`)}</div>`}
    <h4>Termos e regras de segurança</h4>
    <ul class="itens">${TERMOS.map((t) => html`<li>${t}</li>`)}</ul>
    ${!ent && html`<label class="check destaque"><input type="checkbox" checked=${d.termos} onChange=${(e) => setD({ ...d, termos: e.target.checked })} /> Li e aceito os termos (versão v1)</label>`}
    <button class="pri" onClick=${() => tentar(() => api.salvarEntregador({ ...d, termos: d.termos || !!ent }), ent ? 'Cadastro atualizado' : 'Cadastro enviado. Envie seus documentos para análise.')}>${ent ? 'Salvar' : 'Enviar cadastro'}</button>
  </div>`;
}

function Painel({ api, ent, usuario }) {
  const [ofertas] = useDados(api, () => api.minhasOfertas());
  const [atual] = useDados(api, () => api.minhaEntrega());
  const [local, setLocal] = useState(ent.local || usuario.local || api.zonas()[0].centro);
  if (ent.status !== 'aprovado') return html`<${Vazio} icone="⏳" titulo="Cadastro em análise">Você recebe ofertas assim que o VIZIN aprovar seus documentos. Confira a aba "Meu cadastro".<//>`;
  if (atual) return html`<${EntregaAtual} api=${api} en=${atual} />`;
  const alternar = (on) => tentar(() => api.posicao(local, on), on ? 'Você está online' : 'Você está offline');
  return html`<div class="layout-entregador">
    <div>
      <div class="status-online">
        <label class="interruptor grande"><input type="checkbox" checked=${ent.online} onChange=${(e) => alternar(e.target.checked)} /><span>${ent.online ? 'Online: recebendo ofertas' : 'Offline'}</span></label>
        <span class="meta">${ICONE_MODALIDADE[ent.modalidade]} ${NOME_MODALIDADE[ent.modalidade]}</span>
      </div>
      <p class="dica">Demonstração: toque no mapa para dizer onde você está. Em produção a posição vem do GPS do celular, só enquanto está online.</p>
      <${Mapa} centro=${local} zoom=${14} altura=${340} aoClicar=${(p) => { setLocal(p); if (ent.online) api.posicao(p, true); }}
        marcadores=${[{ ...local, icone: ICONE_MODALIDADE[ent.modalidade], cor: '#5fa8d9', rotulo: 'Você' }, ...(ofertas || []).map((o) => ({ ...o.loja_local, icone: '🏪', rotulo: o.loja }))]}
        circulos=${ent.online ? [{ ...local, raioKm: api.regras().raio_busca_km[ent.modalidade], cor: '#B8F34A' }] : []} />
    </div>
    <div>
      <h3>Ofertas</h3>
      ${!ent.online ? html`<${Vazio} icone="😴" titulo="Você está offline">Fique online para receber ofertas perto de você.<//>`
        : !ofertas?.length ? html`<${Vazio} icone="📡" titulo="Aguardando ofertas">Quando uma loja perto aceitar um pedido compatível com sua modalidade, a oferta aparece aqui.<//>`
        : ofertas.map((o) => html`<${Oferta} api=${api} o=${o} key=${o.id} />`)}
    </div>
  </div>`;
}

function Oferta({ api, o }) {
  useRelogio(1000);
  const total = (Date.parse(o.expira_em) - Date.parse(o.enviada_em)) / 1000;
  const resta = Math.max(0, Math.round((Date.parse(o.expira_em) - Date.now()) / 1000));
  return html`<div class="oferta viva">
    <header><strong>${o.loja}</strong><b class="ganho">${brl(o.valor)}</b></header>
    <div class=${'cronometro' + (resta < 10 ? ' acabando' : '')}><i style=${`width:${(resta / total) * 100}%`}></i></div>
    <span class="meta">${resta}s para responder · rodada ${o.rodada + 1}</span>
    <span class="meta">Você → loja ${km(o.distancia_km)} · loja → cliente ${km(o.km_rota)} · ${o.peso_kg} kg</span>
    <span class="meta">${STATUS_PEDIDO[o.status_pedido]}${o.tem_alcool ? ' · 🔞 conferir maioridade' : ''}${o.dinheiro ? ' · cliente paga em dinheiro' : ''}</span>
    <p class="dica">O endereço do cliente aparece depois que você aceitar.</p>
    <div class="acoes">
      <button class="sec" onClick=${() => tentar(() => api.responderOferta(o.id, false), 'Oferta recusada')}>Recusar</button>
      <button class="pri" onClick=${() => tentar(() => api.responderOferta(o.id, true), 'Entrega aceita! Vá até a loja.')}>Aceitar</button>
    </div>
  </div>`;
}

function EntregaAtual({ api, en }) {
  const p = en.pedido;
  const [codigo, setCodigo] = useState(''); const [recebedor, setRecebedor] = useState('');
  const [falha, setFalha] = useState(false); const [tipo, setTipo] = useState('cliente_ausente'); const [desc, setDesc] = useState('');
  const coletada = en.status === 'coletada';
  const alvo = coletada ? p.destino : en.loja.local;
  return html`<div class="layout-entregador">
    <div class="entrega-atual">
      <div class="linha"><h3>Pedido #${p.codigo}</h3><div class="ganho-grande">${brl(en.valor_entregador)}<small>${en.atribuida_manual_por ? 'atribuída pelo operador' : 'você aceitou'} às ${hora(en.atribuida_em)}</small></div></div>
      <ol class="etapas">
        <li class=${coletada ? 'feito' : 'on'}><b>1. Retirar em ${en.loja.nome}</b><span class="meta">${en.loja.endereco} · ${en.loja.telefone}</span>
          <span class="meta">${p.status === 'pronto' ? '✅ Pronto para retirada' : `Em preparo · previsão ${p.previsao_preparo_min} min desde ${hora(p.aceito_em)}`}</span></li>
        <li class=${coletada ? 'on' : ''}><b>2. Entregar para ${p.cliente_nome}</b><span class="meta">${p.endereco.texto}</span>
          ${p.observacao && html`<span class="obs">${p.observacao}</span>`}
          <span class="meta">${METODOS[p.metodo_pagamento]}${p.metodo_pagamento === 'dinheiro_entrega' ? ` · receber ${brl(p.total_cliente)}` : ''}</span></li>
      </ol>
      <ul class="itens">${p.itens.map((i) => html`<li>${i.quantidade}× ${i.nome}${i.restricao === 'alcool' ? ' 🔞' : ''}</li>`)}</ul>
      <div class="nav-externa"><span class="meta">Navegar até ${coletada ? 'o cliente' : 'a loja'}:</span>
        <a href=${linkMaps(alvo)} target="_blank" rel="noopener">Google Maps</a><a href=${linkWaze(alvo)} target="_blank" rel="noopener">Waze</a></div>
      ${!coletada ? html`<div class="acoes">
          <button class="link" onClick=${() => confirm('Desistir desta entrega? Ela volta a ser oferecida.') && tentar(() => api.desistir(en.id), 'Você desistiu da entrega')}>Desistir</button>
          <button class="pri" disabled=${p.status !== 'pronto'} onClick=${() => tentar(() => api.coletar(en.id), 'Coleta confirmada')}>Retirei o pedido</button></div>`
        : html`<div class="caixa">
          <b>Comprovante de entrega</b>
          ${p.itens.some((i) => i.restricao === 'alcool') && html`<p class="faixa-info">🔞 Confira se quem recebe tem 18 anos ou mais.</p>`}
          <div class="form-grade">
            <label>Código do cliente<input inputmode="numeric" maxlength="4" value=${codigo} onInput=${(e) => setCodigo(e.target.value)} /></label>
            <label>Nome de quem recebeu<input value=${recebedor} onInput=${(e) => setRecebedor(e.target.value)} /></label>
          </div>
          <div class="acoes"><button class="perigo" onClick=${() => setFalha(true)}>Não consegui entregar</button>
            <button class="pri" onClick=${() => tentar(() => api.concluir(en.id, codigo, recebedor), 'Entrega concluída!')}>Concluir entrega</button></div>
        </div>`}
    </div>
    <${Mapa} centro=${alvo} zoom=${14} altura=${420} marcadores=${[{ ...en.loja.local, icone: '🏪', rotulo: en.loja.nome }, { ...p.destino, icone: '🏠', cor: '#5fa8d9', rotulo: 'Cliente' }]}
      linhas=${[{ pontos: [en.loja.local, p.destino], cor: '#B8F34A' }]} />
    ${falha && html`<${Modal} titulo="Registrar falha na entrega" aoFechar=${() => setFalha(false)}>
      <label>Motivo<select value=${tipo} onChange=${(e) => setTipo(e.target.value)}>${FALHAS_ENTREGA.map((t) => html`<option value=${t}>${OCORRENCIAS[t]}</option>`)}</select></label>
      <label>O que aconteceu<textarea value=${desc} onInput=${(e) => setDesc(e.target.value)} placeholder="Ex.: toquei 3 vezes e liguei, ninguém atendeu" /></label>
      <p class="dica">Cliente ausente, endereço não encontrado ou recusa: você recebe ${api.regras().remuneracao.falha_pct * 100}% da entrega. Devolva o pedido na loja.</p>
      <button class="perigo largo" onClick=${() => tentar(async () => { if (!desc.trim()) throw new Error('Descreva o que aconteceu'); await api.registrarFalha(en.id, tipo, desc); setFalha(false); }, 'Falha registrada. A operação VIZIN vai acompanhar.')}>Registrar falha</button>
    <//>`}
  </div>`;
}

function Repasses({ api }) {
  const [lista] = useDados(api, () => api.meusRepasses());
  if (lista === undefined) return html`<div class="carregando">Carregando…</div>`;
  const soma = (s) => lista.filter((r) => r.status === s).reduce((a, r) => a + r.valor, 0);
  return html`
    <div class="cartoes-numeros pequenos">
      <div><small>A receber das lojas</small><strong>${brl(soma('pendente'))}</strong></div>
      <div><small>Pago, falta você confirmar</small><strong>${brl(soma('pago'))}</strong></div>
      <div><small>Recebido</small><strong class="verde">${brl(soma('confirmado'))}</strong></div>
    </div>
    <p class="dica">A loja paga você por Pix e marca como pago. Confirme aqui quando o dinheiro cair.</p>
    ${!lista.length ? html`<${Vazio} icone="💸" titulo="Nenhum repasse ainda" />` : html`<ul class="extrato">${lista.map((r) => html`<li>
      <div>#${r.codigo} · ${r.loja}<small>${r.status}${r.pago_em ? ' · pago às ' + hora(r.pago_em) : ''}</small></div>
      <div class="acoes"><b>${brl(r.valor)}</b>${r.status === 'pago' && html`<button class="sec pequeno" onClick=${() => tentar(() => api.confirmarRepasse(r.id), 'Recebimento confirmado')}>Recebi</button>`}</div></li>`)}</ul>`}`;
}

function Historico({ api }) {
  const [lista] = useDados(api, () => api.historicoEntregas());
  if (lista === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!lista.length) return html`<${Vazio} icone="🧾" titulo="Nenhuma entrega ainda" />`;
  return html`<ul class="extrato">${lista.map((e) => html`<li><div>#${e.codigo} · ${e.loja}<small>${e.status === 'concluida' ? 'Entregue para ' + e.recebedor_nome : 'Falhou'} · ${hora(e.concluida_em)}</small></div><b>${brl(e.valor_entregador)}</b></li>`)}</ul>`;
}
