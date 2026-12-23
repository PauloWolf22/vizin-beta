// Área do parceiro: empresa (organização) → lojas → pedidos, catálogo, dados, equipe, repasses.
import { html, useState, useEffect, brl, km, hora, minutos, tentar, Modal, Foto, Vazio, Mapa, useDados, comprimirImagem, EMOJI_CATEGORIA, CATEGORIAS, LinhaTempo, useRelogio } from '../ui.js?v=202612232050';
import { STATUS_PEDIDO, STATUS_ENTREGA, METODOS, RESTRICOES, NOME_MODALIDADE, ICONE_MODALIDADE, linkMaps, CATEGORIAS_SUGERIDAS, normalizarNome, TIPOS_CUPOM, CUSTEIO_CUPOM, aplicarCupom, STATUS_PAGAMENTO } from '../regras.js?v=202612232050';
import { RelatarProblema } from './cliente.js?v=202612232050';

const PAPEL = { dono: 'Dono', gerente: 'Gerente', atendente: 'Atendente' };

export function TelaParceiro({ api }) {
  const [empresas] = useDados(api, () => api.minhasEmpresas());
  const [lojaId, setLojaId] = useState(null);
  const [aba, setAba] = useState('pedidos');
  if (empresas === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!empresas.length) return html`<${NovaEmpresa} api=${api} />`;
  const todas = empresas.flatMap((e) => e.lojas.map((l) => ({ ...l, empresa: e })));
  const loja = todas.find((l) => l.id === lojaId) || todas.find((l) => l.status === 'aprovado') || todas[0];
  const empresa = loja ? loja.empresa : empresas[0];
  const gestor = ['dono', 'gerente'].includes(empresa.papel);
  const abas = [['pedidos', 'Pedidos'], ['catalogo', 'Produtos e categorias'], ['cupons', 'Cupons'], ['maquininhas', 'Maquininhas'], ['repasses', 'Repasses a entregadores'], ...(gestor ? [['loja', 'Dados da loja']] : []), ['empresa', 'Empresa e equipe']];
  return html`
    ${empresas.map((e) => html`<section class="empresa">
      <div class="linha"><div><strong>${e.nome}</strong> <span class="meta">${PAPEL[e.papel]} · ${e.fundador ? html`<span class="selo verde">Parceiro fundador</span>` : ''}
        ${e.status !== 'aprovado' && html`<span class="selo amarelo">em análise pelo VIZIN</span>`}</span></div></div>
      <div class="lojas-empresa">
        ${e.lojas.map((l) => html`<button class=${loja?.id === l.id ? 'on' : ''} onClick=${() => { setLojaId(l.id); setAba('pedidos'); }}>
          <b>${EMOJI_CATEGORIA[l.categoria]} ${l.nome}</b>
          <small>${l.status === 'aprovado' ? (l.aberta_agora ? '● aberta' : '○ fechada') : l.status === 'pendente' ? 'em implantação / análise' : l.status}</small></button>`)}
        ${['dono', 'gerente'].includes(e.papel) && html`<button onClick=${() => { setLojaId('nova:' + e.id); setAba('loja'); }}><b>+ Nova loja</b><small>outra operação da empresa</small></button>`}
      </div></section>`)}
    ${lojaId?.startsWith('nova:') ? html`<h2>Nova loja</h2><${FormLoja} api=${api} organizacaoId=${lojaId.slice(5)} aoSalvar=${(l) => setLojaId(l.id)} />` : loja && html`
      <div class="cabeca-painel">
        <h2>${loja.nome}</h2>
        ${loja.status === 'aprovado'
          ? html`<label class="interruptor grande"><input type="checkbox" checked=${loja.aberta} onChange=${(e) => tentar(() => api.abrirLoja(loja.id, e.target.checked), e.target.checked ? 'Loja aberta' : 'Loja fechada')} /><span>${loja.aberta ? 'Recebendo pedidos' : 'Fechada'}</span></label>`
          : html`<span class="selo amarelo">Aguardando aprovação do VIZIN</span>`}
      </div>
      <nav class="sub-abas">${abas.map(([k, t]) => html`<button class=${aba === k ? 'on' : ''} onClick=${() => setAba(k)}>${t}</button>`)}</nav>
      ${aba === 'pedidos' && html`<${PedidosLoja} api=${api} loja=${loja} />`}
      ${aba === 'catalogo' && html`<${Catalogo} api=${api} loja=${loja} gestor=${gestor} />`}
      ${aba === 'cupons' && html`<${Cupons} api=${api} loja=${loja} gestor=${gestor} />`}
      ${aba === 'maquininhas' && html`<${Maquininhas} api=${api} loja=${loja} gestor=${gestor} />`}
      ${aba === 'repasses' && html`<${Repasses} api=${api} empresa=${empresa} gestor=${gestor} />`}
      ${aba === 'loja' && html`<${FormLoja} api=${api} loja=${loja} organizacaoId=${empresa.id} />`}
      ${aba === 'empresa' && html`<${Empresa} api=${api} empresa=${empresa} />`}`}`;
}

function NovaEmpresa({ api }) {
  const [nome, setNome] = useState(''); const [doc, setDoc] = useState('');
  return html`<div class="onboarding caixa">
    <h2>Venda pelo VIZIN</h2>
    <p>Cadastre sua empresa. Uma empresa pode ter mais de uma loja ou operação (ex.: distribuidora e ótica). O VIZIN analisa o cadastro antes de publicar.</p>
    <div class="form-grade"><label>Razão social ou nome<input value=${nome} onInput=${(e) => setNome(e.target.value)} /></label>
      <label>CNPJ ou CPF<input value=${doc} onInput=${(e) => setDoc(e.target.value)} /></label></div>
    <button class="pri" onClick=${() => tentar(() => api.criarEmpresa({ nome, documento: doc }), 'Empresa cadastrada. Agora crie a primeira loja.')}>Cadastrar empresa</button>
  </div>`;
}

function bip() {
  try { const c = new AudioContext(); const o = c.createOscillator(); const g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.value = 0.08; o.start(); o.stop(c.currentTime + 0.25); } catch {}
}

const COLUNAS = [
  ['Novos', (p) => p.status === 'aguardando_loja'],
  ['Em preparo', (p) => p.status === 'em_preparo'],
  ['Prontos / retirada', (p) => p.status === 'pronto'],
  ['Em entrega', (p) => p.status === 'em_entrega'],
];

function PedidosLoja({ api, loja }) {
  const [pedidos] = useDados(api, () => api.pedidosLoja(loja.id), [loja.id]);
  const [novos, setNovos] = useState(0);
  useRelogio(15000);
  useEffect(() => { const n = (pedidos || []).filter((p) => p.status === 'aguardando_loja').length; if (n > novos) bip(); setNovos(n); }, [pedidos]);
  if (pedidos === undefined) return html`<div class="carregando">Carregando…</div>`;
  const encerrados = pedidos.filter((p) => ['entregue', 'falha_entrega', 'cancelado', 'recusado'].includes(p.status)).slice(0, 12);
  return html`
    <div class="kanban">${COLUNAS.map(([t, f]) => { const ps = pedidos.filter(f); return html`<div class="coluna"><h4>${t}<span class="contador">${ps.length}</span></h4>
      ${ps.map((p) => html`<${CardPedidoLoja} api=${api} p=${p} loja=${loja} key=${p.id} />`)}</div>`; })}</div>
    <h4>Encerrados recentes</h4>
    ${!encerrados.length ? html`<p class="dica">Nenhum ainda.</p>` : html`<table class="tabela"><thead><tr><th>#</th><th>Cliente</th><th>Status</th><th>Pagamento</th><th class="num">Total</th><th></th></tr></thead><tbody>
      ${encerrados.map((p) => html`<tr><td>${p.codigo}</td><td>${p.cliente_nome}</td><td><span class=${'status ' + p.status}>${STATUS_PEDIDO[p.status]}</span></td>
        <td>${METODOS[p.metodo_pagamento]} · <b>${p.pagamento_rotulo}</b></td><td class="num">${brl(p.total_cliente)}</td>
        <td>${p.status === 'entregue' && p.pagamento?.origem === 'loja' && p.pagamento?.status === 'aguardando' && html`<${BotaoJaPago} api=${api} p=${p} />`}</td></tr>`)}
    </tbody></table>`}`;
}

