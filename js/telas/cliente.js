import { html, useState, useEffect, useMemo, brl, km, hora, tentar, aviso, Modal, Foto, Vazio, Mapa, useDados, EMOJI_CATEGORIA, LinhaTempo, QrPix } from '../ui.js?v=202612232030';
import { STATUS_PEDIDO, STATUS_ENTREGA, METODOS, OCORRENCIAS, NOME_MODALIDADE, ICONE_MODALIDADE, RESTRICOES, STATUS_PAGAMENTO, ehOnline, rotaReal, normalizarNome } from '../regras.js?v=202612232030';
import { Chat, BotaoChat, Rastreio } from './comum.js?v=202612232030';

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
    ${aba === 'lojas' && lojaId && html`<${PaginaLoja} api=${api} id=${lojaId} usuario=${usuario} voltar=${() => setLojaId(null)} trocarEndereco=${() => setEditarEnd(true)}
      aoPedir=${() => { setLojaId(null); setAba('pedidos'); }} />`}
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
  const [busca, setBusca] = useState('');
  const [achados, setAchados] = useState(null);
  useEffect(() => { const t = setTimeout(() => { if (busca.trim().length >= 2) api.buscarProdutos(busca).then(setAchados); else setAchados(null); }, 200); return () => clearTimeout(t); }, [busca]);
  if (v === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!v.zona) return html`<${Vazio} icone="🗺️" titulo="Ainda não chegamos aí">O piloto do VIZIN atende Taguatinga Norte. Taguatinga Sul vem em seguida.<//>`;
  if (v.zona.status !== 'ativa') return html`<${Vazio} icone="🚧" titulo=${v.zona.nome + ' está chegando'}>Estamos preparando lojas e entregadores nesta região.<//>`;
  const cats = ['todas', ...new Set(v.lojas.map((l) => l.categoria))];
  const lojas = v.lojas.filter((l) => cat === 'todas' || l.categoria === cat);
  return html`
    <div class="filtros">
      <input class="busca" type="search" value=${busca} onInput=${(e) => setBusca(e.target.value)} placeholder="Buscar produto: energético, pão, gelo…" aria-label="Buscar produtos" />
      ${!achados && html`<div class="chips">${cats.map((c) => html`<button class=${cat === c ? 'on' : ''} onClick=${() => setCat(c)}>${c === 'todas' ? 'Todas' : (EMOJI_CATEGORIA[c] || '') + ' ' + c}</button>`)}</div>`}
    </div>
    ${achados ? html`<h4>${achados.length} produto(s) para "${busca}"</h4>
      ${!achados.length ? html`<${Vazio} icone="🔎" titulo="Nada encontrado">Tente outro nome ou veja as lojas.<//>` : html`<div class="lista-achados">${achados.map((p) => html`
        <button class="achado" onClick=${() => abrir(p.loja_id)}>
          <${Foto} src=${api.urlFoto(p.imagens[0])} emoji=${EMOJI_CATEGORIA[p.loja_categoria]} classe="mini" />
          <span><strong>${p.nome}</strong><small>${p.loja_nome} · ${p.categoria_nome}${p.loja_aberta ? '' : ' · fechada agora'}</small></span>
          <b>${p.variacoes?.length ? 'a partir de ' + brl(Math.min(...p.variacoes.map((x) => x.preco))) : brl(p.preco_promocional ?? p.preco)}</b></button>`)}</div>`}`
    : !lojas.length ? html`<${Vazio} titulo="Nenhuma loja por aqui ainda" />` : html`<div class="grade-lojas">${lojas.map((l) => html`
      <button class=${'card-loja' + (l.aberta_agora && l.no_raio ? '' : ' fechada')} onClick=${() => abrir(l.id)}>
        <${Foto} src=${api.urlFoto(l.capa_path)} emoji=${EMOJI_CATEGORIA[l.categoria]} />
        <div class="card-corpo">
          <div class="linha"><strong>${l.nome}</strong>${l.aberta_agora ? html`<span class="selo verde">aberta</span>` : html`<span class="selo cinza">fechada</span>`}</div>
          <span class="meta">${l.descricao}</span>
          <span class="meta">${km(l.km_rota)} · ~${l.tempo_preparo_padrao_min} min de preparo${l.quem_paga_entrega === 'loja' ? html` · <b class="verde">entrega grátis</b>` : ''}${!l.no_raio ? ' · fora do raio' : ''}</span>
        </div></button>`)}</div>`}`;
}

