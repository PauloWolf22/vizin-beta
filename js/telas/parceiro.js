// Área do parceiro: empresa (organização) → lojas → pedidos, catálogo, dados, equipe, repasses.
import { html, useState, useEffect, brl, km, hora, minutos, tentar, Modal, Foto, Vazio, Mapa, useDados, comprimirImagem, EMOJI_CATEGORIA, CATEGORIAS, LinhaTempo, useRelogio } from '../ui.js';
import { STATUS_PEDIDO, STATUS_ENTREGA, METODOS, RESTRICOES, NOME_MODALIDADE, ICONE_MODALIDADE, linkMaps } from '../regras.js';
import { RelatarProblema } from './cliente.js';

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
  const abas = [['pedidos', 'Pedidos'], ['catalogo', 'Catálogo'], ['repasses', 'Repasses a entregadores'], ...(gestor ? [['loja', 'Dados da loja']] : []), ['empresa', 'Empresa e equipe']];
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
        <td>${METODOS[p.metodo_pagamento]} · ${p.pagamento?.status}</td><td class="num">${brl(p.total_cliente)}</td>
        <td>${p.status === 'entregue' && p.pagamento?.status === 'pendente' && html`<button class="sec pequeno" onClick=${() => tentar(() => api.lojaConfirmarPagamento(p.id), 'Pagamento confirmado')}>Confirmar recebimento</button>`}</td></tr>`)}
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
    <span class="meta">${brl(p.total_cliente)} · ${METODOS[p.metodo_pagamento]} · pag. ${p.pagamento?.status}</span>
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
      ${p.pagamento?.status === 'pendente' && p.metodo_pagamento === 'pix_loja' && !['cancelado', 'recusado'].includes(p.status) && html`<button class="link" onClick=${() => tentar(() => api.lojaConfirmarPagamento(p.id), 'Pix confirmado')}>Pix recebido</button>`}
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

function Catalogo({ api, loja, gestor }) {
  const [cat] = useDados(api, () => api.catalogo(loja.id, { todos: true }), [loja.id]);
  const [editando, setEditando] = useState(null);
  const [novaCat, setNovaCat] = useState('');
  if (!cat) return html`<div class="carregando">Carregando…</div>`;
  return html`
    ${gestor && html`<div class="acoes" style="justify-content:space-between;margin-bottom:1rem">
      <div class="linha"><input style="width:240px" placeholder="Nova categoria" value=${novaCat} onInput=${(e) => setNovaCat(e.target.value)} />
        <button class="sec" onClick=${() => tentar(async () => { await api.salvarCategoria({ loja_id: loja.id, nome: novaCat }); setNovaCat(''); }, 'Categoria criada')}>Adicionar</button></div>
      <button class="pri" disabled=${!cat.categorias.length} onClick=${() => setEditando({ loja_id: loja.id, categoria_id: cat.categorias[0]?.id, nome: '', descricao: '', preco: '', peso_kg: 1, restricao: '', imagens: [], estoque: '' })}>+ Novo produto</button>
    </div>`}
    ${!cat.produtos.length && html`<${Vazio} icone="📦" titulo="Catálogo vazio">Crie uma categoria e cadastre seus produtos com fotos.<//>`}
    ${cat.categorias.map((c) => { const ps = cat.produtos.filter((p) => p.categoria_id === c.id); return html`<h4>${c.nome} (${ps.length})</h4><div class="tabela-produtos">
      ${ps.map((p) => html`<div class=${'linha-produto' + (p.disponivel ? '' : ' inativo')}>
        <${Foto} src=${api.urlFoto(p.imagens[0])} emoji=${EMOJI_CATEGORIA[loja.categoria]} classe="mini" />
        <div><strong>${p.nome}</strong><span class="meta">${brl(p.preco_promocional || p.preco)} · ${p.peso_kg} kg${p.estoque != null ? ` · estoque ${p.estoque}` : ''}${p.restricao ? ' · ' + RESTRICOES[p.restricao] : ''} · ${p.imagens.length} foto(s)</span></div>
        ${gestor ? html`<label class="interruptor pequeno"><input type="checkbox" checked=${p.disponivel} onChange=${(e) => tentar(() => api.salvarProduto({ ...p, disponivel: e.target.checked }))} />${p.disponivel ? 'disponível' : 'esgotado'}</label>` : html`<span></span>`}
        ${gestor ? html`<button class="sec pequeno" onClick=${() => setEditando(p)}>Editar</button>` : html`<span></span>`}<span></span>
      </div>`)}</div>`; })}
    ${editando && html`<${FormProduto} api=${api} loja=${loja} categorias=${cat.categorias} inicial=${editando} aoFechar=${() => setEditando(null)} />`}`;
}

function FormProduto({ api, loja, categorias, inicial, aoFechar }) {
  const [p, setP] = useState({ ...inicial, imagens: [...(inicial.imagens || [])] });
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
  return html`<${Modal} titulo=${p.id ? 'Editar produto' : 'Novo produto'} aoFechar=${aoFechar} largo>
    <div class="form-grade">
      <label>Nome<input value=${p.nome} onInput=${campo('nome')} /></label>
      <label>Categoria<select value=${p.categoria_id} onChange=${campo('categoria_id')}>${categorias.map((c) => html`<option value=${c.id}>${c.nome}</option>`)}</select></label>
      <label>Preço (R$)<input type="number" step="0.01" min="0" value=${p.preco} onInput=${campo('preco')} /></label>
      <label>Preço promocional (opcional)<input type="number" step="0.01" min="0" value=${p.preco_promocional || ''} onInput=${campo('preco_promocional')} /></label>
      <label>Peso aproximado (kg)<input type="number" step="0.1" min="0" value=${p.peso_kg} onInput=${campo('peso_kg')} /></label>
      <label>Estoque (vazio = sem controle)<input type="number" min="0" value=${p.estoque ?? ''} onInput=${campo('estoque')} /></label>
      <label class="span2">Restrição<select value=${p.restricao || ''} onChange=${campo('restricao')}>
        <option value="">Nenhuma</option>${Object.entries(RESTRICOES).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
      <label class="span2">Descrição<textarea value=${p.descricao || ''} onInput=${campo('descricao')}></textarea></label>
    </div>
    <p class="dica">O peso define quais modalidades podem levar o pedido (bicicleta até 8 kg, elétrica 12 kg, moto 25 kg, carro 120 kg).</p>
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
      <button class="pri" disabled=${subindo} onClick=${async () => { if (await tentar(async () => { await api.salvarProduto(p); return true; }, 'Produto salvo')) aoFechar(); }}>Salvar produto</button>
    </div>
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