function CardPedidoLoja({ api, p, loja }) {
  const [aceitar, setAceitar] = useState(false);
  const [previsao, setPrevisao] = useState(loja.tempo_preparo_padrao_min);
  const [concluir, setConcluir] = useState(false);
  const [codigo, setCodigo] = useState(''); const [recebedor, setRecebedor] = useState('');
  const [detalhe, setDetalhe] = useState(false);
  const en = p.entrega;
  const motivo = (msg) => prompt(msg);
  const espera = minutos(p.criado_em);
  return html`<article class=${'card-pedido compacto' + (p.status === 'aguardando_loja' ? ' novo' : '')}>
    <header><strong>#${p.codigo}</strong><span class="meta">${hora(p.criado_em)}${p.status === 'aguardando_loja' ? ` · há ${espera} min` : ''}</span></header>
    <span class="meta">${p.cliente_nome} · ${km(p.km_rota)} · ${p.peso_total_kg} kg</span>
    <ul class="itens">${p.itens.map((i) => html`<li>${i.quantidade}× ${i.nome}${i.restricao ? html` <span class="selo amarelo">${i.restricao === 'alcool' ? '+18' : i.restricao === 'transporte_especial' ? 'especial' : 'receita'}</span>` : ''}</li>`)}</ul>
    ${p.observacao && html`<div class="obs">${p.observacao}</div>`}
    <span class="meta">${brl(p.total_cliente)} · ${METODOS[p.metodo_pagamento]}${p.desconto_total ? ` · cupom ${p.cupom_codigo} −${brl(p.desconto_total)}` : ''}</span>
    <span class=${'pagamento-rotulo ' + (p.pagamento?.status === 'aprovado' ? 'verde' : p.pagamento?.status === 'aguardando' ? 'amarelo' : 'vermelho')}>${p.pagamento_rotulo}</span>
    ${en && html`<div class="entregador-info">${en.status === 'propria' ? '🏪 Entrega própria da loja'
      : en.entregador_nome ? html`${ICONE_MODALIDADE[en.entregador_modalidade]} ${en.entregador_nome} · ${STATUS_ENTREGA[en.status]}`
      : html`<span class=${'status ' + en.status}>${STATUS_ENTREGA[en.status]}</span>${en.status === 'ofertando' ? ` (rodada ${en.rodada + 1})` : ''}`}</div>`}
    <div class="acoes">
      ${p.status === 'aguardando_loja' && html`
        <button class="pri pequeno" onClick=${() => setAceitar(true)}>Aceitar</button>
        <button class="perigo pequeno" onClick=${() => { const m = motivo('Motivo da recusa (o cliente verá):'); if (m) tentar(() => api.lojaRecusar(p.id, m), 'Pedido recusado'); }}>Recusar</button>`}
      ${p.status === 'em_preparo' && html`<button class="pri pequeno" onClick=${() => tentar(() => api.lojaPronto(p.id), 'Marcado como pronto')}>Pronto</button>`}
      ${p.status === 'pronto' && en?.status === 'propria' && html`<button class="pri pequeno" onClick=${() => tentar(() => api.lojaSaiu(p.id), 'Saiu para entrega')}>Saiu para entrega</button>`}
      ${p.status === 'em_entrega' && en?.status === 'propria' && html`<button class="pri pequeno" onClick=${() => setConcluir(true)}>Confirmar entrega</button>`}
      ${['em_preparo', 'pronto'].includes(p.status) && html`<button class="link" onClick=${() => { const m = motivo('Motivo do cancelamento:'); if (m) tentar(() => api.lojaCancelar(p.id, m), 'Pedido cancelado'); }}>Cancelar</button>`}
      ${p.pagamento?.origem === 'loja' && p.pagamento?.status === 'aguardando' && !['cancelado', 'recusado'].includes(p.status) && html`<${BotaoJaPago} api=${api} p=${p} />`}
      <button class="link" onClick=${() => setDetalhe(true)}>Detalhes</button>
    </div>
    ${aceitar && html`<${Modal} titulo=${'Aceitar pedido #' + p.codigo} aoFechar=${() => setAceitar(false)}>
      <label>Previsão de preparo (min)<input type="number" min="1" max="240" value=${previsao} onInput=${(e) => setPrevisao(+e.target.value)} /></label>
      <p class="dica">${p.itens.some((i) => i.restricao === 'transporte_especial') ? 'Tem item de transporte especial: a entrega será feita pela sua equipe.' : 'Ao aceitar, o VIZIN já começa a oferecer a entrega aos entregadores mais próximos.'}</p>
      <button class="pri largo" onClick=${async () => { if (await tentar(() => api.lojaAceitar(p.id, previsao), 'Pedido aceito')) setAceitar(false); else setAceitar(false); }}>Aceitar e começar o preparo</button>
    <//>`}
    ${concluir && html`<${Modal} titulo="Confirmar entrega própria" aoFechar=${() => setConcluir(false)}>
      <label>Código de 4 dígitos do cliente<input inputmode="numeric" maxlength="4" value=${codigo} onInput=${(e) => setCodigo(e.target.value)} /></label>
      <label>Nome de quem recebeu<input value=${recebedor} onInput=${(e) => setRecebedor(e.target.value)} /></label>
      <button class="pri largo" onClick=${() => tentar(async () => { await api.lojaConcluirPropria(p.id, codigo, recebedor); setConcluir(false); }, 'Entrega confirmada')}>Confirmar</button>
    <//>`}
    ${detalhe && html`<${Modal} titulo=${'Pedido #' + p.codigo} aoFechar=${() => setDetalhe(false)}>
      <p><b>Entrega:</b> ${p.endereco.texto} <a class="link" href=${linkMaps(p.destino)} target="_blank" rel="noopener">mapa</a></p>
      <p class="meta">Taxa de entrega calculada ${brl(p.taxa_entrega_calculada)} (paga por ${p.quem_paga_entrega === 'loja' ? 'você' : 'cliente'}) · repasse ao entregador ${brl(en?.valor_entregador || 0)}</p>
      <h4>Linha do tempo</h4><${LinhaTempo} eventos=${p.eventos} />
      <button class="sec" onClick=${() => { setDetalhe(false); }}>Fechar</button>
    <//>`}
  </article>`;
}

// ---------- produtos e categorias (cada loja tem as suas; nada é global) ----------
function Catalogo({ api, loja, gestor }) {
  const [cat] = useDados(api, () => api.catalogo(loja.id, { todos: true }), [loja.id]);
  const [editando, setEditando] = useState(null);
  const [gerir, setGerir] = useState(false);
  const [filtro, setFiltro] = useState('todas');
  if (!cat) return html`<div class="carregando">Carregando…</div>`;
  const novo = () => setEditando({ loja_id: loja.id, categoria_id: cat.categorias[0]?.id || '', nome: '', descricao: '', preco: '', peso_kg: 1, restricao: '', imagens: [], estoque: '', variacoes: [], disponivel: true });
  const cats = cat.categorias.filter((c) => filtro === 'todas' || c.id === filtro);
  return html`
    ${gestor && html`<div class="acoes barra-catalogo">
      <button class="sec" onClick=${() => setGerir(!gerir)}>${gerir ? 'Fechar categorias' : `Gerenciar categorias (${cat.categorias.length})`}</button>
      <button class="pri" onClick=${novo}>+ Novo produto</button></div>`}
    ${gerir && html`<${GerirCategorias} api=${api} loja=${loja} categorias=${cat.categorias} />`}
    ${cat.categorias.length > 1 && html`<div class="chips rolar">${[{ id: 'todas', nome: 'Todas' }, ...cat.categorias].map((c) => html`<button class=${filtro === c.id ? 'on' : ''} onClick=${() => setFiltro(c.id)}>${c.nome}${c.ativa === false ? ' (oculta)' : ''}</button>`)}</div>`}
    ${!cat.produtos.length && html`<${Vazio} icone="📦" titulo="Catálogo vazio">Cadastre o primeiro produto: a categoria pode ser criada no próprio formulário.<//>`}
    ${cats.map((c) => { const ps = cat.produtos.filter((p) => p.categoria_id === c.id); return html`<h4>${c.nome} <span class="meta">(${ps.length})</span>${c.ativa === false ? html` <span class="selo cinza">oculta para clientes</span>` : ''}</h4><div class="tabela-produtos">
      ${!ps.length && html`<p class="dica">Nenhum produto nesta categoria.</p>`}
      ${ps.map((p) => html`<div class=${'linha-produto' + (p.disponivel ? '' : ' inativo')}>
        <${Foto} src=${api.urlFoto(p.imagens[0])} emoji=${EMOJI_CATEGORIA[loja.categoria]} classe="mini" />
        <div><strong>${p.nome}</strong><span class="meta">${p.variacoes?.length ? p.variacoes.map((v) => `${v.nome} ${brl(v.preco)}`).join(' · ') : p.preco_promocional ? html`<s>${brl(p.preco)}</s> ${brl(p.preco_promocional)}` : brl(p.preco)} · ${p.peso_kg} kg${p.estoque != null ? ` · estoque ${p.estoque}` : ''}${p.restricao ? ' · ' + RESTRICOES[p.restricao] : ''} · ${p.imagens.length} foto(s)</span></div>
        ${gestor ? html`<label class="interruptor pequeno"><input type="checkbox" checked=${p.disponivel} onChange=${(e) => tentar(() => api.salvarProduto({ ...p, disponivel: e.target.checked }))} />${p.disponivel ? 'ativo' : 'inativo'}</label>` : html`<span></span>`}
        ${gestor ? html`<button class="sec pequeno" onClick=${() => setEditando(p)}>Editar</button>` : html`<span></span>`}<span></span>
      </div>`)}</div>`; })}
    ${editando && html`<${FormProduto} api=${api} loja=${loja} categorias=${cat.categorias} inicial=${editando} aoFechar=${() => setEditando(null)} />`}`;
}

function GerirCategorias({ api, loja, categorias }) {
  const [nova, setNova] = useState('');
  const [renomear, setRenomear] = useState(null);
  const [apagar, setApagar] = useState(null);
  const existentes = new Set(categorias.map((c) => normalizarNome(c.nome)));
  const sugestoes = CATEGORIAS_SUGERIDAS.filter((s) => !existentes.has(normalizarNome(s)));
  const criar = (nome) => tentar(async () => { await api.salvarCategoria({ loja_id: loja.id, nome }); setNova(''); }, `Categoria "${nome.trim()}" pronta`);
  return html`<section class="caixa gerir-categorias">
    <h3>Categorias de ${loja.nome}</h3>
    <p class="dica">Estas categorias valem só para esta loja. Outra loja organiza o catálogo do jeito dela. Nomes repetidos (maiúsculas, acentos ou espaços diferentes) não são duplicados.</p>
    <form class="linha" onSubmit=${(e) => { e.preventDefault(); if (nova.trim()) criar(nova); }}>
      <input value=${nova} maxlength="40" onInput=${(e) => setNova(e.target.value)} placeholder="Nova categoria, ex.: Energéticos" aria-label="Nova categoria" />
      <button class="pri" type="submit" disabled=${!nova.trim()}>Criar</button></form>
    ${sugestoes.length > 0 && html`<div class="chips sugestoes"><span class="meta">Sugestões:</span>${sugestoes.map((s) => html`<button type="button" onClick=${() => criar(s)}>+ ${s}</button>`)}</div>`}
    <ul class="lista-categorias">${categorias.map((c, i) => html`<li class=${c.ativa === false ? 'inativa' : ''}>
      <span class="ordem"><button class="icone" disabled=${i === 0} onClick=${() => tentar(() => api.moverCategoria(c.id, -1))} title="Subir" aria-label="Subir">▲</button>
        <button class="icone" disabled=${i === categorias.length - 1} onClick=${() => tentar(() => api.moverCategoria(c.id, 1))} title="Descer" aria-label="Descer">▼</button></span>
      <strong>${c.nome}</strong><span class="meta">${c.produtos} produto(s)</span>
      <label class="interruptor pequeno"><input type="checkbox" checked=${c.ativa !== false} onChange=${(e) => tentar(() => api.alternarCategoria(c.id, e.target.checked), e.target.checked ? 'Categoria visível para clientes' : 'Categoria oculta para clientes')} />${c.ativa !== false ? 'ativa' : 'inativa'}</label>
      <button class="link" onClick=${() => setRenomear({ id: c.id, nome: c.nome })}>Renomear</button>
      <button class="link vermelho" onClick=${() => setApagar(c)}>Excluir</button></li>`)}</ul>
    ${renomear && html`<${Modal} titulo="Renomear categoria" aoFechar=${() => setRenomear(null)}>
      <label>Nome<input value=${renomear.nome} maxlength="40" onInput=${(e) => setRenomear({ ...renomear, nome: e.target.value })} /></label>
      <button class="pri largo" onClick=${() => tentar(async () => { await api.salvarCategoria({ id: renomear.id, loja_id: loja.id, nome: renomear.nome }); setRenomear(null); }, 'Categoria renomeada')}>Salvar</button><//>`}
    ${apagar && html`<${ApagarCategoria} api=${api} c=${apagar} outras=${categorias.filter((x) => x.id !== apagar.id)} fechar=${() => setApagar(null)} />`}
  </section>`;
}

function ApagarCategoria({ api, c, outras, fechar }) {
  const [destino, setDestino] = useState(outras[0]?.id || '');
  return html`<${Modal} titulo=${'Excluir "' + c.nome + '"'} aoFechar=${fechar}>
    ${c.produtos ? html`<p>Esta categoria tem <b>${c.produtos} produto(s)</b>. Escolha para onde eles vão antes de excluir.</p>
        ${outras.length ? html`<label>Transferir produtos para<select value=${destino} onChange=${(e) => setDestino(e.target.value)}>${outras.map((o) => html`<option value=${o.id}>${o.nome}</option>`)}</select></label>`
          : html`<p class="vermelho">Crie outra categoria primeiro para receber os produtos.</p>`}`
      : html`<p>Nenhum produto está nesta categoria.</p>`}
    <button class="perigo largo" disabled=${c.produtos && !outras.length} onClick=${() => tentar(async () => { const n = await api.apagarCategoria(c.id, destino); fechar(); return n; }, 'Categoria excluída')}>Excluir categoria</button>
  <//>`;
}

