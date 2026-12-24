import { html, useState, useEffect, useRef, brl, km, hora, tentar, aviso, Modal, Vazio, Mapa, useDados, useRelogio, comprimirImagem } from '../ui.js?v=202612232100';
import { NOME_MODALIDADE, ICONE_MODALIDADE, STATUS_PEDIDO, OCORRENCIAS, FALHAS_ENTREGA, METODOS, linkMaps, linkWaze, distanciaKm } from '../regras.js?v=202612232100';
import { Chat, BotaoChat } from './comum.js?v=202612232100';

export const STATUS_CADASTRO = {
  incompleto: ['cinza', 'Incompleto'], aguardando_verificacao: ['amarelo', 'Aguardando verificação'], em_analise: ['azul', 'Em análise'],
  aprovado: ['verde', 'Aprovado'], recusado: ['vermelho', 'Recusado'], bloqueado: ['vermelho', 'Bloqueado'],
};

export function TelaEntregador({ api, usuario }) {
  const [ent] = useDados(api, () => api.meuEntregador());
  const [aba, setAba] = useState('painel');
  if (ent === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!ent) return html`<${Cadastro} api=${api} usuario=${usuario} />`;
  return html`
    <nav class="sub-abas">
      ${[['painel', 'Entregas'], ['carteira', 'Carteira'], ['historico', 'Histórico'], ['cadastro', 'Meu cadastro']].map(([k, t]) => html`<button class=${aba === k ? 'on' : ''} onClick=${() => setAba(k)}>${t}</button>`)}
    </nav>
    ${aba === 'painel' && html`<${Painel} api=${api} ent=${ent} usuario=${usuario} />`}
    ${aba === 'carteira' && html`<${Carteira} api=${api} />`}
    ${aba === 'historico' && html`<${Historico} api=${api} />`}
    ${aba === 'cadastro' && html`<${Cadastro} api=${api} ent=${ent} usuario=${usuario} />`}`;
}

const TERMOS = [
  'Respeito as leis de trânsito e uso equipamento de segurança da minha modalidade.',
  'Sou autônomo: aceito ou recuso cada oferta livremente; não há exclusividade nem jornada.',
  'Só entrego bebida alcoólica para maiores de 18 anos e confiro o documento quando houver dúvida.',
  'Uso o código de entrega do cliente para concluir; nunca concluo sem entregar.',
  'Meus dados pessoais e meu endereço são usados só para cadastro, segurança e pagamento (LGPD) e nunca aparecem para clientes ou lojas.',
  'Minha localização só é compartilhada com o cliente durante uma entrega ativa, quando eu ligar o compartilhamento. Ela para sozinha quando a entrega termina.',
];
const DOCS = (mod) => [['documento_foto', 'Documento com foto'], ['selfie', 'Selfie'], ['comprovante_residencia', 'Comprovante de residência'], ...(['moto', 'carro'].includes(mod) ? [['cnh', 'CNH']] : [])];

