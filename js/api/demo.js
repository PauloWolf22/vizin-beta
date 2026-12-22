// VIZIN · modo demonstração: o "backend" roda no navegador.
// IndexedDB guarda os dados; navigator.locks serializa as escritas entre abas (aceite atômico);
// BroadcastChannel avisa as outras abas (tempo real). Mesma interface de api/supabase.js.
// As regras de estado espelham supabase/migrations/002_regras.sql.

import * as R from '../regras.js';

const DB = 'vizin-demo';
const CANAL = new BroadcastChannel('vizin-demo');
const ouvintes = new Set();
let S = null;
let usuarioId = sessionStorage.getItem('vizin-usuario');

// ---------- armazenamento ---------------------------------------------------
const idb = () => new Promise((ok, erro) => {
  const q = indexedDB.open(DB, 1);
  q.onupgradeneeded = () => q.result.createObjectStore('kv');
  q.onsuccess = () => ok(q.result); q.onerror = () => erro(q.error);
});
const ler = async () => { const db = await idb(); return new Promise((ok) => { const q = db.transaction('kv').objectStore('kv').get('estado'); q.onsuccess = () => ok(q.result || null); }); };
const gravar = async (e) => { const db = await idb(); return new Promise((ok, erro) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(e, 'estado'); tx.oncomplete = ok; tx.onerror = () => erro(tx.error); }); };

const uid = () => crypto.randomUUID();
const agora = () => new Date().toISOString();
const r2 = (v) => Math.round(v * 100) / 100;
const falha = (m) => { throw new Error(m); };
const avisar = () => ouvintes.forEach((cb) => cb());

async function transacao(fn) {
  return navigator.locks.request('vizin-db', async () => {
    S = (await ler()) || semente();
    const r = await fn(S);
    await gravar(S);
    CANAL.postMessage('mudou');
    avisar();
    return r;
  });
}
CANAL.onmessage = async () => { S = (await ler()) || S; avisar(); };

// Conta de teste: cliente + gerente da loja fundadora + entregador de moto aprovado, para ver todas as áreas.
// Entra também em dados de demonstração já existentes (sem apagar nada).
function adicionarTeste(s) {
  if (s.usuarios.some((u) => u.id === 'u-teste')) return false;
  s.usuarios.push({ id: 'u-teste', nome: 'Conta de teste (todas as áreas)', grupo: 'Teste', telefone: '(61) 9 0000-0000', operador: false,
    local: { lat: -15.8145, lng: -48.0605 }, endereco: 'QNA 10, casa 1 — Taguatinga Norte' });
  s.membros.push({ organizacao_id: 'o-fundador', usuario_id: 'u-teste', papel: 'gerente' });
  s.entregadores.push({ id: 'u-teste', zona_id: 'z-tag-norte', modalidade: 'moto', placa: 'TST1E23', status: 'aprovado', motivo_status: null,
    online: false, local: null, entregas_concluidas: 0, idade_verificada: true, termos_versao: 'v1', termos_aceitos_em: agora(),
    dados: { cpf: '***.***.***-00', nascimento: '1995-01-01' },
    documentos: [{ id: uid(), tipo: 'documento_foto', path: null, status: 'aprovado' }, { id: uid(), tipo: 'selfie', path: null, status: 'aprovado' }], criado_em: agora() });
  return true;
}

// Capas de exemplo das lojas do piloto (fotos que vêm com o site). Só preenche quando a loja ainda não tem capa.
const CAPAS = { 'l-dist': 'img/distribuidora.jpg', 'l-padaria': 'img/comercio.jpg' };
function aplicarCapas(s) {
  let mudou = false;
  for (const l of s.lojas) if (!l.capa_path && CAPAS[l.id]) { l.capa_path = CAPAS[l.id]; mudou = true; }
  return mudou;
}

