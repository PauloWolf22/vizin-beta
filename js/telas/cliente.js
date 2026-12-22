import { html, useState, useEffect, useMemo, brl, km, hora, tentar, aviso, Modal, Foto, Vazio, Mapa, useDados, EMOJI_CATEGORIA, LinhaTempo } from '../ui.js';
import { STATUS_PEDIDO, STATUS_ENTREGA, METODOS, OCORRENCIAS, NOME_MODALIDADE, ICONE_MODALIDADE, RESTRICOES } from '../regras.js';

export function TelaCliente({ api, usuario }) {
  const [aba, setAba] = useState('lojas');
  const [lojaId, setLojaId] = useState(null);
  const [editarEnd, setEditarEnd] = useState(!usuario.local);
  const zona = api.zonaDoPonto(usuario.local);
  return html`
    <div class="barra-endereco">📍 <strong>${usuario.endereco || 'Defina seu endereço'}</strong>
      ${zona ? html`<span class="selo verde">${zona.nome}</span>` : usuario.local && html`<span class="selo vermelho">fora da área atendida</span>`}
      <button class="link" onClick=${() => setEditarEnd(true)}>alterar</button></div>
    <nav class="sub-abas">
      <button class=${aba === 'lojas' ? 'on' : ''} onClick=${() => { setAba('lojas'); setLojaId(null); }}>Lojas</button>
      <button class=${aba === 'pedidos' ? 'on' : ''} onClick=${() => setAba('pedidos')}>Meus pedidos</button>
    </nav>
    ${aba === 'lojas' && !lojaId && html`<${Vitrine} api=${api} abrir=${setLojaId} />`}
    ${aba === 'lojas' && lojaId && html`<${PaginaLoja} api=${api} id=${lojaId} voltar=${() => setLojaId(null)} aoPedir=${() => { setLojaId(null); setAba('pedidos'); }} />`}
    ${aba === 'pedidos' && html`<${MeusPedidos} api=${api} />`}
    ${editarEnd && html`<${EnderecoModal} api=${api} usuario=${usuario} fechar=${() => setEditarEnd(false)} />`}`;
}

function EnderecoModal({ api, usuario, fechar }) {
  const zonas = api.zonas();
  const [local, setLocal] = useState(usuario.local || zonas[0].centro);
  const [texto, setTexto] = useState(usuario.endereco || '');
  const z = api.zonaDoPonto(local);
  return html`<${Modal} titulo="Onde entregar?" aoFechar=${fechar}>
    <p class="dica">Toque no mapa para marcar o local exato. A área verde é onde o VIZIN já atende.</p>
    <${Mapa} centro=${local} zoom=${13} altura=${300} aoClicar=${setLocal}
      poligonos=${zonas.map((x) => ({ pontos: x.area, cor: x.status === 'ativa' ? '#B8F34A' : '#5fa8d9' }))}
      marcadores=${[{ ...local, icone: '🏠', cor: '#5fa8d9' }]} />
    <p>${z ? html`<span class=${'selo ' + (z.status === 'ativa' ? 'verde' : 'azul')}>${z.nome}${z.status !== 'ativa' ? ' — em breve' : ''}</span>` : html`<span class="selo vermelho">Fora das zonas do VIZIN</span>`}</p>
    <label>Endereço e complemento<input value=${texto} onInput=${(e) => setTexto(e.target.value)} placeholder="Quadra, conjunto, casa/apartamento, referência" /></label>
    <button class="pri largo" onClick=${() => tentar(async () => { if (!texto.trim()) throw new Error('Informe o endereço'); await api.atualizarMeuLocal(local, texto); fechar(); }, 'Endereço salvo')}>Salvar endereço</button>
  <//>`;
}