const precoDe = (p, variacaoId) => (p.variacoes?.length ? p.variacoes.find((v) => v.id === variacaoId)?.preco ?? 0 : p.preco_promocional ?? p.preco);
const chaveItem = (pid, vid) => (vid ? `${pid}:${vid}` : pid);

function PaginaLoja({ api, id, usuario, voltar, aoPedir, trocarEndereco }) {
  const [loja] = useDados(api, () => api.loja(id), [id]);
  const [cat] = useDados(api, () => api.catalogo(id), [id]);
  const [carrinho, setCarrinho] = useState({});   // chave (produto ou produto:opção) → quantidade
  const [verProduto, setVerProduto] = useState(null);
  const [filtro, setFiltro] = useState('todas');
  const [busca, setBusca] = useState('');
  const [checkout, setCheckout] = useState(false);
  if (!loja || !cat) return html`<div class="carregando">Carregando…</div>`;
  const qtd = (k, d) => setCarrinho((c) => { const n = Math.max(0, (c[k] || 0) + d); const x = { ...c }; if (n) x[k] = n; else delete x[k]; return x; });
  const noCarrinho = (pid) => Object.entries(carrinho).filter(([k]) => k.split(':')[0] === pid).reduce((s, [, q]) => s + q, 0);
  const adicionar = (p) => { if (p.variacoes?.length) setVerProduto(p); else qtd(p.id, 1); };
  const t = normalizarNome(busca);
  const visiveis = cat.produtos.filter((p) => !t || normalizarNome(p.nome + ' ' + (p.descricao || '')).includes(t));
  const grupos = cat.categorias.filter((c) => filtro === 'todas' || c.id === filtro).map((c) => ({ c, ps: visiveis.filter((p) => p.categoria_id === c.id) })).filter((g) => g.ps.length);
  const itens = Object.entries(carrinho).map(([k, q]) => {
    const [pid, vid] = k.split(':'); const p = cat.produtos.find((x) => x.id === pid); if (!p) return null;
    const v = p.variacoes?.find((x) => x.id === vid);
    return { chave: k, produto_id: pid, variacao_id: vid || null, nome: v ? `${p.nome} · ${v.nome}` : p.nome, quantidade: q, preco_unit: precoDe(p, vid), peso_kg: p.peso_kg, restricao: p.restricao };
  }).filter(Boolean);
  return html`
    <button class="link" onClick=${voltar}>← Lojas</button>
    <div class="layout-loja">
      <div>
        <div class="cabeca-loja"><${Foto} src=${api.urlFoto(loja.logo_path || loja.capa_path)} emoji=${EMOJI_CATEGORIA[loja.categoria]} classe="logo" />
          <div><h2>${loja.nome}</h2><span class="meta">${loja.descricao} · ${loja.aberta_agora ? html`<b class="verde">aberta agora</b>` : html`<b class="vermelho">fechada</b>`}
            ${loja.pedido_minimo > 0 && ` · pedido mínimo ${brl(loja.pedido_minimo)}`}</span></div></div>
        <div class="filtros">
          <input class="busca" type="search" value=${busca} onInput=${(e) => setBusca(e.target.value)} placeholder=${'Buscar em ' + loja.nome} aria-label="Buscar nesta loja" />
          <div class="chips rolar">${[{ id: 'todas', nome: 'Tudo' }, ...cat.categorias].map((c) => html`<button class=${filtro === c.id ? 'on' : ''} onClick=${() => setFiltro(c.id)}>${c.nome}</button>`)}</div>
        </div>
        ${!grupos.length && html`<${Vazio} icone="🔎" titulo="Nenhum produto aqui">${busca ? 'Tente outro nome.' : 'Esta loja ainda não publicou produtos nesta categoria.'}<//>`}
        ${grupos.map(({ c, ps }) => html`<section class="grupo"><h3>${c.nome}</h3><div class="grade-produtos">${ps.map((p) => {
          const esgotado = p.estoque === 0; const n = noCarrinho(p.id);
          return html`<div class=${'card-produto' + (esgotado ? ' esgotado' : '')}>
            <button class="sem-estilo" onClick=${() => setVerProduto(p)}><${Foto} src=${api.urlFoto(p.imagens[0])} emoji=${EMOJI_CATEGORIA[loja.categoria]} /></button>
            <div class="card-corpo">
              <div><strong>${p.nome}</strong>
                ${p.restricao && html`<div><span class=${'selo ' + (p.restricao === 'alcool' ? 'amarelo' : 'azul')}>${RESTRICOES[p.restricao]}</span></div>`}
                ${p.descricao && html`<span class="meta">${p.descricao}</span>`}
                ${esgotado ? html`<span class="meta vermelho">Esgotado</span>` : p.estoque != null && p.estoque <= 5 && html`<span class="meta amarelo">Últimas ${p.estoque} unidades</span>`}</div>
              <div class="linha">${p.variacoes?.length ? html`<span>a partir de <b>${brl(Math.min(...p.variacoes.map((v) => v.preco)))}</b></span>`
                  : p.preco_promocional ? html`<span><s>${brl(p.preco)}</s> <b class="promo">${brl(p.preco_promocional)}</b></span>` : html`<b>${brl(p.preco)}</b>`}
                ${n && !p.variacoes?.length ? html`<span class="qtd"><button onClick=${() => qtd(p.id, -1)} aria-label="Menos">−</button>${n}<button onClick=${() => qtd(p.id, 1)} aria-label="Mais" disabled=${p.estoque != null && n >= p.estoque}>+</button></span>`
                  : html`<button class="sec pequeno" onClick=${() => adicionar(p)} disabled=${!loja.aberta_agora || esgotado}>${p.variacoes?.length ? (n ? `${n} na sacola · +` : 'Escolher') : 'Adicionar'}</button>`}</div>
            </div></div>`; })}</div></section>`)}
      </div>
      <${Sacola} loja=${loja} itens=${itens} qtd=${qtd} continuar=${() => setCheckout(true)} />
    </div>
    ${verProduto && html`<${DetalheProduto} api=${api} loja=${loja} p=${verProduto} fechar=${() => setVerProduto(null)}
      adicionar=${(vid) => { qtd(chaveItem(verProduto.id, vid), 1); setVerProduto(null); aviso('Adicionado à sacola'); }} />`}
    ${checkout && html`<${Checkout} api=${api} loja=${loja} usuario=${usuario} itens=${itens} qtd=${qtd} fechar=${() => setCheckout(false)} trocarEndereco=${trocarEndereco}
      aoPedir=${() => { setCarrinho({}); setCheckout(false); aoPedir(); }} />`}`;
}

function DetalheProduto({ api, loja, p, fechar, adicionar }) {
  const [vid, setVid] = useState(p.variacoes?.[0]?.id || null);
  return html`<${Modal} titulo=${p.nome} aoFechar=${fechar}>
    ${p.imagens.length ? html`<div class="galeria">${p.imagens.map((i) => html`<img src=${api.urlFoto(i)} alt="" />`)}</div>` : html`<${Foto} emoji=${EMOJI_CATEGORIA[loja.categoria]} />`}
    ${p.descricao && html`<p>${p.descricao}</p>`}<p class="meta">Peso aproximado: ${p.peso_kg} kg</p>
    ${p.variacoes?.length ? html`<h4>Escolha uma opção</h4><div class="metodos">${p.variacoes.map((v) => html`<label class=${vid === v.id ? 'on' : ''}>
        <input type="radio" name="variacao" checked=${vid === v.id} onChange=${() => setVid(v.id)} />${v.nome}<b class="direita">${brl(v.preco)}</b></label>`)}</div>`
      : html`<b>${brl(p.preco_promocional || p.preco)}</b>`}
    <button class="pri largo" disabled=${!loja.aberta_agora || p.estoque === 0} onClick=${() => adicionar(vid)}>Adicionar à sacola · ${brl(precoDe(p, vid))}</button>
  <//>`;
}