// ---------- dados iniciais (Taguatinga Norte) -----------------------------------
function semente() {
  const tn = { id: 'z-tag-norte', nome: 'Taguatinga Norte', cidade: 'Brasília', uf: 'DF', status: 'ativa', centro: { lat: -15.8150, lng: -48.0600 },
    area: [[-15.7950, -48.0900], [-15.7950, -48.0300], [-15.8330, -48.0300], [-15.8330, -48.0900]], regras: structuredClone(R.REGRAS_PADRAO) };
  const ts = { id: 'z-tag-sul', nome: 'Taguatinga Sul', cidade: 'Brasília', uf: 'DF', status: 'planejada', centro: { lat: -15.8500, lng: -48.0450 },
    area: [[-15.8330, -48.0800], [-15.8330, -48.0200], [-15.8700, -48.0200], [-15.8700, -48.0800]], regras: structuredClone(R.REGRAS_PADRAO) };
  const u = (id, nome, grupo, lat, lng, endereco = '', extra = {}) => ({ id, nome, grupo, telefone: '(61) 9 0000-0000', operador: false, local: lat ? { lat, lng } : null, endereco, ...extra });
  const usuarios = [
    u('u-ana', 'Ana', 'Clientes', -15.8140, -48.0610, 'QNA 12, casa 8 — Taguatinga Norte'),
    u('u-marcos', 'Marcos (mais longe)', 'Clientes', -15.8000, -48.0750, 'QND 40, lote 15, ap. 302'),
    u('u-julia', 'Júlia (Taguatinga Sul)', 'Clientes', -15.8500, -48.0450, 'QSD 23, casa 4'),
    u('u-roberto', 'Roberto (dono da distribuidora e da ótica)', 'Parceiro fundador', -15.8120, -48.0580),
    u('u-carla', 'Carla (atendente da distribuidora)', 'Parceiro fundador', -15.8120, -48.0580),
    u('u-sonia', 'Sônia (padaria convidada)', 'Outro parceiro', -15.8200, -48.0650),
    u('u-lucas', 'Lucas (bicicleta)', 'Entregadores', -15.8130, -48.0570),
    u('u-bia', 'Bia (bicicleta elétrica, novata)', 'Entregadores', -15.8180, -48.0620),
    u('u-rafa', 'Rafa (moto)', 'Entregadores', -15.8050, -48.0700),
    u('u-diego', 'Diego (carro)', 'Entregadores', -15.8000, -48.0450),
    u('u-paula', 'Paula (bicicleta, em análise)', 'Entregadores', -15.8100, -48.0500),
    u('u-op', 'Operador VIZIN', 'VIZIN', -15.8150, -48.0600, '', { operador: true }),
  ];
  const organizacoes = [
    { id: 'o-fundador', nome: 'Parceiro Fundador Ltda.', documento: '00.000.000/0001-00', status: 'aprovado', fundador: true, assinatura_mensal: 149, comissao_pct: 0, condicao_ate: '2027-06-30', criado_em: agora() },
    { id: 'o-padaria', nome: 'Padaria Exemplo ME', documento: '11.111.111/0001-11', status: 'aprovado', fundador: false, assinatura_mensal: 249, comissao_pct: 0, condicao_ate: null, criado_em: agora() },
  ];
  const membros = [
    { organizacao_id: 'o-fundador', usuario_id: 'u-roberto', papel: 'dono' },
    { organizacao_id: 'o-fundador', usuario_id: 'u-carla', papel: 'atendente' },
    { organizacao_id: 'o-padaria', usuario_id: 'u-sonia', papel: 'dono' },
  ];
  const semana = (ini, fim, domingo = null) => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, d === 0 ? domingo : [ini, fim]]));
  const loja = (id, org, nome, categoria, lat, lng, extra = {}) => ({
    id, organizacao_id: org, zona_id: 'z-tag-norte', nome, categoria, descricao: '', telefone: '(61) 3000-0000', endereco: 'Taguatinga Norte',
    local: { lat, lng }, raio_atendimento_km: 5, horarios: {}, tempo_preparo_padrao_min: 15, pedido_minimo: 0,
    metodos_pagamento: ['pix_loja'], chave_pix: '', quem_paga_entrega: 'cliente', entrega_propria: 'quando_necessario',
    logo_path: null, capa_path: null, aberta: true, status: 'aprovado', criado_em: agora(), ...extra,
  });
  const lojas = [
    loja('l-dist', 'o-fundador', 'Distribuidora Parceira', 'distribuidora', -15.8120, -48.0580, {
      descricao: 'Água, gás, bebidas e gelo', metodos_pagamento: ['pix_loja', 'dinheiro_entrega'], chave_pix: 'pix@distribuidora.exemplo',
      tempo_preparo_padrao_min: 10, horarios: semana('07:00', '22:00', ['08:00', '14:00']) }),
    loja('l-otica', 'o-fundador', 'Ótica Parceira', 'otica', -15.8160, -48.0560, {
      descricao: 'Óculos, lentes e acessórios', status: 'pendente', aberta: false, chave_pix: 'pix@otica.exemplo', tempo_preparo_padrao_min: 30 }),
    loja('l-padaria', 'o-padaria', 'Padaria Exemplo', 'padaria', -15.8200, -48.0650, {
      descricao: 'Pão quente o dia todo', chave_pix: 'pix@padaria.exemplo', quem_paga_entrega: 'loja', pedido_minimo: 25, entrega_propria: 'nunca' }),
  ];
  const categorias = [];
  const cat = (loja, nome, ordem) => { const c = { id: uid(), loja_id: loja, nome, ordem }; categorias.push(c); return c.id; };
  const cAgua = cat('l-dist', 'Água', 0), cBeb = cat('l-dist', 'Bebidas', 1), cGas = cat('l-dist', 'Gás', 2), cOut = cat('l-dist', 'Gelo e carvão', 3);
  const cOc = cat('l-otica', 'Óculos', 0), cLen = cat('l-otica', 'Lentes e acessórios', 1);
  const cPao = cat('l-padaria', 'Pães', 0), cDoce = cat('l-padaria', 'Doces', 1);
  const p = (loja, categoria_id, nome, preco, peso_kg, extra = {}) => ({ id: uid(), loja_id: loja, categoria_id, nome, descricao: '', preco, preco_promocional: null,
    peso_kg, restricao: null, disponivel: true, estoque: null, ordem: 0, imagens: [], ...extra });
  const produtos = [
    p('l-dist', cAgua, 'Água mineral galão 20 L (troca do vasilhame)', 14, 20, { descricao: 'Pesado: vai de moto ou carro' }),
    p('l-dist', cAgua, 'Água mineral 500 ml — fardo com 12', 18, 6.5),
    p('l-dist', cBeb, 'Cerveja lata 350 ml — fardo com 12', 42, 4.5, { restricao: 'alcool' }),
    p('l-dist', cBeb, 'Refrigerante 2 L', 9, 2.1),
    p('l-dist', cBeb, 'Refrigerante 2 L — fardo com 6', 48, 12.6),
    p('l-dist', cGas, 'Gás de cozinha P13', 115, 13, { restricao: 'transporte_especial', descricao: 'Entregue pela equipe da distribuidora' }),
    p('l-dist', cOut, 'Gelo em cubos 5 kg', 10, 5),
    p('l-dist', cOut, 'Carvão 3 kg', 22, 3),
    p('l-otica', cOc, 'Óculos de sol polarizado', 189, 0.3),
    p('l-otica', cLen, 'Solução multiuso 360 ml', 39, 0.4),
    p('l-otica', cLen, 'Lentes de contato mensais (caixa)', 120, 0.1, { restricao: 'receita' }),
    p('l-padaria', cPao, 'Pão francês (10 un.)', 8.5, 0.6),
    p('l-padaria', cPao, 'Pão de queijo (12 un.)', 16, 0.5),
    p('l-padaria', cDoce, 'Bolo de cenoura com chocolate', 28, 1.2),
  ];
  const ent = (id, modalidade, extra = {}) => ({ id, zona_id: 'z-tag-norte', modalidade, placa: ['moto', 'carro'].includes(modalidade) ? 'ABC1D23' : null,
    status: 'aprovado', motivo_status: null, online: false, local: null, entregas_concluidas: 14, idade_verificada: true,
    termos_versao: 'v1', termos_aceitos_em: agora(), dados: { cpf: '***.***.***-00', nascimento: '1995-01-01' },
    documentos: [{ id: uid(), tipo: 'documento_foto', path: null, status: 'aprovado' }, { id: uid(), tipo: 'selfie', path: null, status: 'aprovado' }], criado_em: agora(), ...extra });
  const entregadores = [
    ent('u-lucas', 'bicicleta'),
    ent('u-bia', 'bike_eletrica', { entregas_concluidas: 2, idade_verificada: false }),
    ent('u-rafa', 'moto'),
    ent('u-diego', 'carro'),
    ent('u-paula', 'bicicleta', { status: 'pendente', entregas_concluidas: 0, idade_verificada: false,
      documentos: [{ id: uid(), tipo: 'documento_foto', path: null, status: 'pendente' }, { id: uid(), tipo: 'selfie', path: null, status: 'pendente' }] }),
  ];
  const s = { versao: 2, zonas: [tn, ts], usuarios, organizacoes, membros, lojas, categorias, produtos, entregadores,
    pedidos: [], entregas: [], ofertas: [], eventos: [], pagamentos: [], lancamentos: [], repasses: [], ocorrencias: [], fotos: {}, seq: 1000 };
  adicionarTeste(s); aplicarCapas(s);
  return s;
}

// ---------- ajudantes ---------------------------------------------------------------
const eu = () => S.usuarios.find((x) => x.id === usuarioId) || null;
const exigir = () => eu() || falha('Faça login');
const zona = (id) => S.zonas.find((z) => z.id === id);
const regras = (zonaId) => zona(zonaId).regras;
const papelEm = (orgId, uId = usuarioId) => S.membros.find((m) => m.organizacao_id === orgId && m.usuario_id === uId)?.papel || null;
const ehMembro = (orgId, papeis = ['dono', 'gerente', 'atendente']) => papeis.includes(papelEm(orgId));
const ehOperador = () => !!eu()?.operador;
const exigirOperador = () => ehOperador() || falha('Apenas operadores VIZIN');
const lojaPorId = (id) => S.lojas.find((l) => l.id === id);
const orgPorId = (id) => S.organizacoes.find((o) => o.id === id);
const entregaDoPedido = (pid) => S.entregas.find((e) => e.pedido_id === pid);
const pedidoPorId = (id) => S.pedidos.find((p) => p.id === id);
const nome = (id) => S.usuarios.find((x) => x.id === id)?.nome?.replace(/ \(.*\)/, '') || '';
const evento = (pedidoId, tipo, dados = null) => S.eventos.push({ id: S.eventos.length + 1, pedido_id: pedidoId, tipo, ator_id: usuarioId, dados, criado_em: agora() });
const lancar = (pedido_id, de, para, tipo, valor, natureza, historico) =>
  S.lancamentos.push({ id: S.lancamentos.length + 1, pedido_id, de, para, tipo, valor: r2(valor), natureza, historico, criado_em: agora() });