function Vitrine({ api, abrir }) {
  const [v] = useDados(api, () => api.vitrine());
  const [cat, setCat] = useState('todas');
  if (v === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!v.zona) return html`<${Vazio} icone="🗺️" titulo="Ainda não chegamos aí">O piloto do VIZIN atende Taguatinga Norte. Taguatinga Sul vem em seguida.<//>`;
  if (v.zona.status !== 'ativa') return html`<${Vazio} icone="🚧" titulo=${v.zona.nome + ' está chegando'}>Estamos preparando lojas e entregadores nesta região.<//>`;
  const cats = ['todas', ...new Set(v.lojas.map((l) => l.categoria))];
  const lojas = v.lojas.filter((l) => cat === 'todas' || l.categoria === cat);
  return html`
    <div class="filtros"><div class="chips">${cats.map((c) => html`<button class=${cat === c ? 'on' : ''} onClick=${() => setCat(c)}>${c === 'todas' ? 'Todas' : (EMOJI_CATEGORIA[c] || '') + ' ' + c}</button>`)}</div></div>
    ${!lojas.length ? html`<${Vazio} titulo="Nenhuma loja por aqui ainda" />` : html`<div class="grade-lojas">${lojas.map((l) => html`
      <button class=${'card-loja' + (l.aberta_agora && l.no_raio ? '' : ' fechada')} onClick=${() => abrir(l.id)}>
        <${Foto} src=${api.urlFoto(l.capa_path)} emoji=${EMOJI_CATEGORIA[l.categoria]} />
        <div class="card-corpo">
          <div class="linha"><strong>${l.nome}</strong>${l.aberta_agora ? html`<span class="selo verde">aberta</span>` : html`<span class="selo cinza">fechada</span>`}</div>
          <span class="meta">${l.descricao}</span>
          <span class="meta">${km(l.km_rota)} · ~${l.tempo_preparo_padrao_min} min de preparo${l.quem_paga_entrega === 'loja' ? html` · <b class="verde">entrega grátis</b>` : ''}${!l.no_raio ? ' · fora do raio' : ''}</span>
        </div></button>`)}</div>`}`;
}

function PaginaLoja({ api, id, voltar, aoPedir }) {
  const [loja] = useDados(api, () => api.loja(id), [id]);
  const [cat] = useDados(api, () => api.catalogo(id), [id]);
  const [carrinho, setCarrinho] = useState({});
  const [verProduto, setVerProduto] = useState(null);
  if (!loja || !cat) return html`<div class="carregando">Carregando…</div>`;
  const qtd = (pid, d) => setCarrinho((c) => { const n = Math.max(0, (c[pid] || 0) + d); const x = { ...c }; if (n) x[pid] = n; else delete x[pid]; return x; });
  return html`
    <button class="link" onClick=${voltar}>← Lojas</button>
    <div class="layout-loja">
      <div>
        <div class="cabeca-loja"><${Foto} src=${api.urlFoto(loja.logo_path)} emoji=${EMOJI_CATEGORIA[loja.categoria]} classe="logo" />
          <div><h2>${loja.nome}</h2><span class="meta">${loja.descricao} · ${loja.aberta_agora ? html`<b class="verde">aberta agora</b>` : html`<b class="vermelho">fechada</b>`}
            ${loja.pedido_minimo > 0 && ` · pedido mínimo ${brl(loja.pedido_minimo)}`}</span></div></div>
        ${cat.categorias.map((c) => {
          const ps = cat.produtos.filter((p) => p.categoria_id === c.id);
          return ps.length > 0 && html`<section class="grupo"><h3>${c.nome}</h3><div class="grade-produtos">${ps.map((p) => html`
            <div class="card-produto">
              <button class="sem-estilo" onClick=${() => setVerProduto(p)}><${Foto} src=${api.urlFoto(p.imagens[0])} emoji=${EMOJI_CATEGORIA[loja.categoria]} /></button>
              <div class="card-corpo">
                <div><strong>${p.nome}</strong>
                  ${p.restricao && html`<div><span class=${'selo ' + (p.restricao === 'alcool' ? 'amarelo' : 'azul')}>${RESTRICOES[p.restricao]}</span></div>`}
                  ${p.descricao && html`<span class="meta">${p.descricao}</span>`}</div>
                <div class="linha">${p.preco_promocional ? html`<span><s>${brl(p.preco)}</s> <b class="promo">${brl(p.preco_promocional)}</b></span>` : html`<b>${brl(p.preco)}</b>`}
                  ${carrinho[p.id] ? html`<span class="qtd"><button onClick=${() => qtd(p.id, -1)}>−</button>${carrinho[p.id]}<button onClick=${() => qtd(p.id, 1)}>+</button></span>`
                    : html`<button class="sec pequeno" onClick=${() => qtd(p.id, 1)} disabled=${!loja.aberta_agora}>Adicionar</button>`}</div>
              </div></div>`)}</div></section>`;
        })}
      </div>
      <${Carrinho} api=${api} loja=${loja} produtos=${cat.produtos} carrinho=${carrinho} qtd=${qtd} aoPedir=${aoPedir} />
    </div>
    ${verProduto && html`<${Modal} titulo=${verProduto.nome} aoFechar=${() => setVerProduto(null)}>
      ${verProduto.imagens.length ? html`<div class="galeria">${verProduto.imagens.map((i) => html`<img src=${api.urlFoto(i)} alt="" />`)}</div>` : html`<${Foto} emoji=${EMOJI_CATEGORIA[loja.categoria]} />`}
      <p>${verProduto.descricao}</p><p class="meta">Peso aproximado: ${verProduto.peso_kg} kg</p><b>${brl(verProduto.preco_promocional || verProduto.preco)}</b>
    <//>`}`;
}