function Sacola({ loja, itens, qtd, continuar }) {
  if (!itens.length) return html`<aside class="carrinho"><h3>Sua sacola</h3><p class="dica">Adicione produtos para ver a taxa de entrega e o total.</p></aside>`;
  const subtotal = itens.reduce((s, i) => s + i.preco_unit * i.quantidade, 0);
  return html`<aside class="carrinho">
    <h3>Sua sacola</h3>
    ${itens.map((i) => html`<div class="item-carrinho"><span>${i.nome}</span><span class="qtd"><button onClick=${() => qtd(i.chave, -1)}>−</button>${i.quantidade}<button onClick=${() => qtd(i.chave, 1)}>+</button></span><span>${brl(i.preco_unit * i.quantidade)}</span></div>`)}
    <dl class="resumo"><dt>Subtotal</dt><dd>${brl(subtotal)}</dd></dl>
    ${subtotal < loja.pedido_minimo && html`<p class="vermelho dica">Pedido mínimo: ${brl(loja.pedido_minimo)}</p>`}
    <button class="pri largo" disabled=${!loja.aberta_agora || subtotal < loja.pedido_minimo} onClick=${continuar}>Continuar · ${brl(subtotal)}</button>
    <p class="dica">Endereço, entrega, cupom e pagamento na próxima etapa.</p>
  </aside>`;
}