const zonaDoPonto = (p) => (p ? S.zonas.find((z) => R.dentroDaArea(p, z.area)) || null : null);
const lojaVisivel = (l) => l.status === 'aprovado' && orgPorId(l.organizacao_id)?.status === 'aprovado';
const lojaAbertaAgora = (l) => l.aberta && R.noHorario(l.horarios);

function pedidoDaLoja(id) {
  const p = pedidoPorId(id);
  if (!p || !(ehMembro(p.organizacao_id) || ehOperador())) falha('Pedido não encontrado');
  return p;
}

// ---------- distribuição de ofertas (fn_despachar / processar_ofertas) ------------------
function despachar(en) {
  if (en.status !== 'ofertando') return 0;
  const ped = pedidoPorId(en.pedido_id), l = lojaPorId(ped.loja_id), r = regras(ped.zona_id);
  const ocupados = new Set([
    ...S.ofertas.filter((o) => o.status === 'pendente').map((o) => o.entregador_id),
    ...S.entregas.filter((x) => ['atribuida', 'coletada'].includes(x.status)).map((x) => x.entregador_id),
  ]);
  const jaOfertados = new Set(S.ofertas.filter((o) => o.entrega_id === en.id).map((o) => o.entregador_id));
  const candidatos = S.entregadores
    .filter((e) => e.zona_id === ped.zona_id && !ocupados.has(e.id) && !jaOfertados.has(e.id))
    .map((e) => ({ e, el: R.elegibilidade(e, en, ped, l, r) }))
    .filter((c) => c.el.ok)
    .sort((a, b) => a.el.distancia - b.el.distancia)
    .slice(0, r.oferta.grupo);
  const expira = new Date(Date.now() + r.oferta.segundos * 1000).toISOString();
  for (const c of candidatos) {
    S.ofertas.push({ id: uid(), entrega_id: en.id, entregador_id: c.e.id, rodada: en.rodada, distancia_km: c.el.distancia,
      valor: en.valor_entregador, status: 'pendente', enviada_em: agora(), expira_em: expira, respondida_em: null });
  }
  en.rodada_em = agora();
  evento(ped.id, 'oferta_enviada', { rodada: en.rodada, entregadores: candidatos.map((c) => nome(c.e.id)) });
  return candidatos.length;
}

function processarOfertas() {
  let mudou = false;
  for (const o of S.ofertas) {
    if (o.status === 'pendente' && Date.parse(o.expira_em) < Date.now()) { o.status = 'expirada'; o.respondida_em = agora(); mudou = true; }
  }
  for (const en of S.entregas.filter((x) => x.status === 'ofertando')) {
    if (S.ofertas.some((o) => o.entrega_id === en.id && o.status === 'pendente')) continue;
    const ped = pedidoPorId(en.pedido_id), r = regras(ped.zona_id);
    // sem ninguém elegível: espera alguns segundos entre rodadas para dar tempo de alguém ficar online
    if (Date.now() - Date.parse(en.rodada_em) < 5000) continue;
    if (en.rodada + 1 >= r.oferta.rodadas) {
      en.status = 'intervencao'; evento(ped.id, 'intervencao', { motivo: 'sem aceite após todas as rodadas' });
    } else { en.rodada++; despachar(en); }
    mudou = true;
  }
  return mudou;
}

function liquidar(ped, fator) {
  if (S.lancamentos.some((l) => l.pedido_id === ped.id && l.natureza === 'previsto')) return;
  const en = entregaDoPedido(ped.id);
  if (ped.status === 'entregue') {
    lancar(ped.id, 'cliente:' + ped.cliente_id, 'loja:' + ped.loja_id, 'produtos', ped.subtotal, 'previsto', 'Produtos');
    lancar(ped.id, 'cliente:' + ped.cliente_id, 'loja:' + ped.loja_id, 'taxa_entrega', ped.taxa_entrega_cliente, 'previsto', 'Taxa de entrega cobrada do cliente');
    if (ped.comissao_valor > 0) lancar(ped.id, 'loja:' + ped.loja_id, 'vizin', 'comissao', ped.comissao_valor, 'previsto', 'Comissão contratual');
  }
  if (en && en.status !== 'propria' && en.entregador_id) {
    const v = r2(en.valor_entregador * fator);
    if (v > 0) {
      lancar(ped.id, 'loja:' + ped.loja_id, 'entregador:' + en.entregador_id, 'remuneracao_entregador', v, 'previsto',
        fator < 1 ? 'Remuneração parcial (falha sem culpa do entregador)' : 'Remuneração da entrega');
      S.repasses.push({ id: uid(), pedido_id: ped.id, entrega_id: en.id, organizacao_id: ped.organizacao_id, entregador_id: en.entregador_id,
        valor: v, status: 'pendente', pago_em: null, confirmado_em: null, criado_em: agora() });
    }
  }
}

function cancelar(ped, motivo, status = 'cancelado') {
  ped.status = status; ped.cancelado_em = agora(); ped.motivo = motivo;
  const en = entregaDoPedido(ped.id);
  if (en) { en.status = 'cancelada'; S.ofertas.filter((o) => o.entrega_id === en.id && o.status === 'pendente').forEach((o) => { o.status = 'encerrada'; o.respondida_em = agora(); }); }
  for (const it of ped.itens) { const pr = S.produtos.find((x) => x.id === it.produto_id); if (pr && pr.estoque != null) pr.estoque += it.quantidade; }
  for (const pg of S.pagamentos.filter((x) => x.pedido_id === ped.id)) {
    if (pg.status === 'confirmado') { pg.status = 'estornado'; lancar(ped.id, 'loja:' + ped.loja_id, 'cliente:' + ped.cliente_id, 'reembolso', pg.valor, 'compensacao', 'Reembolso por cancelamento'); }
    else if (pg.status === 'pendente') pg.status = 'cancelado';
  }
  evento(ped.id, status, { motivo });
}

// visão do pedido para cada papel (o entregador só vê endereço depois de aceitar)
function verPedido(p, papel) {
  const en = entregaDoPedido(p.id);
  const base = { ...p, loja_nome: lojaPorId(p.loja_id)?.nome, entrega: en ? { ...en, entregador_nome: nome(en.entregador_id),
    entregador_modalidade: S.entregadores.find((x) => x.id === en.entregador_id)?.modalidade } : null,
    pagamento: S.pagamentos.find((x) => x.pedido_id === p.id), repasse: S.repasses.find((x) => x.pedido_id === p.id),
    eventos: S.eventos.filter((e) => e.pedido_id === p.id), ocorrencias: S.ocorrencias.filter((o) => o.pedido_id === p.id), cliente_nome: nome(p.cliente_id) };
  if (papel !== 'cliente') delete base.codigo_entrega;
  return base;
}

