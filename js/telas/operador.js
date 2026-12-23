// Operação VIZIN: indicadores do piloto, fila de intervenção, cadastros, ocorrências, zonas/regras, livro financeiro, simulador.
import { html, useState, useEffect, brl, km, hora, minutos, tentar, Modal, Vazio, useDados, useRelogio, LinhaTempo, EMOJI_CATEGORIA } from '../ui.js?v=202612232030';
import * as R from '../regras.js?v=202612232030';

export function TelaOperador({ api }) {
  const [aba, setAba] = useState('operacao');
  const abas = [['operacao', 'Operação ao vivo'], ['indicadores', 'Indicadores'], ['cadastros', 'Cadastros'], ['ocorrencias', 'Ocorrências'], ['zonas', 'Zonas e regras'], ['financeiro', 'Livro financeiro'], ['simulador', 'Simulador']];
  return html`
    <nav class="sub-abas">${abas.map(([k, t]) => html`<button class=${aba === k ? 'on' : ''} onClick=${() => setAba(k)}>${t}</button>`)}</nav>
    ${aba === 'operacao' && html`<${Operacao} api=${api} />`}
    ${aba === 'indicadores' && html`<${Indicadores} api=${api} />`}
    ${aba === 'cadastros' && html`<${Cadastros} api=${api} />`}
    ${aba === 'ocorrencias' && html`<${Ocorrencias} api=${api} />`}
    ${aba === 'zonas' && html`<${Zonas} api=${api} />`}
    ${aba === 'financeiro' && html`<${Livro} api=${api} />`}
    ${aba === 'simulador' && html`<${Simulador} api=${api} />`}`;
}