function Cadastro({ api, ent, usuario }) {
  const r = api.regras();
  const dd = ent?.dados || {};
  const [d, setD] = useState({ modalidade: ent?.modalidade || 'bicicleta', placa: ent?.placa || '', termos: !!ent,
    nome_completo: dd.nome_completo || usuario?.nome || '', cpf: '', telefone: dd.telefone || '', email: dd.email || usuario?.email || '', nascimento: dd.nascimento || '',
    cep: dd.cep || '', logradouro: dd.logradouro || '', numero: dd.numero || '', complemento: dd.complemento || '', bairro: dd.bairro || '', cidade: dd.cidade || 'Brasília' });
  const campo = (k) => (e) => setD({ ...d, [k]: e.target.value });
  const docs = ent?.documentos || [];
  const doc = (t) => docs.find((x) => x.tipo === t);
  const subir = (tipo) => async (e) => { const a = e.target.files[0]; if (!a) return; const blob = await comprimirImagem(a, 1400); await tentar(() => api.subirDocumento(blob, tipo), 'Documento enviado para análise'); };
  const [cor, rot] = STATUS_CADASTRO[ent?.status] || [];
  return html`<div class="onboarding">
    ${!ent ? html`<h2>Entregue no seu bairro</h2><p>Ganhe por entrega perto de casa, no seu horário, até mesmo a pé. O cadastro é analisado pelo VIZIN antes da primeira oferta.</p>`
      : html`<h2>Meu cadastro <span class=${'selo ' + cor}>${rot}</span></h2>
        ${ent.motivo_status && html`<p class="vermelho">${ent.motivo_status}</p>`}
        ${ent.status === 'incompleto' && html`<p class="faixa-info">Falta completar dados ou enviar documentos. Assim que tudo estiver aqui, o cadastro vai para verificação.</p>`}
        <p class="meta">${ent.entregas_concluidas} entregas concluídas · idade ${ent.idade_verificada ? 'verificada' : 'não verificada'} · termos ${ent.termos_versao} aceitos em ${new Date(ent.termos_aceitos_em).toLocaleDateString('pt-BR')}</p>`}
    <h4>Modalidade</h4>
    <div class="veiculos">${r.modalidades_ativas.map((m) => html`<button class=${'veiculo' + (d.modalidade === m ? ' on' : '')} onClick=${() => setD({ ...d, modalidade: m })}>
      <span class="grande">${ICONE_MODALIDADE[m]}</span><strong>${NOME_MODALIDADE[m]}</strong>
      <small>até ${r.limite_km[m]} km · ${r.carga_max_kg[m]} kg</small></button>`)}</div>
    ${d.modalidade === 'a_pe' && html`<p class="dica">🚶 A pé você recebe só pedidos pagos pelo app, perto da loja e leves.</p>`}
    ${ent && d.modalidade !== ent.modalidade && html`<p class="faixa-info">Trocar de modalidade volta o cadastro para verificação.</p>`}
    <h4>Dados pessoais</h4>
    <p class="dica">Ficam guardados com segurança e só a operação VIZIN vê. Clientes e lojas nunca veem seu CPF, telefone ou endereço.</p>
    <div class="form-grade">
      <label class="span2">Nome completo<input value=${d.nome_completo} onInput=${campo('nome_completo')} autocomplete="name" /></label>
      ${ent?.dados?.cpf ? html`<label>CPF<input value=${ent.dados.cpf} disabled /></label>` : html`<label>CPF<input inputmode="numeric" value=${d.cpf} onInput=${campo('cpf')} placeholder="000.000.000-00" /></label>`}
      <label>Data de nascimento<input type="date" value=${d.nascimento} onInput=${campo('nascimento')} /></label>
      <label>Telefone<input inputmode="tel" value=${d.telefone} onInput=${campo('telefone')} placeholder="(61) 90000-0000" autocomplete="tel" /></label>
      <label>E-mail<input type="email" value=${d.email} onInput=${campo('email')} autocomplete="email" /></label>
      ${['moto', 'carro'].includes(d.modalidade) && html`<label>Placa<input value=${d.placa} onInput=${(e) => setD({ ...d, placa: e.target.value.toUpperCase() })} placeholder="ABC1D23" /></label>`}
    </div>
    <h4>Endereço residencial</h4>
    <div class="form-grade">
      <label>CEP<input inputmode="numeric" value=${d.cep} onInput=${campo('cep')} maxlength="9" autocomplete="postal-code" /></label>
      <label>Endereço<input value=${d.logradouro} onInput=${campo('logradouro')} placeholder="QNA 12" autocomplete="address-line1" /></label>
      <label>Número<input value=${d.numero} onInput=${campo('numero')} /></label>
      <label>Complemento<input value=${d.complemento} onInput=${campo('complemento')} /></label>
      <label>Bairro<input value=${d.bairro} onInput=${campo('bairro')} /></label>
      <label>Cidade<input value=${d.cidade} onInput=${campo('cidade')} /></label>
    </div>
    ${ent ? html`<h4>Documentos</h4><div class="docs">
      ${DOCS(d.modalidade).map(([t, n]) => html`<figure>
        ${doc(t)?.path ? html`<img src=${api.urlFoto(doc(t).path)} alt="" />` : html`<div class="sem-doc">${doc(t) ? '✓' : '—'}</div>`}
        <span>${n}: <b>${doc(t)?.status || 'não enviado'}</b></span>
        <label class="link" style="margin:0">enviar<input type="file" accept="image/*" hidden onChange=${subir(t)} /></label></figure>`)}</div>`
      : html`<p class="dica">Depois de enviar, você manda documento com foto, selfie e comprovante de residência${['moto', 'carro'].includes(d.modalidade) ? ' e CNH' : ''}.</p>`}
    <h4>Termos e regras de segurança</h4>
    <ul class="itens">${TERMOS.map((t) => html`<li>${t}</li>`)}</ul>
    ${!ent && html`<label class="check destaque"><input type="checkbox" checked=${d.termos} onChange=${(e) => setD({ ...d, termos: e.target.checked })} /> Li e aceito os termos (versão v1)</label>`}
    <button class="pri" disabled=${ent?.status === 'bloqueado'} onClick=${() => tentar(async () => { const s = await api.salvarEntregador({ ...d, termos: d.termos || !!ent }); return s; }, ent ? 'Cadastro atualizado' : 'Cadastro criado. Agora envie seus documentos.')}>${ent ? 'Salvar' : 'Enviar cadastro'}</button>
  </div>`;
}