function FormProduto({ api, loja, categorias, inicial, aoFechar }) {
  const [p, setP] = useState({ ...inicial, imagens: [...(inicial.imagens || [])], variacoes: (inicial.variacoes || []).map((v) => ({ ...v })) });
  const [criandoCat, setCriandoCat] = useState(!categorias.length);
  const [subindo, setSubindo] = useState(false);
  const campo = (k) => (e) => setP({ ...p, [k]: e.target.value });
  const subir = async (e) => {
    const arquivos = [...e.target.files].slice(0, 5 - p.imagens.length);
    setSubindo(true);
    const novas = [];
    for (const a of arquivos) { const blob = await comprimirImagem(a); const path = await tentar(() => api.subirFoto(loja.id, blob)); if (path) novas.push(path); }
    setP((x) => ({ ...x, imagens: [...x.imagens, ...novas] })); setSubindo(false); e.target.value = '';
  };
  const mover = (i, d) => { const f = [...p.imagens]; [f[i], f[i + d]] = [f[i + d], f[i]]; setP({ ...p, imagens: f }); };
  const variacao = (i, k, v) => setP({ ...p, variacoes: p.variacoes.map((x, j) => (j === i ? { ...x, [k]: v } : x)) });
  const existentes = new Set(categorias.map((c) => normalizarNome(c.nome)));
  const salvar = async () => {
    const dados = { ...p, nova_categoria: criandoCat ? p.nova_categoria : '', categoria_id: criandoCat ? null : p.categoria_id };
    if (await tentar(async () => { await api.salvarProduto(dados); return true; }, 'Produto salvo')) aoFechar();
  };
  return html`<${Modal} titulo=${p.id ? 'Editar produto' : 'Novo produto'} aoFechar=${aoFechar} largo>
    <div class="form-grade">
      <label>Nome<input value=${p.nome} onInput=${campo('nome')} /></label>
      ${criandoCat ? html`<label>Nova categoria<input value=${p.nova_categoria || ''} maxlength="40" list="sugestoes-cat" onInput=${campo('nova_categoria')} placeholder="Ex.: Energéticos" />
          <datalist id="sugestoes-cat">${CATEGORIAS_SUGERIDAS.filter((s) => !existentes.has(normalizarNome(s))).map((s) => html`<option value=${s} />`)}</datalist>
          ${categorias.length > 0 && html`<button type="button" class="link" onClick=${() => setCriandoCat(false)}>escolher uma existente</button>`}</label>`
        : html`<label>Categoria<select value=${p.categoria_id} onChange=${(e) => (e.target.value === '__nova' ? setCriandoCat(true) : setP({ ...p, categoria_id: e.target.value }))}>
          ${categorias.map((c) => html`<option value=${c.id}>${c.nome}${c.ativa === false ? ' (oculta)' : ''}</option>`)}<option value="__nova">+ Criar nova categoria</option></select></label>`}
      <label>Preço de venda (R$)<input type="number" step="0.01" min="0" value=${p.preco} onInput=${campo('preco')} /></label>
      <label>Preço promocional (opcional)<input type="number" step="0.01" min="0" value=${p.preco_promocional || ''} onInput=${campo('preco_promocional')} /></label>
      <label>Peso aproximado (kg)<input type="number" step="0.1" min="0" value=${p.peso_kg} onInput=${campo('peso_kg')} /></label>
      <label>Estoque (vazio = sem controle)<input type="number" min="0" value=${p.estoque ?? ''} onInput=${campo('estoque')} /></label>
      <label>Restrição<select value=${p.restricao || ''} onChange=${campo('restricao')}>
        <option value="">Nenhuma</option>${Object.entries(RESTRICOES).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
      <label class="interruptor"><input type="checkbox" checked=${p.disponivel !== false} onChange=${(e) => setP({ ...p, disponivel: e.target.checked })} />${p.disponivel !== false ? 'Produto ativo (aparece para clientes)' : 'Produto inativo'}</label>
      <label class="span2">Descrição<textarea value=${p.descricao || ''} onInput=${campo('descricao')}></textarea></label>
    </div>
    <p class="dica">O peso define quais modalidades podem levar o pedido (a pé e bicicleta para itens leves, moto e carro para cargas maiores).</p>
    <h4>Opções (tamanho, sabor, volume) — opcional</h4>
    <p class="dica">Com opções, o cliente escolhe uma e paga o preço dela. Ex.: 269 ml R$ 8,00 · 473 ml R$ 12,00.</p>
    ${p.variacoes.map((v, i) => html`<div class="linha variacao">
      <input value=${v.nome} placeholder="Nome da opção" onInput=${(e) => variacao(i, 'nome', e.target.value)} aria-label="Nome da opção" />
      <input type="number" step="0.01" min="0" value=${v.preco} placeholder="Preço" onInput=${(e) => variacao(i, 'preco', e.target.value)} aria-label="Preço da opção" />
      <button class="icone" onClick=${() => setP({ ...p, variacoes: p.variacoes.filter((_, j) => j !== i) })} title="Remover opção">🗑</button></div>`)}
    <div class="acoes inicio"><button class="sec pequeno" onClick=${() => setP({ ...p, variacoes: [...p.variacoes, { nome: '', preco: '' }] })}>+ Adicionar opção</button></div>
    <h4>Fotos (${p.imagens.length}/5) — a primeira é a capa</h4>
    <div class="fotos-edicao">
      ${p.imagens.map((f, i) => html`<figure><img src=${api.urlFoto(f)} /><figcaption>
        ${i > 0 && html`<button class="icone" onClick=${() => mover(i, -1)} title="Mover para a esquerda">◀</button>`}
        <button class="icone" onClick=${() => setP({ ...p, imagens: p.imagens.filter((_, j) => j !== i) })} title="Remover">🗑</button>
        ${i < p.imagens.length - 1 && html`<button class="icone" onClick=${() => mover(i, 1)} title="Mover para a direita">▶</button>`}
      </figcaption></figure>`)}
      ${p.imagens.length < 5 && html`<label class="upload">${subindo ? 'Enviando…' : '+ Adicionar fotos'}<input type="file" accept="image/*" multiple onChange=${subir} disabled=${subindo} /></label>`}
    </div>
    <div class="acoes">
      ${p.id && html`<button class="perigo" onClick=${async () => { if (confirm('Excluir este produto?')) { await tentar(() => api.apagarProduto(p.id), 'Produto excluído'); aoFechar(); } }}>Excluir</button>`}
      <button class="pri" disabled=${subindo} onClick=${salvar}>Salvar produto</button>
    </div>
  <//>`;
}