function Operacao({ api }) {
  const [pedidos] = useDados(api, () => api.pedidosOperacao());
  const [ents] = useDados(api, () => api.entregadoresDisponiveis());
  const [detalhe, setDetalhe] = useState(null);
  const [atribuir, setAtribuir] = useState(null);
  useRelogio(10000);
  if (!pedidos || !ents) return html`<div class="carregando">Carregando…</div>`;
  const ativos = pedidos.filter((p) => ['aguardando_loja', 'em_preparo', 'pronto', 'em_entrega'].includes(p.status));
  const intervencao = ativos.filter((p) => p.entrega?.status === 'intervencao');
  const prazoLoja = api.regras().loja.prazo_aceite_min;
  const atrasados = ativos.filter((p) => p.status === 'aguardando_loja' && minutos(p.criado_em) > prazoLoja);
  return html`
    <div class="cartoes-numeros pequenos">
      <div><small>Pedidos em andamento</small><strong>${ativos.length}</strong></div>
      <div><small>Intervenção (sem entregador)</small><strong class=${intervencao.length ? 'vermelho' : ''}>${intervencao.length}</strong></div>
      <div><small>Loja demorando a aceitar (mais de ${prazoLoja} min)</small><strong class=${atrasados.length ? 'vermelho' : ''}>${atrasados.length}</strong></div>
      <div><small>Entregadores online</small><strong>${ents.filter((e) => e.online).length}</strong><span>${ents.filter((e) => e.ocupado).length} em entrega</span></div>
    </div>
    ${intervencao.length > 0 && html`<h4>Precisa de você</h4><div class="lista-pedidos">${intervencao.map((p) => html`<article class="card-pedido">
      <header><strong>#${p.codigo} · ${p.loja_nome}</strong><span class="status intervencao">Sem entregador</span></header>
      <span class="meta">${km(p.km_rota)} · ${p.peso_total_kg} kg · pode levar: ${p.entrega.modalidades_permitidas.map((m) => R.NOME_MODALIDADE[m]).join(', ')}</span>
      <div class="acoes"><button class="pri pequeno" onClick=${() => setAtribuir(p)}>Atribuir manualmente</button>
        <button class="sec pequeno" onClick=${() => tentar(() => api.opReofertar(p.entrega.id), 'Ofertas reenviadas')}>Reofertar</button>
        <button class="link" onClick=${() => setDetalhe(p)}>Linha do tempo</button></div></article>`)}</div>`}
    <h4>Todos os pedidos ativos</h4>
    ${!ativos.length ? html`<p class="dica">Nenhum pedido em andamento.</p>` : html`<table class="tabela"><thead><tr><th>#</th><th>Loja</th><th>Cliente</th><th>Pedido</th><th>Entrega</th><th>Há</th><th></th></tr></thead><tbody>
      ${ativos.map((p) => html`<tr><td>${p.codigo}</td><td>${p.loja_nome}</td><td>${p.cliente_nome}</td><td><span class=${'status ' + p.status}>${R.STATUS_PEDIDO[p.status]}</span></td>
        <td>${p.entrega ? html`<span class=${'status ' + p.entrega.status}>${R.STATUS_ENTREGA[p.entrega.status]}</span>${p.entrega.entregador_nome ? ' · ' + p.entrega.entregador_nome : ''}` : '—'}</td>
        <td>${minutos(p.criado_em)} min</td>
        <td><div class="acoes"><button class="link" onClick=${() => setDetalhe(p)}>Detalhes</button>
          <button class="link vermelho" onClick=${() => { const m = prompt('Motivo do cancelamento:'); if (m) tentar(() => api.opCancelar(p.id, m), 'Pedido cancelado'); }}>Cancelar</button></div></td></tr>`)}
    </tbody></table>`}
    ${detalhe && html`<${Modal} titulo=${'Pedido #' + detalhe.codigo} aoFechar=${() => setDetalhe(null)} largo>
      <p class="meta">${detalhe.loja_nome} → ${detalhe.cliente_nome} · ${detalhe.endereco.texto}</p>
      <p class="meta">Total ${brl(detalhe.total_cliente)} · taxa ${brl(detalhe.taxa_entrega_calculada)} · entregador ${brl(detalhe.entrega?.valor_entregador || 0)} · ${R.METODOS[detalhe.metodo_pagamento]}</p>
      <${LinhaTempo} eventos=${(pedidos.find((p) => p.id === detalhe.id) || detalhe).eventos} />
    <//>`}
    ${atribuir && html`<${Modal} titulo=${'Atribuir #' + atribuir.codigo} aoFechar=${() => setAtribuir(null)}>
      <p class="dica">Entregadores aprovados. A modalidade compatível aparece em verde.</p>
      <ul class="extrato">${ents.map((e) => { const ok = atribuir.entrega.modalidades_permitidas.includes(e.modalidade); return html`<li>
        <div>${R.ICONE_MODALIDADE[e.modalidade]} ${e.nome}<small class=${ok ? 'verde' : 'vermelho'}>${R.NOME_MODALIDADE[e.modalidade]}${ok ? ' · compatível' : ' · incompatível'} · ${e.online ? 'online' : 'offline'}${e.ocupado ? ' · em entrega' : ''}</small></div>
        <button class="sec pequeno" disabled=${e.ocupado} onClick=${() => tentar(async () => { await api.opAtribuir(atribuir.entrega.id, e.id); setAtribuir(null); }, 'Entrega atribuída')}>Atribuir</button></li>`; })}</ul>
    <//>`}`;
}

function Indicadores({ api }) {
  const [k] = useDados(api, () => api.indicadores());
  if (!k) return html`<div class="carregando">Carregando…</div>`;
  const m = (v) => (v == null ? '—' : `${v.toLocaleString('pt-BR')} min`);
  return html`
    <p class="dica">Indicadores do piloto (seção 10 do plano). Meta de referência: conclusão ≥ 95%, aceite da loja abaixo de 3 min, aceite do entregador abaixo de 2 min.</p>
    <div class="cartoes-numeros">
      <div><small>Pedidos criados</small><strong>${k.criados}</strong><span>${k.em_andamento} em andamento</span></div>
      <div><small>Taxa de conclusão</small><strong>${k.taxa_conclusao == null ? '—' : (k.taxa_conclusao * 100).toFixed(0) + '%'}</strong><span>${k.concluidos} entregues · ${k.falhas} falhas</span></div>
      <div><small>Cancelados / recusados</small><strong>${k.cancelados}</strong></div>
      <div><small>GMV entregue</small><strong>${brl(k.gmv)}</strong></div>
      <div><small>Aceite da loja (média)</small><strong>${m(k.min_aceite_loja)}</strong></div>
      <div><small>Preparo (média)</small><strong>${m(k.min_preparo)}</strong></div>
      <div><small>Aceite do entregador</small><strong>${m(k.min_aceite_entregador)}</strong><span>desde o aceite da loja</span></div>
      <div><small>Tempo total até entregar</small><strong>${m(k.min_total)}</strong></div>
      <div><small>Custo médio da entrega</small><strong>${k.custo_medio_entrega == null ? '—' : brl(k.custo_medio_entrega)}</strong></div>
      <div><small>Intervenções abertas</small><strong>${k.intervencoes}</strong></div>
      <div><small>Ocorrências abertas</small><strong>${k.ocorrencias_abertas}</strong></div>
      <div><small>Repasses pendentes</small><strong>${brl(k.repasses_pendentes)}</strong><span>loja → entregador</span></div>
      <div><small>Receita recorrente (assinaturas)</small><strong>${brl(k.assinaturas_mrr)}</strong><span>por mês</span></div>
    </div>`;
}

function Cadastros({ api }) {
  const [c] = useDados(api, () => api.cadastros());
  const [editar, setEditar] = useState(null);
  const [dados, setDados] = useState(null);
  if (!c) return html`<div class="carregando">Carregando…</div>`;
  const botoes = (tipo, x) => html`<div class="acoes">
    ${x.status !== 'aprovado' && html`<button class="pri pequeno" onClick=${() => tentar(() => api.opStatus(tipo, x.id, 'aprovado'), 'Aprovado')}>Aprovar</button>`}
    ${x.status === 'pendente' && html`<button class="perigo pequeno" onClick=${() => { const m = prompt('Motivo da recusa:'); if (m) tentar(() => api.opStatus(tipo, x.id, 'recusado', m), 'Recusado'); }}>Recusar</button>`}
    ${x.status === 'aprovado' && html`<button class="link vermelho" onClick=${() => { const m = prompt('Motivo da suspensão:'); if (m) tentar(() => api.opStatus(tipo, x.id, 'suspenso', m), 'Suspenso'); }}>Suspender</button>`}</div>`;
  const ST = { incompleto: 'incompleto', aguardando_verificacao: 'aguardando verificação', em_analise: 'em análise', aprovado: 'aprovado', recusado: 'recusado', bloqueado: 'bloqueado' };
  const comMotivo = (id, status, pergunta) => { const m = prompt(pergunta); if (m) tentar(() => api.opStatus('entregador', id, status, m), 'Status atualizado'); };
  const botoesEnt = (x) => html`<div class="acoes">
    ${['incompleto', 'aguardando_verificacao'].includes(x.status) && html`<button class="sec pequeno" onClick=${() => tentar(() => api.opStatus('entregador', x.id, 'em_analise'), 'Em análise')}>Analisar</button>`}
    ${['aguardando_verificacao', 'em_analise', 'recusado'].includes(x.status) && html`<button class="pri pequeno" onClick=${() => tentar(() => api.opStatus('entregador', x.id, 'aprovado'), 'Aprovado')}>Aprovar</button>`}
    ${['aguardando_verificacao', 'em_analise', 'incompleto'].includes(x.status) && html`<button class="perigo pequeno" onClick=${() => comMotivo(x.id, 'recusado', 'Motivo da recusa (o entregador verá):')}>Recusar</button>`}
    ${x.status !== 'bloqueado' && html`<button class="link vermelho" onClick=${() => comMotivo(x.id, 'bloqueado', 'Motivo do bloqueio:')}>Bloquear</button>`}
    ${x.status === 'bloqueado' && html`<button class="link" onClick=${() => tentar(() => api.opStatus('entregador', x.id, 'em_analise'), 'Desbloqueado: volta para análise')}>Desbloquear</button>`}
    <button class="link" onClick=${() => setDados(x)}>Dados</button></div>`;
  return html`
    <h4>Empresas</h4>
    <table class="tabela"><thead><tr><th>Empresa</th><th>Dono</th><th>Lojas</th><th>Status</th><th class="num">Assinatura</th><th class="num">Comissão</th><th></th></tr></thead><tbody>
      ${c.organizacoes.map((o) => html`<tr><td>${o.nome}${o.fundador ? html` <span class="selo verde">fundador</span>` : ''}</td><td>${o.dono}</td><td>${o.lojas}</td><td>${o.status}</td>
        <td class="num">${brl(o.assinatura_mensal)}</td><td class="num">${(o.comissao_pct * 100).toLocaleString('pt-BR')}%</td>
        <td><div class="acoes"><button class="link" onClick=${() => setEditar(o)}>Contrato</button>${botoes('organizacao', o)}</div></td></tr>`)}
    </tbody></table>
    <h4>Lojas</h4>
    <table class="tabela"><thead><tr><th>Loja</th><th>Empresa</th><th>Zona</th><th>Status</th><th></th></tr></thead><tbody>
      ${c.lojas.map((l) => html`<tr><td>${EMOJI_CATEGORIA[l.categoria]} ${l.nome}</td><td>${l.organizacao}</td><td>${l.zona}</td><td>${l.status}</td><td>${botoes('loja', l)}</td></tr>`)}
    </tbody></table>
    <h4>Entregadores</h4>
    <table class="tabela"><thead><tr><th>Nome</th><th>Modalidade</th><th>Documentos</th><th>Entregas</th><th>Status</th><th></th></tr></thead><tbody>
      ${c.entregadores.map((e) => html`<tr><td>${e.nome}</td><td>${R.ICONE_MODALIDADE[e.modalidade]} ${R.NOME_MODALIDADE[e.modalidade]}${e.placa ? ' · ' + e.placa : ''}</td>
        <td>${e.docs.map((d) => html`<span class=${'selo ' + (d.status === 'aprovado' ? 'verde' : 'amarelo')} title=${d.status}>${d.tipo.replace('_', ' ')}</span>`)}
          ${e.docs.some((d) => d.status === 'pendente') && html`<button class="link" onClick=${() => Promise.all(e.docs.filter((d) => d.status === 'pendente').map((d) => api.opStatus('documento', d.id, 'aprovado')))}>aprovar docs</button>`}</td>
        <td>${e.entregas_concluidas}</td><td>${ST[e.status] || e.status}${e.motivo_status ? html`<br /><small class="dica">${e.motivo_status}</small>` : ''}</td><td>${botoesEnt(e)}</td></tr>`)}
    </tbody></table>
    ${editar && html`<${Contrato} api=${api} o=${editar} fechar=${() => setEditar(null)} />`}
    ${dados && html`<${Modal} titulo=${'Cadastro · ' + dados.nome} aoFechar=${() => setDados(null)}>
      <p class="dica">Dados pessoais visíveis só para a operação VIZIN (LGPD). Clientes e lojas nunca veem.</p>
      ${dados.dados ? html`<dl class="resumo">${[['Nome completo', 'nome_completo'], ['CPF', 'cpf'], ['Nascimento', 'nascimento'], ['Telefone', 'telefone'], ['E-mail', 'email'], ['CEP', 'cep'], ['Endereço', 'logradouro'], ['Número', 'numero'], ['Complemento', 'complemento'], ['Bairro', 'bairro'], ['Cidade', 'cidade']].map(([t, k]) => html`<dt>${t}</dt><dd>${dados.dados[k] || '—'}</dd>`)}</dl>`
        : html`<p>Sem dados pessoais registrados.</p>`}<//>`}`;
}

function Contrato({ api, o, fechar }) {
  const [d, setD] = useState({ assinatura_mensal: o.assinatura_mensal, comissao_pct: o.comissao_pct * 100, condicao_ate: o.condicao_ate || '', fundador: o.fundador });
  return html`<${Modal} titulo=${'Contrato · ' + o.nome} aoFechar=${fechar}>
    <label>Assinatura mensal (R$)<input type="number" step="1" value=${d.assinatura_mensal} onInput=${(e) => setD({ ...d, assinatura_mensal: +e.target.value })} /></label>
    <label>Comissão por pedido (%)<input type="number" step="0.5" value=${d.comissao_pct} onInput=${(e) => setD({ ...d, comissao_pct: +e.target.value })} /></label>
    <label>Condição especial até<input type="date" value=${d.condicao_ate} onInput=${(e) => setD({ ...d, condicao_ate: e.target.value })} /></label>
    <label class="check"><input type="checkbox" checked=${d.fundador} onChange=${(e) => setD({ ...d, fundador: e.target.checked })} /> Parceiro fundador</label>
    <p class="dica">A comissão vale para pedidos novos; pedidos já feitos mantêm o percentual congelado.</p>
    <button class="pri largo" onClick=${() => tentar(async () => { await api.atualizarEmpresa(o.id, { ...d, comissao_pct: d.comissao_pct / 100, condicao_ate: d.condicao_ate || null }); fechar(); }, 'Contrato atualizado')}>Salvar</button>
  <//>`;
}