// ---------- carteira: valores registrados x dinheiro recebido de fato ----------
function Carteira({ api }) {
  const [c] = useDados(api, () => api.carteira());
  if (c === undefined) return html`<div class="carregando">Carregando…</div>`;
  return html`
    <p class="faixa-info">Carteira de controle. Os valores são o que ficou registrado por entrega. O dinheiro é pago pela loja direto para você (Pix). O VIZIN não guarda saldo nem faz saque neste beta.</p>
    <div class="cartoes-numeros pequenos">
      <div><small>Hoje</small><strong>${brl(c.dia)}</strong></div>
      <div><small>Esta semana</small><strong>${brl(c.semana)}</strong></div>
      <div><small>Este mês</small><strong>${brl(c.mes)}</strong></div>
      <div><small>Entregas concluídas</small><strong>${c.entregas}</strong>${c.falhas ? html`<small>${c.falhas} sem sucesso</small>` : ''}</div>
    </div>
    <div class="cartoes-numeros pequenos">
      <div><small>Registrado (total)</small><strong>${brl(c.registrado)}</strong></div>
      <div><small>A receber das lojas</small><strong class="amarelo">${brl(c.pendente)}</strong></div>
      <div><small>Loja pagou, falta você confirmar</small><strong>${brl(c.pago_sem_confirmar)}</strong></div>
      <div><small>Recebido (confirmado por você)</small><strong class="verde">${brl(c.recebido)}</strong></div>
    </div>
    ${c.ajustes.length > 0 && html`<h4>Taxas e ajustes</h4><ul class="extrato">${c.ajustes.map((a) => html`<li><div>${a.descricao}<small>#${a.codigo || '—'} · ${new Date(a.criado_em).toLocaleDateString('pt-BR')}</small></div><b>${brl(a.valor)}</b></li>`)}</ul>`}
    <h4>Movimentações</h4>
    ${!c.movimentos.length ? html`<${Vazio} icone="💸" titulo="Nenhuma movimentação ainda" />` : html`<ul class="extrato">${c.movimentos.map((r) => html`<li>
      <div>#${r.codigo} · ${r.loja}<small>${r.status === 'pendente' ? 'a receber' : r.status === 'pago' ? 'loja marcou como pago' + (r.pago_em ? ' às ' + hora(r.pago_em) : '') : 'recebido'} · ${new Date(r.criado_em).toLocaleDateString('pt-BR')}</small></div>
      <div class="acoes"><b>${brl(r.valor)}</b>${r.status === 'pago' && html`<button class="sec pequeno" onClick=${() => tentar(() => api.confirmarRepasse(r.id), 'Recebimento confirmado')}>Recebi</button>`}</div></li>`)}</ul>`}`;
}