// ---------- checkout em etapas: sacola → endereço e entrega → cupom e resumo → pagamento → confirmação ----------
const ETAPAS = ['Sacola', 'Entrega', 'Cupom e resumo', 'Pagamento'];
const motivoAPe = (cot) => cot.motivo_sem_a_pe || 'indisponível neste pedido';

function Checkout({ api, loja, usuario, itens, qtd, fechar, aoPedir, trocarEndereco }) {
  const metodos = api.metodosLoja(loja);
  const [etapa, setEtapa] = useState(0);
  const [metodo, setMetodo] = useState(metodos[0]);
  const [formaApp, setFormaApp] = useState('pix');
  const [cupom, setCupom] = useState(''); const [cupomAplicado, setCupomAplicado] = useState('');
  const [obs, setObs] = useState('');
  const [rota, setRota] = useState(null);
  const [cot, setCot] = useState(null);
  const [erroCot, setErroCot] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [chave] = useState(() => crypto.randomUUID());   // evita pedido duplicado em clique duplo ou reenvio
  const [pedidoPagar, setPedidoPagar] = useState(null);
  const linhas = itens.map(({ produto_id, variacao_id, quantidade, nome, preco_unit, peso_kg, restricao }) => ({ produto_id, variacao_id, quantidade, nome, preco_unit, peso_kg, restricao }));
  useEffect(() => { if (usuario.local) rotaReal(loja.local, usuario.local, api.regras(loja.zona_id)).then(setRota); }, [usuario.local?.lat, usuario.local?.lng]);
  useEffect(() => { if (itens.length) api.cotar(loja.id, linhas, { cupom: cupomAplicado, kmReal: rota?.fonte === 'rota' ? rota.km : null, metodo }).then((c) => { if (c?.erro) { setCot(null); setErroCot(c.erro); } else { setCot(c); setErroCot(null); } }); }, [JSON.stringify(linhas), cupomAplicado, rota?.km, metodo]);
  useEffect(() => { if (!itens.length && !pedidoPagar) fechar(); }, [itens.length]);
  if (pedidoPagar) return html`<${SimuladorPagamento} api=${api} pedido=${pedidoPagar} fechar=${aoPedir} />`;
  const pedir = async () => {
    setEnviando(true);
    const p = await tentar(() => api.criarPedido({ lojaId: loja.id, itens: linhas.map((i) => ({ produto_id: i.produto_id, variacao_id: i.variacao_id, quantidade: i.quantidade })),
      metodo, observacao: obs, cupom: cupomAplicado, rota, chave, formaApp }), ehOnline(metodo) ? null : 'Pedido enviado para a loja');
    setEnviando(false);
    if (!p) return;
    if (ehOnline(metodo)) setPedidoPagar(p); else aoPedir();
  };
  const bloqueio = erroCot || (!cot ? 'Calculando…' : cot.fora_do_raio ? 'Endereço fora do raio de entrega desta loja' : cot.sem_entregador ? 'Nenhuma modalidade consegue levar este pedido' : !loja.aberta_agora ? 'Loja fechada' : null);
  return html`<${Modal} titulo=${'Finalizar pedido · ' + loja.nome} aoFechar=${fechar} largo>
    <ol class="etapas-checkout">${ETAPAS.map((t, i) => html`<li class=${i === etapa ? 'on' : i < etapa ? 'feito' : ''}><button class="sem-estilo" disabled=${i > etapa} onClick=${() => setEtapa(i)}>${i + 1}. ${t}</button></li>`)}</ol>
    ${etapa === 0 && html`<div class="caixa">
      ${itens.map((i) => html`<div class="item-carrinho"><span>${i.nome}</span><span class="qtd"><button onClick=${() => qtd(i.chave, -1)}>−</button>${i.quantidade}<button onClick=${() => qtd(i.chave, 1)}>+</button></span><span>${brl(i.preco_unit * i.quantidade)}</span></div>`)}
      <label>Observação para a loja<textarea value=${obs} onInput=${(e) => setObs(e.target.value)} placeholder="Troco para R$ 50, interfone quebrado…" /></label></div>`}
    ${etapa === 1 && html`<div class="caixa">
      <div class="linha"><div><b>Entregar em</b><p class="meta">${usuario.endereco}</p></div><button class="sec pequeno" onClick=${() => { fechar(); trocarEndereco(); }}>Trocar endereço</button></div>
      ${cot && html`<div class=${'quem-entrega' + (cot.sem_entregador ? ' erro' : '')}>
        ${cot.sem_entregador ? 'Nenhuma modalidade consegue levar este pedido (distância ou peso). Fale com a loja.'
          : cot.vai_propria ? `🏪 Entrega feita pela equipe da loja (${km(cot.km_rota)})`
          : html`<b>Quem pode levar</b><div class="modalidades">${[...new Set(['a_pe', ...cot.modalidades_base])].map((m) => { const ok = cot.modalidades.includes(m); return html`<span class=${'modalidade' + (ok ? '' : ' off')} title=${ok ? '' : motivoAPe(cot)}>${ICONE_MODALIDADE[m]} ${NOME_MODALIDADE[m]}</span>`; })}</div>
            <span class="meta">${km(cot.km_rota)} ${rota?.fonte === 'rota' ? 'pela rota real' : '(estimado)'} · ${cot.peso_total_kg} kg</span>
            <p class=${cot.modalidades.includes('a_pe') ? 'dica ape-destaque' : 'dica'}>🚶 ${cot.modalidades.includes('a_pe') ? 'Entrega a pé liberada: um vizinho pode levar andando, assim que o pagamento pelo app for aprovado.' : `Entrega a pé indisponível: ${motivoAPe(cot).toLowerCase()}.${cot.modalidades_base.includes('a_pe') && !ehOnline(metodo) ? ' Escolha pagar pelo app para liberar.' : ''}`}</p>`}
        ${cot.restricoes.includes('alcool') && html`<div class="dica">🔞 Tem bebida alcoólica: o entregador confere a maioridade de quem recebe.</div>`}</div>`}
      ${cot?.fora_do_raio && html`<div class="quem-entrega erro">Seu endereço está fora do raio de entrega desta loja.</div>`}</div>`}
    ${etapa === 2 && html`<div class="caixa">
      <form class="linha cupom" onSubmit=${(e) => { e.preventDefault(); setCupomAplicado(cupom.trim()); }}>
        <input value=${cupom} onInput=${(e) => setCupom(e.target.value.toUpperCase())} placeholder="Cupom de desconto" aria-label="Cupom" />
        <button class="sec" type="submit" disabled=${!cupom.trim()}>Aplicar</button>
        ${cupomAplicado && html`<button class="link" type="button" onClick=${() => { setCupom(''); setCupomAplicado(''); }}>remover</button>`}</form>
      ${cot?.cupom && html`<p class=${cot.cupom.ok ? 'verde' : 'vermelho'}>${cot.cupom.ok ? `Cupom ${cot.cupom.codigo} aplicado: −${brl(cot.desconto_total)}` : cot.cupom.motivo}</p>`}
      ${cot && html`<${Resumo} cot=${cot} />`}</div>`}
    ${etapa === 3 && html`<div class="caixa">
      <div class="metodos">${metodos.map((m) => html`<label class=${metodo === m ? 'on' : ''}><input type="radio" name="metodo" checked=${metodo === m} onChange=${() => setMetodo(m)} />
        ${METODOS[m]}${m === 'online_teste' && html` <span class="selo amarelo">TESTE</span>`}</label>`)}</div>
      ${metodo === 'online_teste' && html`<div class="formas-app">
          <label class=${formaApp === 'pix' ? 'on' : ''}><input type="radio" name="forma" checked=${formaApp === 'pix'} onChange=${() => setFormaApp('pix')} /><b>Pix</b><small>QR code ou copia e cola · aprovação na hora</small></label>
          <label class=${formaApp === 'cartao' ? 'on' : ''}><input type="radio" name="forma" checked=${formaApp === 'cartao'} onChange=${() => setFormaApp('cartao')} /><b>Cartão de crédito</b><small>pago no app, sem maquininha</small></label></div>
        <p class="faixa-info">Ambiente beta: o pagamento pelo app é um SIMULADOR. Nenhum dinheiro é cobrado. Pagando pelo app, a entrega a pé fica liberada.</p>`}
      ${metodo === 'pix_loja' && html`<p class="dica">Depois de pedir aparece o QR code do Pix com o valor certo, na chave da loja (${loja.chave_pix}). Sem taxa para ninguém; a loja confirma com "JÁ PAGO".</p>`}
      ${metodo === 'dinheiro_entrega' && html`<p class="dica">Avise na observação se precisa de troco.</p>`}
      ${metodo === 'cartao_entrega' && html`<p class="dica">Pagamento na maquininha física da loja, na entrega. Não é pagamento pelo app.</p>`}
      ${cot && html`<${Resumo} cot=${cot} />`}</div>`}
    ${bloqueio && (etapa > 0 || erroCot) && html`<p class="vermelho">${bloqueio}</p>`}
    <div class="acoes">
      ${etapa > 0 && html`<button class="sec" onClick=${() => setEtapa(etapa - 1)}>Voltar</button>`}
      ${etapa < 3 ? html`<button class="pri" disabled=${etapa > 0 && !!bloqueio} onClick=${() => setEtapa(etapa + 1)}>Continuar</button>`
        : html`<button class="pri" disabled=${enviando || !!bloqueio} onClick=${pedir}>${ehOnline(metodo) ? 'Ir para o pagamento' : 'Fazer pedido'} · ${cot ? brl(cot.total_cliente) : '…'}</button>`}
    </div>
  <//>`;
}