function Ocorrencias({ api }) {
  const [lista] = useDados(api, () => api.ocorrencias());
  if (lista === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!lista.length) return html`<${Vazio} icone="✅" titulo="Nenhuma ocorrência" />`;
  return html`<div class="lista-pedidos">${lista.map((o) => html`<article class="card-pedido">
    <header><strong>#${o.codigo} · ${R.OCORRENCIAS[o.tipo]}</strong><span class=${'selo ' + (o.status === 'resolvida' ? 'verde' : 'vermelho')}>${o.status}</span></header>
    <span class="meta">${o.loja} · aberta por ${o.autor} (${o.papel_autor}) às ${hora(o.criado_em)}</span>
    <p>${o.descricao}</p>
    ${o.resolucao ? html`<span class="meta verde">Resolução: ${o.resolucao}</span>`
      : html`<div class="acoes"><button class="sec pequeno" onClick=${() => { const r = prompt('Como foi resolvido?'); if (r) tentar(() => api.opResolver(o.id, r), 'Ocorrência resolvida'); }}>Resolver</button></div>`}
  </article>`)}</div>`;
}

function Zonas({ api }) {
  const zonas = api.zonas();
  const [id, setId] = useState(zonas[0].id);
  const z = zonas.find((x) => x.id === id);
  const [texto, setTexto] = useState(JSON.stringify(z.regras, null, 2));
  const [status, setStatus] = useState(z.status);
  useEffect(() => { setTexto(JSON.stringify(z.regras, null, 2)); setStatus(z.status); }, [id]);
  let r = z.regras; try { r = JSON.parse(texto); } catch { }
  const limite = (m, k, v) => { const j = JSON.parse(texto); j[k][m] = +v; setTexto(JSON.stringify(j, null, 2)); };
  return html`<div class="grade-2">
    <div class="caixa">
      <div class="chips">${zonas.map((x) => html`<button class=${x.id === id ? 'on' : ''} onClick=${() => setId(x.id)}>${x.nome}</button>`)}</div>
      <label>Status da zona<select value=${status} onChange=${(e) => setStatus(e.target.value)}><option value="planejada">Planejada (só aparece "em breve")</option><option value="ativa">Ativa (aceita pedidos)</option><option value="pausada">Pausada</option></select></label>
      <label>Regras (JSON)<textarea class="regras-json" value=${texto} onInput=${(e) => setTexto(e.target.value)} /></label>
      <button class="pri" onClick=${() => tentar(async () => { let j; try { j = JSON.parse(texto); } catch { throw new Error('JSON inválido'); } await api.salvarZona(id, j, status); }, 'Zona atualizada')}>Salvar zona</button>
      <p class="dica">Mudanças valem para pedidos novos. O polígono da zona é aproximado e deve ser redesenhado com a microzona real.</p>
    </div>
    <div class="caixa">
      <h3>Resumo das regras</h3>
      <dl class="resumo">
        <dt>Taxa de entrega</dt><dd>${brl(r.taxa_entrega.base)} + ${brl(r.taxa_entrega.por_km)}/km (mín ${brl(r.taxa_entrega.minimo)}, máx ${brl(r.taxa_entrega.maximo)})</dd>
        <dt>Entregador recebe</dt><dd>${r.remuneracao.pct_taxa * 100}% da taxa, mínimo ${brl(r.remuneracao.minimo)}</dd>
        <dt>Falha sem culpa</dt><dd>${r.remuneracao.falha_pct * 100}% da remuneração</dd>
        <dt>Oferta</dt><dd>${r.oferta.grupo} por vez · ${r.oferta.segundos}s · ${r.oferta.rodadas} rodadas · raio +${r.oferta.expansao * 100}%</dd>
        <dt>Novato</dt><dd>até ${brl(r.novato.valor_maximo)} nas primeiras ${r.novato.entregas} entregas</dd>
        <dt>Prazo de aceite da loja</dt><dd>${r.loja.prazo_aceite_min} min (alerta)</dd>
      </dl>
      <h4>Limites por modalidade</h4><p class="dica">Edite e clique em "Salvar zona". A pé: ${r.a_pe?.exige_pagamento_app !== false ? 'só com pagamento pelo app aprovado' : 'sem exigência de pagamento pelo app'}. Distância medida pela rota real quando disponível.</p>
      <table class="tabela"><thead><tr><th>Modalidade</th><th class="num">Até km</th><th class="num">Carga kg</th><th class="num">Raio busca km</th></tr></thead><tbody>
        ${R.MODALIDADES.map((m) => html`<tr class=${r.modalidades_ativas.includes(m) ? '' : 'dica'}><td>${R.ICONE_MODALIDADE[m]} ${R.NOME_MODALIDADE[m]}${r.modalidades_ativas.includes(m) ? '' : ' (desligada)'}</td>
          <td class="num"><input class="num-curto" type="number" step="0.1" min="0" value=${r.limite_km[m]} onInput=${(e) => limite(m, 'limite_km', e.target.value)} aria-label=${'Distância máxima ' + R.NOME_MODALIDADE[m]} /></td>
          <td class="num"><input class="num-curto" type="number" step="0.5" min="0" value=${r.carga_max_kg[m]} onInput=${(e) => limite(m, 'carga_max_kg', e.target.value)} aria-label=${'Carga máxima ' + R.NOME_MODALIDADE[m]} /></td>
          <td class="num"><input class="num-curto" type="number" step="0.1" min="0" value=${r.raio_busca_km[m]} onInput=${(e) => limite(m, 'raio_busca_km', e.target.value)} aria-label=${'Raio de busca ' + R.NOME_MODALIDADE[m]} /></td></tr>`)}
      </tbody></table>
    </div>
  </div>`;
}