// ---------- compartilhamento de localização (só durante a entrega, com consentimento) ----------
function useCompartilhar(api, en) {
  const [ligado, setLigado] = useState(false);
  const [erro, setErro] = useState(null);
  const vigia = useRef(null), simul = useRef(null);
  const parar = (avisar = true) => {
    if (vigia.current != null) navigator.geolocation?.clearWatch(vigia.current); vigia.current = null;
    clearInterval(simul.current); simul.current = null;
    setLigado(false); if (avisar) api.pararCompartilhar(en.id).catch(() => {});
  };
  useEffect(() => () => parar(false), [en.id]);   // entrega terminou ou saiu da tela: para sozinho
  const ligarGps = () => {
    if (!navigator.geolocation) { setErro('Este aparelho não oferece GPS ao navegador'); return; }
    setErro(null); setLigado(true);
    // o GPS pode disparar várias vezes por segundo: envia no máximo a cada 4 s (ou antes, se andou mais de 25 m)
    let ultimo = null;
    vigia.current = navigator.geolocation.watchPosition(
      (p) => {
        setErro(null);
        const agora = Date.now(), pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        if (ultimo && agora - ultimo.t < 4000 && distanciaKm(ultimo, pos) < 0.025) return;
        ultimo = { ...pos, t: agora };
        api.enviarPosicao(en.id, { lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy, fonte: 'gps' }).catch((e) => { setErro(e.message); parar(false); });
      },
      (e) => { if (e.code === 1) { setErro('Permissão de localização negada no navegador'); parar(false); } else setErro('Sinal de GPS fraco agora: continuamos tentando'); },   // só a recusa para; sinal fraco é passageiro
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 });
  };
  // demonstração: percorre o trajeto planejado em passos, como se o entregador estivesse andando
  const simular = async (pontos) => {
    parar(false); setErro(null); setLigado(true);
    const passos = []; for (let i = 0; i < pontos.length - 1; i++) for (let k = 0; k < 8; k++) passos.push({ lat: pontos[i].lat + (pontos[i + 1].lat - pontos[i].lat) * (k / 8), lng: pontos[i].lng + (pontos[i + 1].lng - pontos[i].lng) * (k / 8) });
    passos.push(pontos.at(-1));
    let i = 0;
    simul.current = setInterval(() => {
      if (i >= passos.length) { clearInterval(simul.current); simul.current = null; aviso('Trajeto simulado concluído'); return; }
      api.enviarPosicao(en.id, { ...passos[i++], precisao: 8, fonte: 'simulado' }).catch((e) => { setErro(e.message); parar(false); });
    }, 1500);
  };
  return { ligado, erro, ligarGps, simular, parar };
}