function Resumo({ cot }) {
  return html`<dl class="resumo">
    <dt>Subtotal</dt><dd>${brl(cot.subtotal)}</dd>
    <dt>Taxa de entrega</dt><dd>${cot.taxa_entrega_cliente ? brl(cot.taxa_entrega_cliente) : html`<b class="verde">grátis</b>`}</dd>
    ${cot.desconto_total > 0 && html`<dt>Desconto${cot.cupom?.codigo ? ` (${cot.cupom.codigo})` : ''}</dt><dd class="verde">−${brl(cot.desconto_total)}</dd>`}
    <dt class="total">Total</dt><dd class="total">${brl(cot.total_cliente)}</dd>
  </dl>`;
}

// ---------- simulador de pagamento (TESTE) ------------------------------------------------
function SimuladorPagamento({ api, pedido, fechar }) {
  const [res, setRes] = useState(null); const [ocupado, setOcupado] = useState(false);
  const simular = async (r) => {
    setOcupado(true);
    const x = await tentar(() => api.simularPagamento(pedido.id, r));
    setOcupado(false); if (x) setRes(x.status);
  };
  const forma = (api.pagamentoDoPedido?.(pedido.id) || pedido.pagamento)?.forma || 'pix_app';
  const cartao = forma === 'cartao_app';
  return html`<${Modal} titulo=${'Pagamento do pedido #' + pedido.codigo} aoFechar=${fechar}>
    <div class="pagamento-teste"><span class="selo amarelo">AMBIENTE DE TESTE</span>
      <p>${cartao ? 'Cartão de crédito pelo app' : 'Pix pelo app'} · valor <b>${brl(pedido.total_cliente)}</b></p>
      ${res !== 'aprovado' && (cartao
        ? html`<div class="cartao-teste"><b>Cartão de teste •••• 4242</b><small>Na versão real o cliente digita o cartão numa janela segura do provedor: o VIZIN nunca vê nem guarda o número.</small></div>`
        : html`<${QrPix} teste texto=${`00020126580014br.gov.bcb.pix0136teste-vizin-nao-pague-pedido-${pedido.codigo}5204000053039865406${pedido.total_cliente.toFixed(2)}5802BR5913VIZIN TESTE6008BRASILIA62070503***6304TEST`} />`)}
      <p class="dica">Simulador do provedor de pagamento. Nenhum dinheiro real é cobrado. A aprovação chega por um aviso (webhook) assinado e é conferida antes de liberar o pedido para a loja.</p></div>
    ${res && html`<p class=${res === 'aprovado' ? 'verde' : res === 'recusado' ? 'vermelho' : 'amarelo'}><b>${STATUS_PAGAMENTO[res]}.</b>
      ${res === 'aprovado' ? ' O pedido foi enviado para a loja.' : res === 'recusado' ? ' Você pode tentar de novo ou cancelar em Meus pedidos.' : ' O pedido só vai para a loja quando o pagamento for aprovado.'}</p>`}
    ${res !== 'aprovado' ? html`<div class="acoes">
        <button class="sec" disabled=${ocupado} onClick=${() => simular('pendente')}>Deixar pendente</button>
        <button class="perigo" disabled=${ocupado} onClick=${() => simular('recusar')}>Simular recusa</button>
        <button class="pri" disabled=${ocupado} onClick=${() => simular('aprovar')}>${cartao ? 'Simular cartão aprovado' : 'Simular: paguei no banco'}</button></div>`
      : html`<button class="pri largo" onClick=${fechar}>Acompanhar pedido</button>`}
  <//>`;
}