// ---------- JÁ PAGO: a loja registra que recebeu direto (nunca aprova pagamento pelo app) ----------
function BotaoJaPago({ api, p }) {
  const [abrir, setAbrir] = useState(false);
  const [forma, setForma] = useState(p.metodo_pagamento);
  return html`<button class="sec pequeno ja-pago" onClick=${() => setAbrir(true)}>✓ JÁ PAGO</button>
    ${abrir && html`<${Modal} titulo=${'Confirmar pagamento do pedido #' + p.codigo} aoFechar=${() => setAbrir(false)}>
      <p>Valor: <b>${brl(p.total_cliente)}</b> · cliente ${p.cliente_nome}</p>
      <label>Como foi recebido?<select value=${forma} onChange=${(e) => setForma(e.target.value)}>
        ${['pix_loja', 'dinheiro_entrega', 'cartao_entrega'].map((m) => html`<option value=${m}>${METODOS[m]}</option>`)}</select></label>
      <p class="dica">Fica registrado com data, hora e seu nome no histórico do pedido. Use só depois de conferir o recebimento (extrato do Pix, dinheiro em mãos ou comprovante da maquininha).</p>
      <button class="pri largo" onClick=${() => tentar(async () => { await api.lojaConfirmarPagamento(p.id, forma); setAbrir(false); }, 'Pagamento registrado como JÁ PAGO')}>Confirmar recebimento</button>
    <//>`}`;
}

// ---------- cupons da loja + calculadora ----------
const CUPOM_VAZIO = { codigo: '', tipo: 'percentual', valor: 10, pedido_minimo: '', desconto_maximo: '', inicio: '', fim: '', limite_total: '', limite_por_cliente: '', custeio: 'loja', pct_loja: 50, ativo: true };