function Painel({ api, ent, usuario }) {
  const [ofertas] = useDados(api, () => api.minhasOfertas());
  const [atual] = useDados(api, () => api.minhaEntrega());
  const [local, setLocal] = useState(ent.local || usuario.local || api.zonas()[0].centro);
  if (ent.status !== 'aprovado') return html`<${Vazio} icone=${['recusado', 'bloqueado'].includes(ent.status) ? '⛔' : '⏳'} titulo=${'Cadastro: ' + STATUS_CADASTRO[ent.status][1].toLowerCase()}>${ent.status === 'incompleto' ? 'Complete seus dados e envie os documentos na aba "Meu cadastro".' : ['recusado', 'bloqueado'].includes(ent.status) ? (ent.motivo_status || 'Fale com a operação VIZIN.') : 'Você recebe ofertas assim que o VIZIN aprovar seus documentos.'}<//>`;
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
  // barra contínua na GPU (calculada uma vez): antes a largura pulava a cada segundo
  const [barra] = useState(() => `animation-duration:${total}s;animation-delay:-${Math.min(total, (Date.now() - Date.parse(o.enviada_em)) / 1000)}s`);
  return html`<div class="oferta viva">
    <header><strong>${o.loja}</strong><b class="ganho">${brl(o.valor)}</b></header>
    <div class=${'cronometro' + (resta < 10 ? ' acabando' : '')}><i style=${barra}></i></div>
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
  const gps = useCompartilhar(api, en);
  const [chat, setChat] = useState(false);
  const [r] = useDados(api, () => api.rastreio(p.id), [p.id]);
  const eu = r?.ultima;
  const rota = r?.rota_planejada || [en.loja.local, p.destino];
  return html`<div class="layout-entregador">
    <div class="entrega-atual">
      <div class="linha"><h3>Pedido #${p.codigo}</h3><div class="ganho-grande">${brl(en.valor_entregador)}<small>${en.atribuida_manual_por ? 'atribuída pelo operador' : 'você aceitou'} às ${hora(en.atribuida_em)}</small></div></div>
      <ol class="etapas">
        <li class=${coletada ? 'feito' : 'on'}><b>1. Retirar em ${en.loja.nome}</b><span class="meta">${en.loja.endereco} · ${en.loja.telefone}</span>
          <span class="meta">${en.status === 'coletada' || p.status === 'em_entrega' ? `✅ Retirado${p.coletado_em ? ' às ' + hora(p.coletado_em) : ''}` : p.status === 'pronto' ? '✅ Pronto para retirada' : `Em preparo · previsão ${p.previsao_preparo_min} min desde ${hora(p.aceito_em)}`}</span></li>
        <li class=${coletada ? 'on' : ''}><b>2. Entregar para ${p.cliente_nome}</b><span class="meta">${p.endereco.texto}</span>
          ${p.observacao && html`<span class="obs">${p.observacao}</span>`}
          <span class="meta">${METODOS[p.metodo_pagamento]}${p.metodo_pagamento === 'dinheiro_entrega' ? ` · receber ${brl(p.total_cliente)}` : ''}</span></li>
      </ol>
      <ul class="itens">${p.itens.map((i) => html`<li>${i.quantidade}× ${i.nome}${i.restricao === 'alcool' ? ' 🔞' : ''}</li>`)}</ul>
      <div class=${'caixa gps' + (gps.ligado ? ' ligado' : '')}>
        <div class="linha"><b><span class=${'gps-ponto' + (gps.ligado ? ' vivo' : '')}></span> ${gps.ligado ? 'Compartilhando sua localização com o cliente' : 'Localização não compartilhada'}</b>
          ${gps.ligado ? html`<button class="sec pequeno" onClick=${() => gps.parar()}>Parar</button>` : html`<button class="pri pequeno" onClick=${gps.ligarGps}>Compartilhar GPS</button>`}</div>
        <p class="dica">Só durante esta entrega. Para sozinho quando a entrega termina. ${eu ? `Última posição enviada às ${hora(eu.em)}.` : ''}</p>
        ${gps.erro && html`<p class="vermelho">${gps.erro}</p>`}
        <button class="link" onClick=${() => gps.simular(coletada ? rota : [eu || { lat: en.loja.local.lat - 0.004, lng: en.loja.local.lng - 0.003 }, en.loja.local])}>Demonstração: simular trajeto ${coletada ? 'até o cliente' : 'até a loja'}</button>
      </div>
      <div class="acoes"><${BotaoChat} pedido=${p} abrir=${() => setChat(true)} rotulo="Falar com o cliente" /></div>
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
    <${Mapa} centro=${eu && gps.ligado ? eu : alvo} zoom=${15} altura=${420} marcadores=${[{ ...en.loja.local, icone: '🏪', rotulo: en.loja.nome }, { ...p.destino, icone: '🏠', cor: '#5fa8d9', rotulo: 'Cliente' }, ...(eu ? [{ lat: eu.lat, lng: eu.lng, icone: ICONE_MODALIDADE[r.modalidade], cor: gps.ligado ? '#B8F34A' : '#8a94a3', rotulo: 'Você' }] : [])]}
      linhas=${[{ pontos: rota, cor: '#5fa8d9' }, ...(r?.percorrido?.length > 1 ? [{ pontos: r.percorrido, cor: '#B8F34A', solida: true }] : [])]} />
    ${chat && html`<${Chat} api=${api} pedido=${p} fechar=${() => setChat(false)} />`}
    ${falha && html`<${Modal} titulo="Registrar falha na entrega" aoFechar=${() => setFalha(false)}>
      <label>Motivo<select value=${tipo} onChange=${(e) => setTipo(e.target.value)}>${FALHAS_ENTREGA.map((t) => html`<option value=${t}>${OCORRENCIAS[t]}</option>`)}</select></label>
      <label>O que aconteceu<textarea value=${desc} onInput=${(e) => setDesc(e.target.value)} placeholder="Ex.: toquei 3 vezes e liguei, ninguém atendeu" /></label>
      <p class="dica">Cliente ausente, endereço não encontrado ou recusa: você recebe ${api.regras().remuneracao.falha_pct * 100}% da entrega. Devolva o pedido na loja.</p>
      <button class="perigo largo" onClick=${() => tentar(async () => { if (!desc.trim()) throw new Error('Descreva o que aconteceu'); await api.registrarFalha(en.id, tipo, desc); setFalha(false); }, 'Falha registrada. A operação VIZIN vai acompanhar.')}>Registrar falha</button>
    <//>`}
  </div>`;
}

function Historico({ api }) {
  const [lista] = useDados(api, () => api.historicoEntregas());
  if (lista === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!lista.length) return html`<${Vazio} icone="🧾" titulo="Nenhuma entrega ainda" />`;
  return html`<ul class="extrato">${lista.map((e) => html`<li><div>#${e.codigo} · ${e.loja}<small>${e.status === 'concluida' ? 'Entregue para ' + e.recebedor_nome : 'Falhou'} · ${hora(e.concluida_em)}</small></div><b>${brl(e.valor_entregador)}</b></li>`)}</ul>`;
}