function MeusPedidos({ api }) {
  const [pedidos] = useDados(api, () => api.pedidosCliente());
  if (pedidos === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!pedidos.length) return html`<${Vazio} icone="🧾" titulo="Nenhum pedido ainda">Escolha uma loja e faça seu primeiro pedido.<//>`;
  const ativos = pedidos.filter((p) => ['aguardando_pagamento', 'aguardando_loja', 'em_preparo', 'pronto', 'em_entrega'].includes(p.status));
  const antigos = pedidos.filter((p) => !ativos.includes(p));
  return html`<div class="lista-pedidos">
    ${ativos.map((p) => html`<${CardPedidoCliente} api=${api} p=${p} key=${p.id} />`)}
    ${antigos.length > 0 && html`<h4>Pedidos anteriores</h4>`}
    ${antigos.map((p) => html`<${CardPedidoCliente} api=${api} p=${p} key=${p.id} />`)}
  </div>`;
}

const PASSOS = ['aguardando_loja', 'em_preparo', 'pronto', 'em_entrega', 'entregue'];

function CardPedidoCliente({ api, p }) {
  const [relatar, setRelatar] = useState(false);
  const [chat, setChat] = useState(false);
  const [pagar, setPagar] = useState(false);
  const idx = PASSOS.indexOf(p.status);
  const ativo = idx >= 0 && idx < 4;
  const comEntregador = ativo && p.entrega?.entregador_id;
  const [verPix, setVerPix] = useState(false);
  const passo = api.modo === 'demo' && api.demoProximoPasso && (ativo || p.status === 'aguardando_pagamento') ? api.demoProximoPasso(p.id) : null;
  const entrarComo = (x) => { const eu = api.sessao(); sessionStorage.setItem('vizin-demo-voltar', JSON.stringify({ id: eu.id, nome: eu.nome.replace(/ \(.*\)/, '') })); sessionStorage.setItem('vizin-papel-' + eu.id, 'cliente'); sessionStorage.setItem('vizin-papel-' + x.usuario_id, x.papel); api.entrar(x.usuario_id); };
  return html`<article class="card-pedido">
    <header><strong>#${p.codigo} · ${p.loja_nome}</strong><span class=${'status ' + p.status}>${p.status === 'aguardando_pagamento' ? 'Aguardando pagamento' : STATUS_PEDIDO[p.status]}</span></header>
    ${passo && html`<div class="guia-demo"><span>🧪 <b>Teste sozinho:</b> ${passo.texto}</span>${passo.usuario_id && html`<button class="sec pequeno" onClick=${() => entrarComo(passo)}>Entrar como ${passo.nome}</button>`}</div>`}
    ${p.pix_copia && html`<div class="faixa-info">Pague por Pix direto para a loja: sem taxa. A loja confirma quando o dinheiro entrar.
      <div class="acoes"><button class="pri pequeno" onClick=${() => setVerPix(!verPix)}>${verPix ? 'Esconder QR code' : 'Mostrar QR code do Pix'}</button></div>
      ${verPix && html`<${QrPix} texto=${p.pix_copia} />`}</div>`}
    ${p.status === 'aguardando_pagamento' && html`<div class="faixa-info">Pagamento: ${STATUS_PAGAMENTO[p.pagamento?.status]?.toLowerCase()}. O pedido só vai para a loja depois da aprovação.
      <div class="acoes"><button class="pri pequeno" onClick=${() => setPagar(true)}>${p.pagamento?.status === 'recusado' ? 'Tentar de novo' : 'Pagar agora'}</button></div></div>`}
    ${idx >= 0 && html`<ol class="passos">${['Enviado', 'Em preparo', 'Pronto', 'A caminho', 'Entregue'].map((t, i) => html`<li class=${i <= idx ? 'on' : ''}>${t}</li>`)}</ol>`}
    ${p.status === 'entregue' && html`<p class="verde"><b>Pedido entregue${p.concluido_em ? ' às ' + hora(p.concluido_em) : ''}.</b> Obrigado por comprar no bairro!</p>`}
    ${p.previsao_preparo_min && ativo && html`<span class="meta">Previsão de preparo: ${p.previsao_preparo_min} min (aceito às ${hora(p.aceito_em)})</span>`}
    ${p.entrega && ativo && html`<div class="entregador-info">${p.entrega.entregador_nome
      ? html`${ICONE_MODALIDADE[p.entrega.entregador_modalidade]} <b>${p.entrega.entregador_nome}</b> vai levar seu pedido ${p.entrega.entregador_modalidade === 'a_pe' ? html`<span class="selo verde">a pé</span>` : html`<span class="selo">${NOME_MODALIDADE[p.entrega.entregador_modalidade]}</span>`}`
      : STATUS_ENTREGA[p.entrega.status]}</div>`}
    ${comEntregador && html`<${Rastreio} api=${api} pedido=${p} />`}
    ${ativo && html`<div class="pin"><span>Código de entrega</span><b>${p.codigo_entrega}</b><small>Informe ao entregador só quando receber o pedido.</small></div>`}
    <ul class="itens">${p.itens.map((i) => html`<li>${i.quantidade}× ${i.nome}</li>`)}</ul>
    <span class="meta">Total ${brl(p.total_cliente)}${p.desconto_total ? ` (desconto ${brl(p.desconto_total)}${p.cupom_codigo ? ' · ' + p.cupom_codigo : ''})` : ''} · ${METODOS[p.metodo_pagamento]} · <b>${p.pagamento_rotulo}</b></span>
    ${p.motivo && html`<span class="meta vermelho">Motivo: ${p.motivo}</span>`}
    ${p.ocorrencias.length > 0 && html`<span class="meta">Ocorrências: ${p.ocorrencias.map((o) => `${OCORRENCIAS[o.tipo]} (${o.status})`).join(', ')}</span>`}
    <div class="acoes">
      <${BotaoChat} pedido=${p} abrir=${() => setChat(true)} rotulo=${p.chat_aberto ? 'Falar com o entregador' : 'Conversa'} />
      ${['aguardando_pagamento', 'aguardando_loja'].includes(p.status) && html`<button class="perigo pequeno" onClick=${() => confirm('Cancelar o pedido?') && tentar(() => api.cancelarCliente(p.id), 'Pedido cancelado')}>Cancelar</button>`}
      ${!['aguardando_loja', 'aguardando_pagamento'].includes(p.status) && html`<button class="sec pequeno" onClick=${() => setRelatar(true)}>Relatar problema</button>`}
    </div>
    ${chat && html`<${Chat} api=${api} pedido=${p} fechar=${() => setChat(false)} />`}
    ${pagar && html`<${SimuladorPagamento} api=${api} pedido=${p} fechar=${() => setPagar(false)} />`}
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