function Carrinho({ api, loja, produtos, carrinho, qtd, aoPedir }) {
  const itens = Object.entries(carrinho).map(([id, q]) => { const p = produtos.find((x) => x.id === id); return { produto_id: id, nome: p.nome, quantidade: q, preco_unit: p.preco_promocional ?? p.preco, peso_kg: p.peso_kg, restricao: p.restricao }; });
  const [cot, setCot] = useState(null);
  const [metodo, setMetodo] = useState(loja.metodos_pagamento[0]);
  const [obs, setObs] = useState('');
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { if (itens.length) api.cotar(loja.id, itens).then(setCot); else setCot(null); }, [JSON.stringify(carrinho)]);
  if (!itens.length) return html`<aside class="carrinho"><h3>Sua sacola</h3><p class="dica">Adicione produtos para ver a taxa de entrega e o total.</p></aside>`;
  const abaixoMin = cot && cot.subtotal < loja.pedido_minimo;
  const pedir = async () => {
    setEnviando(true);
    const r = await tentar(() => api.criarPedido({ lojaId: loja.id, itens: itens.map((i) => ({ produto_id: i.produto_id, quantidade: i.quantidade })), metodo, observacao: obs }), 'Pedido enviado para a loja');
    setEnviando(false);
    if (r) aoPedir();
  };
  return html`<aside class="carrinho">
    <h3>Sua sacola</h3>
    ${itens.map((i) => html`<div class="item-carrinho"><span>${i.nome}</span><span class="qtd"><button onClick=${() => qtd(i.produto_id, -1)}>−</button>${i.quantidade}<button onClick=${() => qtd(i.produto_id, 1)}>+</button></span><span>${brl(i.preco_unit * i.quantidade)}</span></div>`)}
    ${cot && html`
      <div class=${'quem-entrega' + (cot.sem_entregador ? ' erro' : '')}>
        ${cot.sem_entregador ? 'Nenhuma modalidade consegue levar este pedido (distância ou peso). Fale com a loja.'
          : cot.vai_propria ? `🏪 Entrega feita pela equipe da loja (${km(cot.km_rota)}${cot.restricoes.includes('transporte_especial') ? ', item com transporte especial' : ''})`
          : html`Pode levar: ${cot.modalidades.map((m) => html`<span title=${NOME_MODALIDADE[m]}>${ICONE_MODALIDADE[m]} </span>`)} · ${km(cot.km_rota)} · ${cot.peso_total_kg} kg`}
        ${cot.restricoes.includes('alcool') && html`<div class="dica">🔞 Tem bebida alcoólica: o entregador confere a maioridade de quem recebe.</div>`}
      </div>
      ${cot.fora_do_raio && html`<div class="quem-entrega erro">Seu endereço está fora do raio de entrega desta loja.</div>`}
      <dl class="resumo">
        <dt>Produtos</dt><dd>${brl(cot.subtotal)}</dd>
        <dt>Entrega</dt><dd>${cot.taxa_entrega_cliente ? brl(cot.taxa_entrega_cliente) : html`<b class="verde">grátis</b>`}</dd>
        <dt class="total">Total</dt><dd class="total">${brl(cot.total_cliente)}</dd>
      </dl>`}
    <h4>Pagamento</h4>
    <div class="metodos">${loja.metodos_pagamento.map((m) => html`<label class=${metodo === m ? 'on' : ''}><input type="radio" name="metodo" checked=${metodo === m} onChange=${() => setMetodo(m)} />${METODOS[m]}</label>`)}</div>
    ${metodo === 'pix_loja' && html`<p class="dica">Você paga por Pix direto para a loja (chave ${loja.chave_pix}). O VIZIN não guarda seu dinheiro.</p>`}
    ${metodo === 'dinheiro_entrega' && html`<p class="dica">Avise na observação se precisa de troco.</p>`}
    <label>Observação<textarea value=${obs} onInput=${(e) => setObs(e.target.value)} placeholder="Troco para R$ 50, interfone quebrado…" /></label>
    ${abaixoMin && html`<p class="vermelho">Pedido mínimo: ${brl(loja.pedido_minimo)}</p>`}
    <button class="pri largo" disabled=${enviando || !cot || cot.sem_entregador || cot.fora_do_raio || abaixoMin || !loja.aberta_agora} onClick=${pedir}>Fazer pedido · ${cot ? brl(cot.total_cliente) : '…'}</button>
  </aside>`;
}