// ---------- API ---------------------------------------------------------------------
export const api = {
  modo: 'demo',
  async iniciar() { S = await ler(); if (!S || S.versao !== 2) { S = semente(); await gravar(S); } else if (adicionarTeste(S) | aplicarCapas(S)) await gravar(S); },
  ouvir(cb) { ouvintes.add(cb); return () => ouvintes.delete(cb); },
  async reiniciarDemo() { await transacao((s) => { Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, semente()); }); },
  async tick() {   // em produção: pg_cron chama processar_ofertas()
    const precisa = S.ofertas.some((o) => o.status === 'pendente' && Date.parse(o.expira_em) < Date.now())
      || S.entregas.some((e) => e.status === 'ofertando' && !S.ofertas.some((o) => o.entrega_id === e.id && o.status === 'pendente'));
    if (precisa) await transacao(() => processarOfertas());
  },

  // ----- sessão
  sessao: () => { const x = eu(); if (!x) return null; return { ...x, papeis: api.papeis() }; },
  papeis() {
    const x = eu(); if (!x) return [];
    const p = ['cliente'];
    if (S.membros.some((m) => m.usuario_id === x.id)) p.push('parceiro');
    if (S.entregadores.some((e) => e.id === x.id)) p.push('entregador');
    if (x.operador) p.push('operador');
    return p;
  },
  usuariosDemo: () => S.usuarios.map(({ id, nome, grupo }) => ({ id, nome, grupo })),
  async entrar(id) { usuarioId = id; sessionStorage.setItem('vizin-usuario', id); avisar(); },
  async sair() { usuarioId = null; sessionStorage.removeItem('vizin-usuario'); avisar(); },
  async atualizarMeuLocal(local, endereco) { return transacao(() => { const x = exigir(); x.local = local; if (endereco != null) x.endereco = endereco; }); },

  zonas: () => S.zonas,
  zonaDoPonto,
  regras: (zonaId) => regras(zonaId || 'z-tag-norte'),

  // ----- arquivos
  urlFoto: (path) => (path ? (path.startsWith('img/') ? path : S.fotos[path] || null) : null),   // img/… = foto de exemplo que vem com o site
  async subirFoto(lojaId, blob) {
    const dataUrl = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
    const path = `lojas/${lojaId}/${uid()}.webp`;
    await transacao(() => { const l = lojaPorId(lojaId); if (!l || !ehMembro(l.organizacao_id, ['dono', 'gerente'])) falha('Só dono ou gerente da empresa pode subir fotos'); S.fotos[path] = dataUrl; });
    return path;
  },
  async subirDocumento(blob, tipo) {
    const dataUrl = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
    return transacao(() => {
      const e = S.entregadores.find((x) => x.id === usuarioId) || falha('Faça o cadastro de entregador primeiro');
      const path = `${usuarioId}/${uid()}.webp`; S.fotos[path] = dataUrl;   // em produção: bucket privado "documentos"
      e.documentos = e.documentos.filter((d) => d.tipo !== tipo);
      e.documentos.push({ id: uid(), tipo, path, status: 'pendente' });
    });
  },

  // ----- consumidor
  async vitrine() {
    const x = eu(); const z = zonaDoPonto(x?.local);
    if (!z) return { zona: null, lojas: [] };
    const lojas = S.lojas.filter((l) => l.zona_id === z.id && lojaVisivel(l)).map((l) => ({
      ...l, km_rota: R.kmRota(l.local, x.local, z.regras), aberta_agora: lojaAbertaAgora(l),
      no_raio: R.distanciaKm(l.local, x.local) <= l.raio_atendimento_km,
    })).sort((a, b) => b.aberta_agora - a.aberta_agora || a.km_rota - b.km_rota);
    return { zona: z, lojas };
  },
  async loja(id) { const l = lojaPorId(id); return l && { ...l, aberta_agora: lojaAbertaAgora(l), organizacao: orgPorId(l.organizacao_id) }; },
  async catalogo(lojaId, { todos = false } = {}) {
    return {
      categorias: S.categorias.filter((c) => c.loja_id === lojaId).sort((a, b) => a.ordem - b.ordem),
      produtos: S.produtos.filter((p) => p.loja_id === lojaId && (todos || p.disponivel)).sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome)),
    };
  },
  async cotar(lojaId, itens) {
    const x = eu(), l = lojaPorId(lojaId);
    if (!x?.local || !l) return null;
    return R.cotarPedido({ itens, loja: l, destino: x.local, comissaoPct: orgPorId(l.organizacao_id).comissao_pct, r: regras(l.zona_id) });
  },
  async criarPedido({ lojaId, itens, metodo, observacao = '' }) {
    return transacao(() => {
      const x = exigir();
      if (!x.local) falha('Informe seu endereço');
      const l = lojaPorId(lojaId); const o = l && orgPorId(l.organizacao_id);
      if (!l || !lojaVisivel(l)) falha('Loja indisponível');
      if (!lojaAbertaAgora(l)) falha('A loja está fechada agora');
      if (!l.metodos_pagamento.includes(metodo)) falha('Forma de pagamento não aceita por esta loja');
      const z = zona(l.zona_id);
      if (z.status !== 'ativa') falha('Zona ainda não atendida');
      if (!R.dentroDaArea(x.local, z.area)) falha(`Endereço fora da zona atendida (${z.nome})`);
      if (R.distanciaKm(l.local, x.local) > l.raio_atendimento_km) falha('Endereço fora do raio de entrega da loja');
      if (!itens.length) falha('Carrinho vazio');
      const linhas = itens.map((i) => {   // preço sempre do catálogo, congelado no item
        const pr = S.produtos.find((p) => p.id === i.produto_id && p.loja_id === lojaId && p.disponivel) || falha('Produto indisponível');
        if (pr.estoque != null && pr.estoque < i.quantidade) falha(`Sem estoque suficiente: ${pr.nome}`);
        return { produto_id: pr.id, nome: pr.nome, preco_unit: pr.preco_promocional ?? pr.preco, quantidade: i.quantidade, peso_kg: pr.peso_kg, restricao: pr.restricao, observacao: i.observacao || null };
      });
      const c = R.cotarPedido({ itens: linhas, loja: l, destino: x.local, comissaoPct: o.comissao_pct, r: z.regras });
      if (c.subtotal < l.pedido_minimo) falha(`Pedido mínimo da loja: R$ ${l.pedido_minimo.toFixed(2).replace('.', ',')}`);
      if (c.sem_entregador) falha('Nenhuma modalidade de entrega pode levar este pedido (distância, peso ou restrição). Fale com a loja.');
      linhas.forEach((li) => { const pr = S.produtos.find((p) => p.id === li.produto_id); if (pr.estoque != null) pr.estoque -= li.quantidade; });
      const ped = {
        id: uid(), codigo: ++S.seq, zona_id: z.id, organizacao_id: o.id, loja_id: l.id, cliente_id: x.id, status: 'aguardando_loja',
        endereco: { texto: x.endereco, telefone: x.telefone }, destino: x.local, km_rota: c.km_rota, peso_total_kg: c.peso_total_kg,
        subtotal: c.subtotal, taxa_entrega_calculada: c.taxa_entrega_calculada, taxa_entrega_cliente: c.taxa_entrega_cliente,
        quem_paga_entrega: l.quem_paga_entrega, total_cliente: c.total_cliente, comissao_pct: o.comissao_pct, comissao_valor: c.comissao_valor,
        metodo_pagamento: metodo, previsao_preparo_min: null, observacao, motivo: null, itens: linhas,
        codigo_entrega: String(Math.floor(Math.random() * 10000)).padStart(4, '0'),
        criado_em: agora(), aceito_em: null, pronto_em: null, coletado_em: null, concluido_em: null, cancelado_em: null,
      };
      S.pedidos.push(ped);
      S.pagamentos.push({ id: uid(), pedido_id: ped.id, metodo, recebedor: 'loja', valor: ped.total_cliente, status: 'pendente', confirmado_em: null, criado_em: agora() });
      evento(ped.id, 'aguardando_loja');
      return ped;
    });
  },
  async pedidosCliente() { const x = exigir(); return S.pedidos.filter((p) => p.cliente_id === x.id).map((p) => verPedido(p, 'cliente')).sort((a, b) => b.codigo - a.codigo); },
  async cancelarCliente(id) {
    return transacao(() => {
      const p = S.pedidos.find((q) => q.id === id && q.cliente_id === usuarioId) || falha('Pedido não encontrado');
      if (p.status !== 'aguardando_loja') falha('A loja já aceitou. Abra uma ocorrência para pedir o cancelamento.');
      cancelar(p, 'Cancelado pelo cliente');
    });
  },
  async abrirOcorrencia(pedidoId, tipo, descricao) {
    return transacao(() => {
      const p = pedidoPorId(pedidoId) || falha('Pedido não encontrado');
      const en = entregaDoPedido(p.id);
      const papel = p.cliente_id === usuarioId ? 'cliente' : ehMembro(p.organizacao_id) ? 'loja' : en?.entregador_id === usuarioId ? 'entregador' : ehOperador() ? 'operador' : falha('Sem permissão');
      S.ocorrencias.push({ id: uid(), pedido_id: p.id, entrega_id: en?.id || null, aberta_por: usuarioId, papel_autor: papel, tipo, descricao, status: 'aberta', resolucao: null, criado_em: agora(), resolvida_em: null });
      evento(p.id, 'ocorrencia', { tipo });
    });
  },

  // ----- parceiro
  async minhasEmpresas() {
    const x = exigir();
    return S.membros.filter((m) => m.usuario_id === x.id).map((m) => {
      const o = orgPorId(m.organizacao_id);
      return { ...o, papel: m.papel, lojas: S.lojas.filter((l) => l.organizacao_id === o.id).map((l) => ({ ...l, aberta_agora: lojaAbertaAgora(l) })),
        membros: S.membros.filter((y) => y.organizacao_id === o.id).map((y) => ({ ...y, nome: nome(y.usuario_id) })) };
    });
  },
  async criarEmpresa({ nome: n, documento }) {
    return transacao(() => {
      const x = exigir(); if (!n?.trim()) falha('Informe o nome da empresa');
      const o = { id: uid(), nome: n.trim(), documento, status: 'pendente', fundador: false, assinatura_mensal: 0, comissao_pct: 0, condicao_ate: null, criado_em: agora() };
      S.organizacoes.push(o); S.membros.push({ organizacao_id: o.id, usuario_id: x.id, papel: 'dono' });
      return o;
    });
  },
  async adicionarMembro(orgId, usuarioIdNovo, papel) {
    return transacao(() => {
      if (!ehMembro(orgId, ['dono'])) falha('Só o dono gerencia a equipe');
      if (S.membros.some((m) => m.organizacao_id === orgId && m.usuario_id === usuarioIdNovo)) falha('Já faz parte da equipe');
      S.membros.push({ organizacao_id: orgId, usuario_id: usuarioIdNovo, papel });
    });
  },
  async salvarLoja(d) {
    return transacao(() => {
      if (!ehMembro(d.organizacao_id, ['dono', 'gerente'])) falha('Só dono ou gerente edita a loja');
      if (!d.nome?.trim()) falha('Informe o nome da loja');
      if (!d.local) falha('Marque o local da loja no mapa');
      const z = zonaDoPonto(d.local) || falha('O local da loja está fora das zonas do VIZIN');
      if (!d.metodos_pagamento?.length) falha('Escolha pelo menos uma forma de pagamento');
      if (d.metodos_pagamento.includes('pix_loja') && !d.chave_pix) falha('Informe a chave Pix da loja');
      let l = lojaPorId(d.id);
      if (l) { const { status, organizacao_id, zona_id, ...livres } = d; Object.assign(l, livres); }
      else {
        l = { raio_atendimento_km: 5, horarios: {}, tempo_preparo_padrao_min: 15, pedido_minimo: 0, quem_paga_entrega: 'cliente', entrega_propria: 'quando_necessario',
          logo_path: null, capa_path: null, descricao: '', telefone: '', ...d, id: uid(), zona_id: z.id, aberta: false, status: 'pendente', criado_em: agora() };
        S.lojas.push(l);
      }
      return l;
    });
  },
  async abrirLoja(id, aberta) {
    return transacao(() => { const l = lojaPorId(id); if (!l || !ehMembro(l.organizacao_id)) falha('Loja não encontrada'); if (l.status !== 'aprovado') falha('A loja ainda não foi aprovada pelo VIZIN'); l.aberta = aberta; });
  },
  async salvarCategoria(c) {
    return transacao(() => {
      const l = lojaPorId(c.loja_id); if (!l || !ehMembro(l.organizacao_id, ['dono', 'gerente'])) falha('Sem permissão');
      if (!c.nome?.trim()) falha('Informe o nome');
      const atual = S.categorias.find((x) => x.id === c.id);
      if (atual) Object.assign(atual, { nome: c.nome, ordem: c.ordem ?? atual.ordem });
      else S.categorias.push({ id: uid(), loja_id: c.loja_id, nome: c.nome.trim(), ordem: S.categorias.filter((x) => x.loja_id === c.loja_id).length });
    });
  },
  async salvarProduto(p) {
    return transacao(() => {
      const l = lojaPorId(p.loja_id); if (!l || !ehMembro(l.organizacao_id, ['dono', 'gerente'])) falha('Só dono ou gerente edita o catálogo');
      if (!p.nome?.trim()) falha('Informe o nome do produto');
      if (!(Number(p.preco) > 0)) falha('Preço inválido');
      if (!(Number(p.peso_kg) >= 0)) falha('Peso inválido');
      if ((p.imagens || []).length > 5) falha('Máximo de 5 fotos');
      const limpo = { ...p, preco: r2(+p.preco), preco_promocional: p.preco_promocional ? r2(+p.preco_promocional) : null, peso_kg: r2(+p.peso_kg),
        estoque: p.estoque === '' || p.estoque == null ? null : +p.estoque, restricao: p.restricao || null };
      const i = S.produtos.findIndex((x) => x.id === p.id);
      if (i >= 0) S.produtos[i] = { ...S.produtos[i], ...limpo };
      else S.produtos.push({ disponivel: true, ordem: 0, imagens: [], ...limpo, id: uid() });
    });
  },
  async apagarProduto(id) {
    return transacao(() => {
      const p = S.produtos.find((x) => x.id === id); const l = p && lojaPorId(p.loja_id);
      if (!l || !ehMembro(l.organizacao_id, ['dono', 'gerente'])) falha('Sem permissão');
      S.produtos = S.produtos.filter((x) => x.id !== id);
    });
  },
  async pedidosLoja(lojaId) {
    const l = lojaPorId(lojaId); if (!l || !ehMembro(l.organizacao_id)) return [];
    return S.pedidos.filter((p) => p.loja_id === lojaId).map((p) => verPedido(p, 'loja')).sort((a, b) => b.codigo - a.codigo);
  },
  async lojaAceitar(id, previsaoMin) {
    return transacao(() => {
      const p = pedidoDaLoja(id);
      if (p.status !== 'aguardando_loja') falha('Pedido não está aguardando aceite');
      if (!(previsaoMin >= 1 && previsaoMin <= 240)) falha('Previsão inválida');
      const l = lojaPorId(p.loja_id), r = regras(p.zona_id);
      const mods = R.modalidadesPermitidas(p.km_rota, p.peso_total_kg, p.itens.map((i) => i.restricao).filter(Boolean), r);
      p.status = 'em_preparo'; p.aceito_em = agora(); p.previsao_preparo_min = previsaoMin;
      const en = { id: uid(), pedido_id: p.id, status: l.entrega_propria === 'sempre' || !mods.length ? 'propria' : 'ofertando', entregador_id: null,
        modalidades_permitidas: mods, rodada: 0, rodada_em: agora(), valor_entregador: R.valorEntregador(p.taxa_entrega_calculada, r),
        atribuida_manual_por: null, recebedor_nome: null, criado_em: agora(), atribuida_em: null, coletada_em: null, concluida_em: null };
      S.entregas.push(en);
      evento(p.id, 'em_preparo', { previsao_min: previsaoMin });
      despachar(en);
    });
  },
  async lojaRecusar(id, motivo) {
    return transacao(() => { const p = pedidoDaLoja(id); if (p.status !== 'aguardando_loja') falha('Só é possível recusar antes de aceitar'); if (!motivo?.trim()) falha('Informe o motivo'); cancelar(p, motivo, 'recusado'); });
  },
  async lojaPronto(id) {
    return transacao(() => { const p = pedidoDaLoja(id); if (p.status !== 'em_preparo') falha('Pedido não está em preparo'); p.status = 'pronto'; p.pronto_em = agora(); evento(p.id, 'pronto'); });
  },
  async lojaCancelar(id, motivo) {
    return transacao(() => {
      const p = pedidoDaLoja(id);
      if (!['em_preparo', 'pronto'].includes(p.status)) falha('Não é possível cancelar neste estado');
      if (!motivo?.trim()) falha('Informe o motivo');
      cancelar(p, motivo);
    });
  },
  async lojaSaiu(id) {
    return transacao(() => {
      const p = pedidoDaLoja(id); const en = entregaDoPedido(p.id);
      if (p.status !== 'pronto' || en?.status !== 'propria') falha('Só para pedidos prontos com entrega própria');
      p.status = 'em_entrega'; p.coletado_em = agora(); en.coletada_em = agora(); evento(p.id, 'em_entrega', { propria: true });
    });
  },
  async lojaConcluirPropria(id, codigo, recebedor) {
    return transacao(() => {
      const p = pedidoDaLoja(id); const en = entregaDoPedido(p.id);
      if (p.status !== 'em_entrega' || en.status !== 'propria') falha('Pedido não está em entrega própria');
      if (p.codigo_entrega !== String(codigo).trim()) falha('Código incorreto');
      if (!recebedor?.trim()) falha('Informe quem recebeu');
      p.status = 'entregue'; p.concluido_em = agora(); en.concluida_em = agora(); en.recebedor_nome = recebedor; en.status = 'concluida';
      evento(p.id, 'entregue', { recebedor, propria: true }); liquidar(p, 1);
    });
  },
  async lojaConfirmarPagamento(id) {
    return transacao(() => {
      const p = pedidoDaLoja(id); const pg = S.pagamentos.find((x) => x.pedido_id === p.id && x.status === 'pendente') || falha('Nenhum pagamento pendente');
      pg.status = 'confirmado'; pg.confirmado_em = agora(); pg.confirmado_por = usuarioId;
      lancar(p.id, 'cliente:' + p.cliente_id, 'loja:' + p.loja_id, 'produtos', p.total_cliente, 'realizado', `Pagamento recebido pela loja (${R.METODOS[pg.metodo]})`);
      evento(p.id, 'pagamento_confirmado');
    });
  },
  async repassesEmpresa(orgId) {
    if (!ehMembro(orgId)) return [];
    return S.repasses.filter((x) => x.organizacao_id === orgId).map((x) => ({ ...x, entregador_nome: nome(x.entregador_id), codigo: pedidoPorId(x.pedido_id)?.codigo })).reverse();
  },
  async repassePago(id) {
    return transacao(() => {
      const rp = S.repasses.find((x) => x.id === id) || falha('Repasse não encontrado');
      if (!ehMembro(rp.organizacao_id, ['dono', 'gerente'])) falha('Só dono ou gerente registra pagamentos');
      if (rp.status !== 'pendente') falha('Repasse já registrado');
      rp.status = 'pago'; rp.pago_em = agora();
    });
  },

  // ----- entregador
  async meuEntregador() { const x = eu(); return x ? S.entregadores.find((e) => e.id === x.id) || null : null; },
  async salvarEntregador(d) {
    return transacao(() => {
      const x = exigir();
      const zonaId = zonaDoPonto(x.local)?.id || 'z-tag-norte';
      const r = regras(zonaId);
      if (!r.modalidades_ativas.includes(d.modalidade)) falha('Modalidade não disponível nesta zona');
      if (['moto', 'carro'].includes(d.modalidade) && !d.placa) falha('Moto e carro precisam de placa');
      if (!d.termos) falha('É preciso aceitar os termos de uso e as regras de segurança');
      let e = S.entregadores.find((y) => y.id === x.id);
      if (e) {
        if (e.modalidade !== d.modalidade) { e.status = 'pendente'; e.online = false; e.local = null; }   // nova modalidade volta para análise
        Object.assign(e, { modalidade: d.modalidade, placa: d.placa || null });
      } else {
        if (!d.cpf || !d.nascimento) falha('Informe CPF e data de nascimento');
        const idade = (Date.now() - Date.parse(d.nascimento)) / 31557600000;
        if (idade < 18) falha('É preciso ter 18 anos ou mais');
        S.entregadores.push({ id: x.id, zona_id: zonaId, modalidade: d.modalidade, placa: d.placa || null, status: 'pendente', motivo_status: null,
          online: false, local: null, entregas_concluidas: 0, idade_verificada: false, termos_versao: 'v1', termos_aceitos_em: agora(),
          dados: { cpf: '***.***.***-' + String(d.cpf).slice(-2), nascimento: d.nascimento }, documentos: [], criado_em: agora() });
      }
    });
  },
  async posicao(local, online) {
    return transacao(() => {
      const e = S.entregadores.find((y) => y.id === usuarioId) || falha('Cadastro não encontrado');
      if (online) {
        if (e.status !== 'aprovado') falha('Cadastro ainda não aprovado');
        e.online = true; e.local = local; exigir().local = local;
      } else {
        e.online = false; e.local = null;   // não guarda posição offline
        S.ofertas.filter((o) => o.entregador_id === e.id && o.status === 'pendente').forEach((o) => { o.status = 'expirada'; o.respondida_em = agora(); });
      }
    });
  },
  async minhasOfertas() {
    return S.ofertas.filter((o) => o.entregador_id === usuarioId && o.status === 'pendente' && Date.parse(o.expira_em) > Date.now()).map((o) => {
      const en = S.entregas.find((x) => x.id === o.entrega_id), p = pedidoPorId(en.pedido_id), l = lojaPorId(p.loja_id);
      // sem endereço do cliente antes do aceite
      return { ...o, codigo: p.codigo, loja: l.nome, loja_local: l.local, km_rota: p.km_rota, peso_kg: p.peso_total_kg,
        tem_alcool: p.itens.some((i) => i.restricao === 'alcool'), status_pedido: p.status, dinheiro: p.metodo_pagamento === 'dinheiro_entrega' };
    });
  },
  async responderOferta(id, aceitar) {
    return transacao(() => {
      const o = S.ofertas.find((x) => x.id === id && x.entregador_id === usuarioId) || falha('Oferta não encontrada');
      if (o.status !== 'pendente' || Date.parse(o.expira_em) < Date.now()) falha('Esta oferta não está mais disponível');
      const en = S.entregas.find((x) => x.id === o.entrega_id);
      if (!aceitar) {
        o.status = 'recusada'; o.respondida_em = agora();
        evento(en.pedido_id, 'oferta_recusada', { entregador: nome(usuarioId) });
        en.rodada_em = new Date(0).toISOString();   // próxima rodada já no próximo ciclo
        processarOfertas();
        return;
      }
      if (en.status !== 'ofertando' || en.entregador_id) { o.status = 'encerrada'; falha('Outro entregador aceitou primeiro'); }
      en.entregador_id = usuarioId; en.status = 'atribuida'; en.atribuida_em = agora();
      o.status = 'aceita'; o.respondida_em = agora();
      S.ofertas.filter((x) => x.entrega_id === en.id && x.status === 'pendente').forEach((x) => { x.status = 'encerrada'; x.respondida_em = agora(); });
      evento(en.pedido_id, 'entregador_atribuido', { entregador: nome(usuarioId) });
    });
  },
  async minhaEntrega() {
    const en = S.entregas.find((x) => x.entregador_id === usuarioId && ['atribuida', 'coletada'].includes(x.status));
    if (!en) return null;
    const p = pedidoPorId(en.pedido_id);
    return { ...en, pedido: verPedido(p, 'entregador'), loja: lojaPorId(p.loja_id) };
  },
  async desistir(entregaId) {
    return transacao(() => {
      const en = S.entregas.find((x) => x.id === entregaId && x.entregador_id === usuarioId && x.status === 'atribuida') || falha('Não é possível desistir agora');
      en.entregador_id = null; en.status = 'ofertando'; en.atribuida_em = null;
      evento(en.pedido_id, 'entregador_desistiu', { entregador: nome(usuarioId) }); despachar(en);
    });
  },
  async coletar(entregaId) {
    return transacao(() => {
      const en = S.entregas.find((x) => x.id === entregaId && x.entregador_id === usuarioId && x.status === 'atribuida') || falha('Entrega não encontrada');
      const p = pedidoPorId(en.pedido_id);
      if (p.status !== 'pronto') falha('A loja ainda não marcou o pedido como pronto');
      en.status = 'coletada'; en.coletada_em = agora(); p.status = 'em_entrega'; p.coletado_em = agora(); evento(p.id, 'em_entrega');
    });
  },
  async concluir(entregaId, codigo, recebedor) {
    return transacao(() => {
      const en = S.entregas.find((x) => x.id === entregaId && x.entregador_id === usuarioId && x.status === 'coletada') || falha('Entrega não encontrada');
      const p = pedidoPorId(en.pedido_id);
      if (p.codigo_entrega !== String(codigo).trim()) falha('Código incorreto');
      if (!recebedor?.trim()) falha('Informe quem recebeu');
      en.status = 'concluida'; en.concluida_em = agora(); en.recebedor_nome = recebedor.trim();
      p.status = 'entregue'; p.concluido_em = agora();
      S.entregadores.find((e) => e.id === usuarioId).entregas_concluidas++;
      evento(p.id, 'entregue', { recebedor }); liquidar(p, 1);
    });
  },
  async registrarFalha(entregaId, tipo, descricao) {
    return transacao(() => {
      const en = S.entregas.find((x) => x.id === entregaId && x.entregador_id === usuarioId && x.status === 'coletada') || falha('Entrega não encontrada');
      const p = pedidoPorId(en.pedido_id), r = regras(p.zona_id);
      const fator = ['cliente_ausente', 'endereco_nao_encontrado', 'recusa_cliente'].includes(tipo) ? r.remuneracao.falha_pct : 0;
      en.status = 'falhou'; en.concluida_em = agora(); p.status = 'falha_entrega'; p.concluido_em = agora(); p.motivo = R.OCORRENCIAS[tipo];
      S.pagamentos.filter((x) => x.pedido_id === p.id && x.status === 'pendente').forEach((x) => { x.status = 'cancelado'; });
      S.ocorrencias.push({ id: uid(), pedido_id: p.id, entrega_id: en.id, aberta_por: usuarioId, papel_autor: 'entregador', tipo, descricao, status: 'aberta', resolucao: null, criado_em: agora(), resolvida_em: null });
      evento(p.id, 'falha_entrega', { tipo, descricao }); liquidar(p, fator);
    });
  },
  async meusRepasses() { return S.repasses.filter((x) => x.entregador_id === usuarioId).map((x) => ({ ...x, codigo: pedidoPorId(x.pedido_id)?.codigo, loja: lojaPorId(pedidoPorId(x.pedido_id)?.loja_id)?.nome })).reverse(); },
  async confirmarRepasse(id) {
    return transacao(() => {
      const rp = S.repasses.find((x) => x.id === id && x.entregador_id === usuarioId && x.status === 'pago') || falha('Repasse não está marcado como pago');
      rp.status = 'confirmado'; rp.confirmado_em = agora();
      lancar(rp.pedido_id, 'loja:' + pedidoPorId(rp.pedido_id).loja_id, 'entregador:' + rp.entregador_id, 'remuneracao_entregador', rp.valor, 'realizado', 'Repasse confirmado pelo entregador');
    });
  },
  async historicoEntregas() {
    return S.entregas.filter((x) => x.entregador_id === usuarioId && ['concluida', 'falhou'].includes(x.status))
      .map((x) => ({ ...x, codigo: pedidoPorId(x.pedido_id).codigo, loja: lojaPorId(pedidoPorId(x.pedido_id).loja_id).nome })).reverse();
  },

  // ----- operador VIZIN
  async indicadores() {
    exigirOperador();
    const P = S.pedidos, E = S.entregas;
    const media = (arr) => (arr.length ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : null);
    const min = (a, b) => (Date.parse(b) - Date.parse(a)) / 60000;
    const fim = P.filter((p) => ['entregue', 'falha_entrega'].includes(p.status));
    return {
      criados: P.length, concluidos: P.filter((p) => p.status === 'entregue').length, falhas: P.filter((p) => p.status === 'falha_entrega').length,
      cancelados: P.filter((p) => ['cancelado', 'recusado'].includes(p.status)).length,
      em_andamento: P.filter((p) => ['aguardando_loja', 'em_preparo', 'pronto', 'em_entrega'].includes(p.status)).length,
      min_aceite_loja: media(P.filter((p) => p.aceito_em).map((p) => min(p.criado_em, p.aceito_em))),
      min_preparo: media(P.filter((p) => p.pronto_em).map((p) => min(p.aceito_em, p.pronto_em))),
      min_aceite_entregador: media(E.filter((e) => e.atribuida_em && !e.atribuida_manual_por).map((e) => min(e.criado_em, e.atribuida_em))),
      min_total: media(P.filter((p) => p.status === 'entregue').map((p) => min(p.criado_em, p.concluido_em))),
      taxa_conclusao: fim.length ? fim.filter((p) => p.status === 'entregue').length / fim.length : null,
      custo_medio_entrega: media(E.filter((e) => e.status === 'concluida' && e.entregador_id).map((e) => e.valor_entregador)),
      gmv: r2(P.filter((p) => p.status === 'entregue').reduce((s, p) => s + p.subtotal, 0)),
      intervencoes: E.filter((e) => e.status === 'intervencao').length,
      ocorrencias_abertas: S.ocorrencias.filter((o) => o.status !== 'resolvida').length,
      entregadores_online: S.entregadores.filter((e) => e.online).length,
      repasses_pendentes: r2(S.repasses.filter((x) => x.status === 'pendente').reduce((s, x) => s + x.valor, 0)),
      assinaturas_mrr: r2(S.organizacoes.filter((o) => o.status === 'aprovado').reduce((s, o) => s + o.assinatura_mensal, 0)),
      aguardando_loja_atrasados: P.filter((p) => p.status === 'aguardando_loja' && min(p.criado_em, agora()) > regras(p.zona_id).loja.prazo_aceite_min).length,
    };
  },
  async cadastros() {
    exigirOperador();
    return {
      organizacoes: S.organizacoes.map((o) => ({ ...o, lojas: S.lojas.filter((l) => l.organizacao_id === o.id).length, dono: nome(S.membros.find((m) => m.organizacao_id === o.id && m.papel === 'dono')?.usuario_id) })),
      lojas: S.lojas.map((l) => ({ ...l, organizacao: orgPorId(l.organizacao_id)?.nome, zona: zona(l.zona_id)?.nome })),
      entregadores: S.entregadores.map((e) => ({ ...e, nome: nome(e.id), docs: e.documentos.map((d) => ({ ...d, url: d.path ? S.fotos[d.path] : null })) })),
    };
  },
  async opStatus(tipo, id, status, motivo = null) {
    return transacao(() => {
      exigirOperador();
      if (tipo === 'documento') {
        for (const e of S.entregadores) { const d = e.documentos.find((x) => x.id === id); if (d) d.status = status; }
        return;
      }
      const lista = { organizacao: S.organizacoes, loja: S.lojas, entregador: S.entregadores }[tipo] || falha('Tipo inválido');
      const alvo = lista.find((x) => x.id === id) || falha('Não encontrado');
      alvo.status = status;
      if (tipo === 'entregador') { alvo.motivo_status = motivo; if (status !== 'aprovado') { alvo.online = false; alvo.local = null; } else alvo.idade_verificada = true; }
    });
  },
  async atualizarEmpresa(id, campos) {
    return transacao(() => { exigirOperador(); const o = orgPorId(id) || falha('Não encontrada'); Object.assign(o, campos); });
  },
  async pedidosOperacao() {
    exigirOperador();
    return S.pedidos.map((p) => verPedido(p, 'operador')).sort((a, b) => b.codigo - a.codigo);
  },
  async entregadoresDisponiveis() {
    exigirOperador();
    return S.entregadores.filter((e) => e.status === 'aprovado').map((e) => ({ ...e, nome: nome(e.id),
      ocupado: S.entregas.some((x) => x.entregador_id === e.id && ['atribuida', 'coletada'].includes(x.status)) }));
  },
  async opAtribuir(entregaId, entregadorId) {
    return transacao(() => {
      exigirOperador();
      const en = S.entregas.find((x) => x.id === entregaId && ['ofertando', 'intervencao'].includes(x.status)) || falha('Entrega não está aguardando entregador');
      if (S.entregadores.find((e) => e.id === entregadorId)?.status !== 'aprovado') falha('Entregador não aprovado');
      en.entregador_id = entregadorId; en.status = 'atribuida'; en.atribuida_em = agora(); en.atribuida_manual_por = usuarioId;
      S.ofertas.filter((o) => o.entrega_id === en.id && o.status === 'pendente').forEach((o) => { o.status = 'encerrada'; });
      evento(en.pedido_id, 'atribuicao_manual', { entregador: nome(entregadorId) });
    });
  },
  async opReofertar(entregaId) {
    return transacao(() => {
      exigirOperador();
      const en = S.entregas.find((x) => x.id === entregaId && x.status === 'intervencao') || falha('Entrega não está em intervenção');
      en.status = 'ofertando'; en.rodada = 0;
      S.ofertas = S.ofertas.filter((o) => !(o.entrega_id === en.id && o.status === 'expirada'));
      despachar(en);
    });
  },
  async ocorrencias() {
    exigirOperador();
    return S.ocorrencias.map((o) => ({ ...o, autor: nome(o.aberta_por), codigo: pedidoPorId(o.pedido_id)?.codigo, loja: lojaPorId(pedidoPorId(o.pedido_id)?.loja_id)?.nome })).reverse();
  },
  async opResolver(id, resolucao) {
    return transacao(() => { exigirOperador(); const o = S.ocorrencias.find((x) => x.id === id) || falha('Não encontrada'); o.status = 'resolvida'; o.resolucao = resolucao; o.resolvida_em = agora(); o.resolvida_por = usuarioId; });
  },
  async opCancelar(pedidoId, motivo) {
    return transacao(() => {
      exigirOperador(); const p = pedidoPorId(pedidoId) || falha('Pedido não encontrado');
      if (['entregue', 'falha_entrega', 'cancelado', 'recusado'].includes(p.status)) falha('Pedido já encerrado');
      cancelar(p, 'Operador: ' + motivo);
    });
  },
  async salvarZona(id, regrasNovas, status) {
    return transacao(() => { exigirOperador(); const z = zona(id) || falha('Zona não encontrada'); z.regras = regrasNovas; z.status = status; });
  },
  async lancamentos() { exigirOperador(); return S.lancamentos.slice().reverse().slice(0, 80).map((l) => ({ ...l, codigo: pedidoPorId(l.pedido_id)?.codigo })); },
};