function Cupons({ api, loja, gestor }) {
  const [lista] = useDados(api, () => api.cupons(loja.id), [loja.id]);
  const [editando, setEditando] = useState(null);
  if (lista === undefined) return html`<div class="carregando">Carregando…</div>`;
  const hoje = new Date().toISOString().slice(0, 10);
  const situacao = (c) => (!c.ativo ? ['cinza', 'desativado'] : c.fim && hoje > c.fim ? ['vermelho', 'vencido'] : c.limite_total != null && c.usos >= c.limite_total ? ['vermelho', 'esgotado'] : c.inicio && hoje < c.inicio ? ['azul', 'agendado'] : ['verde', 'ativo']);
  return html`
    ${gestor && html`<div class="acoes barra-catalogo"><span class="meta">Cupons valem só em ${loja.nome}.</span><button class="pri" onClick=${() => setEditando({ ...CUPOM_VAZIO, loja_id: loja.id })}>+ Novo cupom</button></div>`}
    ${!lista.length && html`<${Vazio} icone="🎟️" titulo="Nenhum cupom ainda">Crie um cupom como VIZIN10, PRIMEIRACOMPRA ou FRETEGRATIS.<//>`}
    <div class="lista-cupons">${lista.map((c) => { const [cor, txt] = situacao(c); return html`<article class="card-cupom">
      <header><strong class="codigo-cupom">${c.codigo}</strong><span class=${'selo ' + cor}>${txt}</span></header>
      <p>${c.tipo === 'percentual' ? `${c.valor}% de desconto` : c.tipo === 'fixo' ? `${brl(c.valor)} de desconto` : 'Entrega grátis'}${c.desconto_maximo ? ` · até ${brl(c.desconto_maximo)}` : ''}${c.pedido_minimo ? ` · pedido mínimo ${brl(c.pedido_minimo)}` : ''}</p>
      <span class="meta">${c.inicio || c.fim ? `Validade: ${c.inicio ? new Date(c.inicio + 'T12:00').toLocaleDateString('pt-BR') : 'já'} até ${c.fim ? new Date(c.fim + 'T12:00').toLocaleDateString('pt-BR') : 'sem fim'}` : 'Sem prazo'} · usos ${c.usos}${c.limite_total != null ? '/' + c.limite_total : ''}${c.limite_por_cliente != null ? ` · ${c.limite_por_cliente} por cliente` : ''} · custo: ${CUSTEIO_CUPOM[c.custeio]}${c.custeio === 'dividido' ? ` (${c.pct_loja}% loja)` : ''}</span>
      <dl class="mini-stats"><div><dt>Pedidos</dt><dd>${c.pedidos}</dd></div><div><dt>Entregues</dt><dd>${c.entregues}</dd></div><div><dt>Desconto dado</dt><dd>${brl(c.desconto_concedido)}</dd></div><div><dt>Vendas</dt><dd>${brl(c.vendas)}</dd></div></dl>
      ${gestor && html`<div class="acoes"><label class="interruptor pequeno"><input type="checkbox" checked=${c.ativo} onChange=${(e) => tentar(() => api.alternarCupom(c.id, e.target.checked))} />${c.ativo ? 'ativo' : 'desativado'}</label>
        <button class="sec pequeno" onClick=${() => setEditando({ ...CUPOM_VAZIO, ...c, pedido_minimo: c.pedido_minimo || '', desconto_maximo: c.desconto_maximo ?? '', limite_total: c.limite_total ?? '', limite_por_cliente: c.limite_por_cliente ?? '', inicio: c.inicio || '', fim: c.fim || '' })}>Editar</button></div>`}
    </article>`; })}</div>
    <${Calculadora} loja=${loja} />
    ${editando && html`<${FormCupom} api=${api} loja=${loja} inicial=${editando} fechar=${() => setEditando(null)} />`}`;
}

function FormCupom({ api, loja, inicial, fechar }) {
  const [c, setC] = useState(inicial);
  const campo = (k) => (e) => setC({ ...c, [k]: e.target.value });
  const num = (k) => (e) => setC({ ...c, [k]: e.target.value === '' ? '' : +e.target.value });
  return html`<${Modal} titulo=${c.id ? 'Editar cupom' : 'Novo cupom'} aoFechar=${fechar} largo>
    <div class="form-grade">
      <label>Código<input value=${c.codigo} onInput=${(e) => setC({ ...c, codigo: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} placeholder="VIZIN10" maxlength="20" /></label>
      <label>Tipo<select value=${c.tipo} onChange=${campo('tipo')}>${Object.entries(TIPOS_CUPOM).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
      ${c.tipo !== 'frete_gratis' && html`<label>${c.tipo === 'percentual' ? 'Desconto (%)' : 'Desconto (R$)'}<input type="number" min="0" step="0.01" value=${c.valor} onInput=${num('valor')} /></label>`}
      ${c.tipo === 'percentual' && html`<label>Desconto máximo (R$, opcional)<input type="number" min="0" step="0.01" value=${c.desconto_maximo} onInput=${num('desconto_maximo')} /></label>`}
      <label>Pedido mínimo (R$, opcional)<input type="number" min="0" step="0.01" value=${c.pedido_minimo} onInput=${num('pedido_minimo')} /></label>
      <label>Começa em (opcional)<input type="date" value=${c.inicio} onInput=${campo('inicio')} /></label>
      <label>Termina em (opcional)<input type="date" value=${c.fim} onInput=${campo('fim')} /></label>
      <label>Limite total de usos (opcional)<input type="number" min="1" value=${c.limite_total} onInput=${num('limite_total')} /></label>
      <label>Limite por cliente (opcional)<input type="number" min="1" value=${c.limite_por_cliente} onInput=${num('limite_por_cliente')} /></label>
      <label>Quem paga o desconto<select value=${c.custeio} onChange=${campo('custeio')}>${Object.entries(CUSTEIO_CUPOM).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
      ${c.custeio === 'dividido' && html`<label>Parte da loja (%)<input type="number" min="0" max="100" value=${c.pct_loja} onInput=${num('pct_loja')} /></label>`}
    </div>
    <p class="dica">O cupom é conferido de novo pelo sistema na hora do pedido (validade, limite, pedido mínimo). A comissão do VIZIN é calculada sobre o valor já com o desconto que a loja bancou: não há desconto nem comissão em dobro. Desconto bancado pelo VIZIN depende de acordo comercial.</p>
    <div class="acoes"><button class="pri" onClick=${() => tentar(async () => { await api.salvarCupom({ ...c, loja_id: loja.id }); fechar(); }, 'Cupom salvo')}>Salvar cupom</button></div>
  <//>`;
}

// calculadora: simula o cupom num pedido e mostra o que o cliente vê e quem banca
function Calculadora({ loja }) {
  const [v, setV] = useState({ valor: 50, pct: 10, fixo: 0, taxa: 6, minimo: 0, maximo: 15, custeio: 'loja', pct_loja: 50, comissao: 8 });
  const n = (k) => (e) => setV({ ...v, [k]: e.target.value === '' ? 0 : +e.target.value });
  const cupom = { ativo: true, codigo: 'SIMULACAO', tipo: v.pct > 0 ? 'percentual' : v.fixo > 0 ? 'fixo' : 'frete_gratis', valor: v.pct > 0 ? v.pct : v.fixo, pedido_minimo: v.minimo, desconto_maximo: v.maximo || null, custeio: v.custeio, pct_loja: v.pct_loja };
  const r = aplicarCupom(cupom, { subtotal: v.valor, taxaCliente: v.taxa });
  const desc = r.ok ? r.desconto_total : 0;
  const total = Math.max(0, v.valor + v.taxa - desc);
  const descLojaProdutos = r.ok ? r.desconto_produtos * (v.custeio === 'loja' ? 1 : v.custeio === 'plataforma' ? 0 : v.pct_loja / 100) : 0;
  const baseComissao = v.valor - descLojaProdutos;
  const comissao = baseComissao * (v.comissao / 100);
  const recebeLoja = v.valor - (r.ok ? r.custo_loja : 0) - comissao;   // entrega paga pelo cliente vai para o entregador; desconto bancado pela loja sai da parte dela
  return html`<section class="caixa calculadora">
    <h3>Calculadora de desconto</h3>
    <p class="dica">Teste um cupom antes de criar. Use percentual OU valor fixo (deixe os dois em 0 para simular frete grátis).</p>
    <div class="form-grade">
      <label>Valor dos produtos (R$)<input type="number" min="0" step="0.01" value=${v.valor} onInput=${n('valor')} /></label>
      <label>Desconto (%)<input type="number" min="0" max="100" value=${v.pct} onInput=${n('pct')} /></label>
      <label>Desconto fixo (R$)<input type="number" min="0" step="0.01" value=${v.fixo} onInput=${n('fixo')} disabled=${v.pct > 0} /></label>
      <label>Taxa de entrega (R$)<input type="number" min="0" step="0.01" value=${v.taxa} onInput=${n('taxa')} /></label>
      <label>Pedido mínimo (R$)<input type="number" min="0" step="0.01" value=${v.minimo} onInput=${n('minimo')} /></label>
      <label>Desconto máximo (R$)<input type="number" min="0" step="0.01" value=${v.maximo} onInput=${n('maximo')} /></label>
      <label>Quem paga<select value=${v.custeio} onChange=${(e) => setV({ ...v, custeio: e.target.value })}>${Object.entries(CUSTEIO_CUPOM).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
      ${v.custeio === 'dividido' && html`<label>Parte da loja (%)<input type="number" min="0" max="100" value=${v.pct_loja} onInput=${n('pct_loja')} /></label>`}
      <label>Comissão VIZIN (%)<input type="number" min="0" max="30" step="0.5" value=${v.comissao} onInput=${n('comissao')} /></label>
    </div>
    ${!r.ok ? html`<p class="vermelho">${r.motivo}</p>` : html`<div class="calc-resultado">
      <dl class="resumo">
        <dt>Desconto nos produtos</dt><dd>−${brl(r.desconto_produtos)}</dd>
        <dt>Desconto na entrega</dt><dd>−${brl(r.desconto_entrega)}</dd>
        <dt>Desconto total</dt><dd class="verde">−${brl(desc)}</dd>
        <dt>Cliente paga</dt><dd><b>${brl(total)}</b></dd>
        <dt>Desconto bancado pela loja</dt><dd>${brl(r.custo_loja)}</dd>
        <dt>Desconto bancado pelo VIZIN</dt><dd>${brl(r.custo_plataforma)}</dd>
        <dt>Comissão VIZIN (sobre ${brl(baseComissao)})</dt><dd>${brl(comissao)}</dd>
        <dt class="total">Loja recebe pelos produtos</dt><dd class="total">${brl(recebeLoja)}</dd>
      </dl>
      <div class="previa-cliente"><span class="meta">Como o cliente vê</span>
        <p><s>${brl(v.valor + v.taxa)}</s> <b class="promo">${brl(total)}</b></p>
        <span class="selo verde">${cupom.tipo === 'percentual' ? `${v.pct}% OFF` : cupom.tipo === 'fixo' ? `${brl(v.fixo)} OFF` : 'FRETE GRÁTIS'}</span>
        <p class="dica">Economia de ${brl(desc)} em ${loja.nome}${v.minimo ? ` · pedidos a partir de ${brl(v.minimo)}` : ''}</p></div>
    </div>`}
  </section>`;
}

// ---------- maquininhas físicas ----------
const STATUS_MAQ = { disponivel: ['verde', 'Disponível na loja'], com_entregador: ['azul', 'Com entregador'], indisponivel: ['amarelo', 'Indisponível'], bloqueada: ['vermelho', 'Bloqueada'] };
const ACAO_MAQ = { cadastro: 'Cadastro', retirada: 'Retirada', devolucao: 'Devolução', ocorrencia: 'Ocorrência', bloquear: 'Bloqueio', indisponivel: 'Marcada indisponível', desbloquear: 'Liberada' };

function Maquininhas({ api, loja, gestor }) {
  const [lista] = useDados(api, () => api.maquininhas(loja.id), [loja.id]);
  const [ents] = useDados(api, () => api.entregadoresDaZona(loja.id), [loja.id]);
  const [nova, setNova] = useState(null);
  const [acao, setAcao] = useState(null);   // { m, tipo }
  const [hist, setHist] = useState(null);
  if (lista === undefined) return html`<div class="carregando">Carregando…</div>`;
  return html`
    <p class="faixa-info">Controle de quem está com cada maquininha física. O VIZIN não detecta pagamentos feitos na maquininha: a confirmação é sempre pelo botão JÁ PAGO, depois de conferir o comprovante.</p>
    ${gestor && html`<div class="acoes barra-catalogo"><span></span><button class="pri" onClick=${() => setNova({ loja_id: loja.id, identificacao: '', serial: '' })}>+ Cadastrar maquininha</button></div>`}
    ${!lista.length && html`<${Vazio} icone="💳" titulo="Nenhuma maquininha cadastrada" />`}
    <div class="lista-cupons">${lista.map((m) => { const [cor, txt] = STATUS_MAQ[m.status]; return html`<article class="card-cupom">
      <header><strong>💳 ${m.identificacao}</strong><span class=${'selo ' + cor}>${txt}</span></header>
      <span class="meta">${m.serial ? 'Série ' + m.serial + ' · ' : ''}${m.entregador_nome ? 'Com ' + m.entregador_nome : 'Na loja'} · última movimentação ${new Date(m.historico.at(-1).em).toLocaleString('pt-BR')}</span>
      <div class="acoes">
        ${m.status === 'disponivel' && html`<button class="sec pequeno" onClick=${() => setAcao({ m, tipo: 'retirada' })}>Registrar retirada</button>`}
        ${m.status === 'com_entregador' && html`<button class="pri pequeno" onClick=${() => tentar(() => api.movimentarMaquininha(m.id, 'devolucao'), 'Devolução registrada')}>Registrar devolução</button>`}
        <button class="sec pequeno" onClick=${() => setAcao({ m, tipo: 'ocorrencia' })}>Ocorrência</button>
        ${gestor && m.status !== 'bloqueada' && m.status !== 'com_entregador' && html`<button class="link vermelho" onClick=${() => tentar(() => api.movimentarMaquininha(m.id, 'bloquear'), 'Maquininha bloqueada')}>Bloquear</button>`}
        ${gestor && m.status === 'disponivel' && html`<button class="link" onClick=${() => tentar(() => api.movimentarMaquininha(m.id, 'indisponivel'), 'Marcada como indisponível')}>Indisponível</button>`}
        ${gestor && ['bloqueada', 'indisponivel'].includes(m.status) && html`<button class="link" onClick=${() => tentar(() => api.movimentarMaquininha(m.id, 'desbloquear'), 'Maquininha liberada')}>Liberar</button>`}
        <button class="link" onClick=${() => setHist(m)}>Histórico (${m.historico.length})</button>
      </div></article>`; })}</div>
    ${nova && html`<${Modal} titulo="Cadastrar maquininha" aoFechar=${() => setNova(null)}>
      <label>Identificação<input value=${nova.identificacao} onInput=${(e) => setNova({ ...nova, identificacao: e.target.value })} placeholder="Maquininha 02" /></label>
      <label>Número de série (opcional)<input value=${nova.serial} onInput=${(e) => setNova({ ...nova, serial: e.target.value })} /></label>
      <button class="pri largo" onClick=${() => tentar(async () => { await api.salvarMaquininha(nova); setNova(null); }, 'Maquininha cadastrada')}>Salvar</button><//>`}
    ${acao && html`<${AcaoMaquininha} api=${api} acao=${acao} ents=${ents || []} fechar=${() => setAcao(null)} />`}
    ${hist && html`<${Modal} titulo=${'Histórico · ' + hist.identificacao} aoFechar=${() => setHist(null)}>
      <ol class="linha-tempo">${[...hist.historico].reverse().map((h) => html`<li><b>${ACAO_MAQ[h.acao] || h.acao}</b>${h.entregador ? ` · ${h.entregador}` : ''}${h.obs ? ` · ${h.obs}` : ''}<span class="meta"> ${new Date(h.em).toLocaleString('pt-BR')} · por ${h.por}</span></li>`)}</ol><//>`}`;
}

function AcaoMaquininha({ api, acao, ents, fechar }) {
  const [ent, setEnt] = useState(ents[0]?.id || '');
  const [obs, setObs] = useState('');
  const retirada = acao.tipo === 'retirada';
  return html`<${Modal} titulo=${(retirada ? 'Retirada · ' : 'Ocorrência · ') + acao.m.identificacao} aoFechar=${fechar}>
    ${retirada ? html`<label>Entregador que está levando<select value=${ent} onChange=${(e) => setEnt(e.target.value)}>${ents.map((e) => html`<option value=${e.id}>${e.nome} · ${NOME_MODALIDADE[e.modalidade]}</option>`)}</select></label>`
      : html`<label>O que aconteceu?<textarea value=${obs} onInput=${(e) => setObs(e.target.value)} placeholder="Tela quebrada, sem bateria, perdida…" /></label>`}
    ${retirada && !ents.length && html`<p class="vermelho">Nenhum entregador aprovado nesta zona.</p>`}
    <button class="pri largo" onClick=${() => tentar(async () => { await api.movimentarMaquininha(acao.m.id, acao.tipo, { entregadorId: ent, obs }); fechar(); }, 'Registrado')}>Registrar</button>
  <//>`;
}

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function FormLoja({ api, loja, organizacaoId, aoSalvar }) {
  const zonas = api.zonas();
  const base = { organizacao_id: organizacaoId, nome: '', categoria: 'distribuidora', descricao: '', telefone: '', endereco: '', local: null, raio_atendimento_km: 5,
    horarios: {}, tempo_preparo_padrao_min: 15, pedido_minimo: 0, metodos_pagamento: ['pix_loja'], chave_pix: '', quem_paga_entrega: 'cliente', entrega_propria: 'quando_necessario' };
  const [d, setD] = useState(loja ? { ...loja } : base);
  useEffect(() => { setD(loja ? { ...loja } : base); }, [loja?.id]);
  const campo = (k, num) => (e) => setD({ ...d, [k]: num ? Number(e.target.value) : e.target.value });
  const alternarMetodo = (m) => setD({ ...d, metodos_pagamento: d.metodos_pagamento.includes(m) ? d.metodos_pagamento.filter((x) => x !== m) : [...d.metodos_pagamento, m] });
  const horario = (dia, i, v) => { const h = { ...d.horarios }; const f = h[dia] || ['08:00', '18:00']; f[i] = v; h[dia] = [...f]; setD({ ...d, horarios: h }); };
  const subirImagem = (k) => async (e) => {
    const a = e.target.files[0]; if (!a) return;
    const blob = await comprimirImagem(a, k === 'logo_path' ? 400 : 1400);
    const path = await tentar(() => api.subirFoto(loja.id, blob));
    if (path) { await tentar(() => api.salvarLoja({ ...d, [k]: path }), 'Imagem atualizada'); setD((x) => ({ ...x, [k]: path })); }
  };
  return html`<div class="form-loja">
    ${loja && html`<div class="imagens-loja">
      <label class="upload capa">${d.capa_path ? html`<img src=${api.urlFoto(d.capa_path)} />` : 'Foto de capa'}<input type="file" accept="image/*" onChange=${subirImagem('capa_path')} /></label>
      <label class="upload logo">${d.logo_path ? html`<img src=${api.urlFoto(d.logo_path)} />` : 'Logo'}<input type="file" accept="image/*" onChange=${subirImagem('logo_path')} /></label>
    </div>`}
    <div class="form-grade">
      <label>Nome da loja<input value=${d.nome} onInput=${campo('nome')} /></label>
      <label>Categoria<select value=${d.categoria} onChange=${campo('categoria')}>${CATEGORIAS.map((c) => html`<option value=${c}>${EMOJI_CATEGORIA[c]} ${c}</option>`)}</select></label>
      <label>Telefone / WhatsApp<input value=${d.telefone} onInput=${campo('telefone')} /></label>
      <label>Endereço<input value=${d.endereco} onInput=${campo('endereco')} /></label>
      <label class="span2">Descrição curta<input value=${d.descricao} onInput=${campo('descricao')} /></label>
      <label>Tempo de preparo padrão (min)<input type="number" min="1" value=${d.tempo_preparo_padrao_min} onInput=${campo('tempo_preparo_padrao_min', true)} /></label>
      <label>Pedido mínimo (R$)<input type="number" min="0" step="0.5" value=${d.pedido_minimo} onInput=${campo('pedido_minimo', true)} /></label>
      <label>Raio de atendimento (km)<input type="number" min="0.5" step="0.5" value=${d.raio_atendimento_km} onInput=${campo('raio_atendimento_km', true)} /></label>
      <label>Quem paga a entrega<select value=${d.quem_paga_entrega} onChange=${campo('quem_paga_entrega')}><option value="cliente">Cliente</option><option value="loja">A loja (entrega grátis para o cliente)</option></select></label>
      <label class="span2">Entregador próprio<select value=${d.entrega_propria} onChange=${campo('entrega_propria')}>
        <option value="nunca">Não tenho: sempre entregadores VIZIN</option>
        <option value="quando_necessario">Tenho: uso quando nenhum entregador VIZIN pode levar (gás, carga pesada)</option>
        <option value="sempre">Só entrego com minha equipe</option></select></label>
    </div>
    <h4>Formas de pagamento aceitas</h4>
    <div class="metodos">${['pix_loja', 'dinheiro_entrega', 'cartao_entrega'].map((m) => html`<label class=${d.metodos_pagamento.includes(m) ? 'on' : ''}><input type="checkbox" checked=${d.metodos_pagamento.includes(m)} onChange=${() => alternarMetodo(m)} />${METODOS[m]}</label>`)}</div>
    ${d.metodos_pagamento.includes('pix_loja') && html`<label>Chave Pix da loja<input value=${d.chave_pix} onInput=${campo('chave_pix')} /></label>`}
    ${d.metodos_pagamento.includes('cartao_entrega') && html`<p class="dica">Cartão na entrega exige maquininha com quem entrega (normalmente equipe própria).</p>`}
    <h4>Pagamento pelo app e entrega a pé</h4>
    <label class="interruptor"><input type="checkbox" checked=${d.aceita_pagamento_app !== false} onChange=${(e) => setD({ ...d, aceita_pagamento_app: e.target.checked })} />Aceitar pagamento pelo app <span class="selo amarelo">no beta: simulador TESTE</span></label>
    <label class="interruptor"><input type="checkbox" checked=${d.aceita_a_pe !== false} onChange=${(e) => setD({ ...d, aceita_a_pe: e.target.checked })} />Aceitar entrega a pé (só em pedidos pagos pelo app e dentro da distância a pé da zona)</label>
    <h4>Horário de funcionamento <span class="dica">(sem horário = vale só o botão abrir/fechar)</span></h4>
    <div class="horarios">${DIAS.map((n, i) => { const f = d.horarios[i]; return html`
      <label class="check"><input type="checkbox" checked=${!!f} onChange=${(e) => { const h = { ...d.horarios }; h[i] = e.target.checked ? ['08:00', '18:00'] : null; setD({ ...d, horarios: h }); }} />${n}</label>
      <input type="time" disabled=${!f} value=${f?.[0] || ''} onInput=${(e) => horario(i, 0, e.target.value)} />
      <input type="time" disabled=${!f} value=${f?.[1] || ''} onInput=${(e) => horario(i, 1, e.target.value)} />`; })}</div>
    <h4>Local da loja (toque no mapa)</h4>
    <${Mapa} centro=${d.local || zonas[0].centro} zoom=${14} aoClicar=${(local) => setD({ ...d, local })}
      poligonos=${zonas.map((z) => ({ pontos: z.area, cor: z.status === 'ativa' ? '#B8F34A' : '#5fa8d9' }))}
      marcadores=${d.local ? [{ ...d.local, icone: EMOJI_CATEGORIA[d.categoria] }] : []} circulos=${d.local ? [{ ...d.local, raioKm: d.raio_atendimento_km, cor: '#B8F34A' }] : []} />
    <button class="pri" onClick=${async () => { const l = await tentar(() => api.salvarLoja(d), loja ? 'Loja atualizada' : 'Loja cadastrada: aguardando aprovação do VIZIN'); if (l && aoSalvar) aoSalvar(l); }}>${loja ? 'Salvar alterações' : 'Cadastrar loja'}</button>
  </div>`;
}

function Repasses({ api, empresa, gestor }) {
  const [lista] = useDados(api, () => api.repassesEmpresa(empresa.id), [empresa.id]);
  if (lista === undefined) return html`<div class="carregando">Carregando…</div>`;
  const pend = lista.filter((r) => r.status === 'pendente');
  return html`
    <div class="cartoes-numeros pequenos">
      <div><small>A pagar</small><strong>${brl(pend.reduce((s, r) => s + r.valor, 0))}</strong><span>${pend.length} entrega(s)</span></div>
      <div><small>Pagos aguardando confirmação</small><strong>${lista.filter((r) => r.status === 'pago').length}</strong></div>
      <div><small>Confirmados</small><strong>${lista.filter((r) => r.status === 'confirmado').length}</strong></div>
    </div>
    <p class="dica">O VIZIN não guarda dinheiro: a loja paga o entregador por Pix e registra aqui. O entregador confirma o recebimento.</p>
    ${!lista.length ? html`<${Vazio} icone="💸" titulo="Nenhum repasse ainda" />` : html`<table class="tabela"><thead><tr><th>Pedido</th><th>Entregador</th><th>Status</th><th class="num">Valor</th><th></th></tr></thead><tbody>
      ${lista.map((r) => html`<tr><td>#${r.codigo}</td><td>${r.entregador_nome}</td><td>${r.status}</td><td class="num">${brl(r.valor)}</td>
        <td>${gestor && r.status === 'pendente' && html`<button class="sec pequeno" onClick=${() => tentar(() => api.repassePago(r.id), 'Pagamento registrado')}>Marcar como pago</button>`}</td></tr>`)}
    </tbody></table>`}`;
}

function Empresa({ api, empresa }) {
  const [novo, setNovo] = useState(''); const [papel, setPapel] = useState('atendente');
  const candidatos = api.modo === 'demo' ? api.usuariosDemo().filter((u) => !empresa.membros.some((m) => m.usuario_id === u.id)) : [];
  return html`<div class="grade-2">
    <div class="caixa">
      <h3>${empresa.nome}</h3>
      <span class="meta">Documento ${empresa.documento || '—'} · status ${empresa.status}</span>
      <dl class="resumo">
        <dt>Assinatura mensal</dt><dd>${brl(empresa.assinatura_mensal)}</dd>
        <dt>Comissão por pedido</dt><dd>${(empresa.comissao_pct * 100).toLocaleString('pt-BR')}%</dd>
        ${empresa.condicao_ate && html`<dt>Condição especial até</dt><dd>${new Date(empresa.condicao_ate).toLocaleDateString('pt-BR')}</dd>`}
      </dl>
      <p class="dica">Condições comerciais são definidas no contrato com o VIZIN.</p>
    </div>
    <div class="caixa mp-caixa">
      <h3>Recebimentos pelo app · Mercado Pago</h3>
      ${empresa.mp_conectado
        ? html`<p class="verde"><b>Conectado</b>${empresa.mp_conectado_em ? ' desde ' + new Date(empresa.mp_conectado_em).toLocaleDateString('pt-BR') : ''}${empresa.mp_conta_teste ? ' (conta de teste)' : ''}.</p>
          <p class="dica">Pix e cartão pagos no app caem direto na conta Mercado Pago da empresa. A parte do VIZIN sai sozinha na hora (split): ninguém segura o seu dinheiro. Pix custa ~0,99% pelo Mercado Pago.</p>
          ${['dono', 'gerente'].includes(empresa.papel) && html`<div class="acoes"><button class="sec pequeno" onClick=${() => confirm('Desconectar o Mercado Pago? O pagamento pelo app e a entrega a pé param até conectar de novo.') && tentar(() => api.desconectarMercadoPago(empresa.id), 'Mercado Pago desconectado')}>Desconectar</button></div>`}`
        : html`<p>Conecte a conta Mercado Pago da empresa para receber Pix e cartão pelo app. É o pagamento pelo app que libera a <b>entrega a pé</b>.</p>
          <ul class="mp-vantagens"><li>Dinheiro direto na sua conta, sem intermediário</li><li>Pix aprovado em segundos, sem conferir extrato</li><li>Pix ~0,99% · cartão ~4,98% (taxas do Mercado Pago)</li></ul>
          ${['dono', 'gerente'].includes(empresa.papel)
            ? html`<div class="acoes"><button class="pri" onClick=${() => tentar(() => api.conectarMercadoPago(empresa.id), api.modo === 'demo' ? 'Conectado (demonstração)' : null)}>Conectar Mercado Pago</button></div>
              ${api.modo === 'demo' && html`<p class="dica">Demonstração: na versão real abre a tela do Mercado Pago para a loja autorizar com o login dela.</p>`}`
            : html`<p class="dica">Peça ao dono ou gerente para conectar.</p>`}`}
    </div>
    <div class="caixa">
      <h3>Equipe</h3>
      <ul class="extrato">${empresa.membros.map((m) => html`<li><span>${m.nome}</span><span class="selo">${PAPEL[m.papel]}</span></li>`)}</ul>
      ${empresa.papel === 'dono' && html`<h4>Adicionar pessoa</h4>
        ${api.modo === 'demo' ? html`<select value=${novo} onChange=${(e) => setNovo(e.target.value)}><option value="">Escolha…</option>${candidatos.map((u) => html`<option value=${u.id}>${u.nome}</option>`)}</select>`
          : html`<input placeholder="E-mail da pessoa" value=${novo} onInput=${(e) => setNovo(e.target.value)} />`}
        <select value=${papel} onChange=${(e) => setPapel(e.target.value)}><option value="gerente">Gerente (catálogo, loja, repasses)</option><option value="atendente">Atendente (pedidos)</option></select>
        <button class="sec" disabled=${!novo} onClick=${() => tentar(async () => { await api.adicionarMembro(empresa.id, novo, papel); setNovo(''); }, 'Pessoa adicionada')}>Adicionar</button>`}
    </div>
  </div>`;
}