function MeusPedidos({ api }) {
  const [pedidos] = useDados(api, () => api.pedidosCliente());
  if (pedidos === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!pedidos.length) return html`<${Vazio} icone="🧾" titulo="Nenhum pedido ainda">Escolha uma loja e faça seu primeiro pedido.<//>`;
  return html`<div class="lista-pedidos">${pedidos.map((p) => html`<${CardPedidoCliente} api=${api} p=${p} key=${p.id} />`)}</div>`;
}

const PASSOS = ['aguardando_loja', 'em_preparo', 'pronto', 'em_entrega', 'entregue'];

function CardPedidoCliente({ api, p }) {
  const [relatar, setRelatar] = useState(false);
  const idx = PASSOS.indexOf(p.status);
  const ativo = idx >= 0 && idx < 4;
  return html`<article class="card-pedido">
    <header><strong>#${p.codigo} · ${p.loja_nome}</strong><span class=${'status ' + p.status}>${STATUS_PEDIDO[p.status]}</span></header>
    ${idx >= 0 && html`<ol class="passos">${['Enviado', 'Em preparo', 'Pronto', 'A caminho', 'Entregue'].map((t, i) => html`<li class=${i <= idx ? 'on' : ''}>${t}</li>`)}</ol>`}
    ${p.previsao_preparo_min && ativo && html`<span class="meta">Previsão de preparo: ${p.previsao_preparo_min} min (aceito às ${hora(p.aceito_em)})</span>`}
    ${p.entrega && ativo && html`<div class="entregador-info">${p.entrega.entregador_nome
      ? html`${ICONE_MODALIDADE[p.entrega.entregador_modalidade]} <b>${p.entrega.entregador_nome}</b> vai levar seu pedido`
      : STATUS_ENTREGA[p.entrega.status]}</div>`}
    ${ativo && html`<div class="pin"><span>Código de entrega</span><b>${p.codigo_entrega}</b><small>Informe ao entregador só quando receber o pedido.</small></div>`}
    <ul class="itens">${p.itens.map((i) => html`<li>${i.quantidade}× ${i.nome}</li>`)}</ul>
    <span class="meta">Total ${brl(p.total_cliente)} · ${METODOS[p.metodo_pagamento]} · pagamento ${p.pagamento?.status}</span>
    ${p.motivo && html`<span class="meta vermelho">Motivo: ${p.motivo}</span>`}
    ${p.ocorrencias.length > 0 && html`<span class="meta">Ocorrências: ${p.ocorrencias.map((o) => `${OCORRENCIAS[o.tipo]} (${o.status})`).join(', ')}</span>`}
    <div class="acoes">
      ${p.status === 'aguardando_loja' && html`<button class="perigo pequeno" onClick=${() => confirm('Cancelar o pedido?') && tentar(() => api.cancelarCliente(p.id), 'Pedido cancelado')}>Cancelar</button>`}
      ${p.status !== 'aguardando_loja' && html`<button class="sec pequeno" onClick=${() => setRelatar(true)}>Relatar problema</button>`}
    </div>
    ${relatar && html`<${RelatarProblema} api=${api} pedido=${p} papel="cliente" fechar=${() => setRelatar(false)} />`}
  </article>`;
}

export function RelatarProblema({ api, pedido, fechar, tipos = ['atraso', 'produto_incorreto', 'produto_avariado', 'pagamento', 'outro'] }) {
  const [tipo, setTipo] = useState(tipos[0]);
  const [desc, setDesc] = useState('');
  return html`<${Modal} titulo=${'Problema no pedido #' + pedido.codigo} aoFechar=${fechar}>
    <label>O que aconteceu?<select value=${tipo} onChange=${(e) => setTipo(e.target.value)}>${tipos.map((t) => html`<option value=${t}>${OCORRENCIAS[t]}</option>`)}</select></label>
    <label>Detalhes<textarea value=${desc} onInput=${(e) => setDesc(e.target.value)} /></label>
    <button class="pri largo" onClick=${() => tentar(async () => { if (!desc.trim()) throw new Error('Descreva o problema'); await api.abrirOcorrencia(pedido.id, tipo, desc); fechar(); }, 'Ocorrência registrada. A operação VIZIN vai acompanhar.')}>Enviar</button>
  <//>`;
}