function Livro({ api }) {
  const [l] = useDados(api, () => api.lancamentos());
  if (l === undefined) return html`<div class="carregando">Carregando…</div>`;
  if (!l.length) return html`<${Vazio} icone="📒" titulo="Sem lançamentos">Os lançamentos aparecem quando um pedido é entregue, falha ou tem pagamento confirmado.<//>`;
  return html`<p class="dica">Livro imutável: nada é apagado; correções entram como lançamento de compensação. "Previsto" = devido; "realizado" = confirmado por quem recebeu.</p>
    <table class="tabela"><thead><tr><th>Pedido</th><th>De</th><th>Para</th><th>Tipo</th><th>Natureza</th><th class="num">Valor</th><th>Hora</th></tr></thead><tbody>
    ${l.map((x) => html`<tr><td>#${x.codigo}</td><td>${x.de.split(':')[0]}</td><td>${x.para.split(':')[0]}</td><td>${x.tipo.replace(/_/g, ' ')}</td><td>${x.natureza}</td><td class="num">${brl(x.valor)}</td><td>${hora(x.criado_em)}</td></tr>`)}
  </tbody></table>`;
}

function Simulador({ api }) {
  const r = api.regras();
  const [kmLinha, setKm] = useState(1.5);
  const [peso, setPeso] = useState(5);
  const [sub, setSub] = useState(60);
  const [lojasN, setLojasN] = useState(8);
  const [pedidosDia, setPedidosDia] = useState(25);
  const [assin, setAssin] = useState(149);
  const kmR = Math.round(kmLinha * r.taxa_entrega.fator_rota * 100) / 100;
  const taxa = R.taxaEntrega(kmR, r);
  const rem = R.valorEntregador(taxa, r);
  const mods = R.modalidadesPermitidas(kmR, peso, [], r);
  const mrr = lojasN * assin;
  return html`<div class="grade-2 simulador">
    <div class="caixa">
      <h3>Um pedido</h3>
      <label>Distância em linha reta: ${km(kmLinha)} (rota ≈ ${km(kmR)})<input type="range" min="0.2" max="8" step="0.1" value=${kmLinha} onInput=${(e) => setKm(+e.target.value)} /></label>
      <label>Peso: ${peso} kg<input type="range" min="0.5" max="40" step="0.5" value=${peso} onInput=${(e) => setPeso(+e.target.value)} /></label>
      <label>Produtos: ${brl(sub)}<input type="range" min="10" max="300" step="5" value=${sub} onInput=${(e) => setSub(+e.target.value)} /></label>
      <dl class="resumo">
        <dt>Taxa de entrega</dt><dd>${brl(taxa)}</dd>
        <dt>Entregador recebe</dt><dd class="verde">${brl(rem)}</dd>
        <dt>Total para o cliente (se ele paga a entrega)</dt><dd>${brl(sub + taxa)}</dd>
        <dt>Pode levar</dt><dd>${mods.length ? mods.map((m) => R.ICONE_MODALIDADE[m]).join(' ') : html`<span class="vermelho">só entrega própria</span>`}</dd>
      </dl>
    </div>
    <div class="caixa">
      <h3>Receita do VIZIN no piloto</h3>
      <label>Lojas assinantes: ${lojasN}<input type="range" min="1" max="60" value=${lojasN} onInput=${(e) => setLojasN(+e.target.value)} /></label>
      <label>Assinatura média: ${brl(assin)}<input type="range" min="49" max="399" step="10" value=${assin} onInput=${(e) => setAssin(+e.target.value)} /></label>
      <label>Pedidos por dia (todas as lojas): ${pedidosDia}<input type="range" min="1" max="500" value=${pedidosDia} onInput=${(e) => setPedidosDia(+e.target.value)} /></label>
      <dl class="resumo">
        <dt>Assinaturas por mês</dt><dd>${brl(mrr)}</dd>
        <dt>Entregas por mês</dt><dd>${(pedidosDia * 30).toLocaleString('pt-BR')}</dd>
        <dt>Ganho dos entregadores no mês</dt><dd>${brl(pedidosDia * 30 * rem)}</dd>
        <dt>Comissão (0% no piloto)</dt><dd>${brl(0)}</dd>
      </dl>
      <p class="dica">No piloto a receita é só assinatura; comissão por pedido entra quando validada em contrato.</p>
    </div>
  </div>`;
}
