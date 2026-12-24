// VIZIN · modo demonstração: o "backend" roda no navegador.
// IndexedDB guarda os dados; navigator.locks serializa as escritas entre abas (aceite atômico);
// BroadcastChannel avisa as outras abas (tempo real). Mesma interface de api/supabase.js.
// As regras de estado espelham supabase/migrations/002_regras.sql.

import * as R from '../regras.js?v=202612232130';
import { PAGAMENTO_TESTE } from '../config.js?v=202612232130';

const DB = 'vizin-demo';
const CANAL = new BroadcastChannel('vizin-demo');
const ouvintes = new Set();
let S = null;
let usuarioId = sessionStorage.getItem('vizin-usuario');

// ---------- armazenamento ---------------------------------------------------
// Uma conexão só, reaproveitada (antes cada leitura e gravação abria uma nova e nunca fechava).
let conexao = null;
const idb = () => conexao ||= new Promise((ok, erro) => {
  const q = indexedDB.open(DB, 1);
  q.onupgradeneeded = () => q.result.createObjectStore('kv');
  q.onsuccess = () => { const db = q.result; db.onversionchange = () => { db.close(); conexao = null; }; db.onclose = () => { conexao = null; }; ok(db); };
  q.onerror = () => { conexao = null; erro(q.error); };
});
const ler = async () => { const db = await idb(); return new Promise((ok, erro) => { const q = db.transaction('kv').objectStore('kv').get('estado'); q.onsuccess = () => ok(q.result || null); q.onerror = () => erro(q.error); }); };
const gravar = async (e) => { const db = await idb(); return new Promise((ok, erro) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(e, 'estado'); tx.oncomplete = ok; tx.onerror = () => erro(tx.error); }); };

const uid = () => crypto.randomUUID();
const agora = () => new Date().toISOString();
const r2 = (v) => Math.round(v * 100) / 100;
const falha = (m) => { throw new Error(m); };
const avisar = () => ouvintes.forEach((cb) => cb());

async function transacao(fn) {
  return navigator.locks.request('vizin-db', async () => {
    S = (await ler()) || semente(); migrar(S);
    let r;
    try { r = await fn(S); await gravar(S); }
    catch (e) { S = (await ler().catch(() => null)) || S; throw e; }   // falhou no meio: descarta as mudanças pela metade
    CANAL.postMessage('mudou');
    avisar();
    return r;
  });
}
// outra aba gravou: relê dentro da trava, para não trocar o estado no meio de uma gravação desta aba
CANAL.onmessage = () => navigator.locks.request('vizin-db', async () => { S = (await ler().catch(() => null)) || S; }).then(avisar);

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

// ---------- migração dos dados (evolução do beta, idempotente) -------------------------
// Converte dados já gravados no navegador sem apagar nada. Espelho de supabase/migrations/006_evolucao_beta.sql.
function migrar(s) {
  let mudou = false;
  const feito = (k) => { s.migracoes ||= []; if (s.migracoes.includes(k)) return true; s.migracoes.push(k); mudou = true; return false; };
  for (const k of ['cupons', 'usos_cupom', 'mensagens', 'maquininhas', 'webhooks']) if (!Array.isArray(s[k])) { s[k] = []; mudou = true; }
  if (!s.rastros) { s.rastros = {}; mudou = true; }
  for (const c of s.categorias) if (c.ativa === undefined) { c.ativa = true; mudou = true; }
  for (const l of s.lojas) {
    if (l.aceita_a_pe === undefined) { l.aceita_a_pe = true; mudou = true; }
    if (l.aceita_pagamento_app === undefined) { l.aceita_pagamento_app = true; mudou = true; }
  }
  for (const p of s.produtos) if (!Array.isArray(p.variacoes)) { p.variacoes = []; mudou = true; }
  // pagamentos: pendente/confirmado/estornado → aguardando/aprovado/reembolsado, com origem e histórico
  const MAPA = { pendente: 'aguardando', confirmado: 'aprovado', estornado: 'reembolsado' };
  for (const pg of s.pagamentos) {
    if (MAPA[pg.status]) { pg.status = MAPA[pg.status]; mudou = true; }
    if (!pg.origem) { pg.origem = R.ehOnline(pg.metodo) ? 'app' : 'loja'; pg.forma = pg.metodo; pg.historico = pg.historico || []; mudou = true; }
  }
  // entregador: pendente → aguardando verificação; dados pessoais completos
  for (const e of s.entregadores) {
    if (e.status === 'pendente') { e.status = 'aguardando_verificacao'; mudou = true; }
    if (e.status === 'suspenso') { e.status = 'bloqueado'; mudou = true; }
  }
  if (!feito('a_pe-ativo')) for (const z of s.zonas) {
    if (!z.regras.modalidades_ativas.includes('a_pe')) z.regras.modalidades_ativas.unshift('a_pe');
    z.regras.a_pe ||= { exige_pagamento_app: true };
  }
  // entregadora a pé: o diferencial do VIZIN precisa de alguém aprovado para o teste ponta a ponta
  if (!feito('entregador-a-pe') && !s.usuarios.some((u) => u.id === 'u-marta')) {
    s.usuarios.push({ id: 'u-marta', nome: 'Marta (a pé)', grupo: 'Entregadores', telefone: '(61) 9 0000-0000', operador: false, local: { lat: -15.8135, lng: -48.0595 }, endereco: '' });
    s.entregadores.push({ id: 'u-marta', zona_id: 'z-tag-norte', modalidade: 'a_pe', placa: null, status: 'aprovado', motivo_status: null, online: false, local: null,
      entregas_concluidas: 22, idade_verificada: true, termos_versao: 'v1', termos_aceitos_em: agora(), dados: { cpf: '***.***.***-00', nascimento: '1990-03-10', bairro: 'Taguatinga Norte', cidade: 'Brasília' },
      documentos: [{ id: uid(), tipo: 'documento_foto', path: null, status: 'aprovado' }, { id: uid(), tipo: 'selfie', path: null, status: 'aprovado' }, { id: uid(), tipo: 'comprovante_residencia', path: null, status: 'aprovado' }], criado_em: agora() });
  }
  // a pé de verdade (23/12/2026): o limite de 3 kg barrava quase todo produto e ninguém a pé ficava disponível.
  // Agora 8 kg / 2 km de rota e, na demonstração, vizinhos já online perto das lojas (Marta a pé e Lucas de bike).
  // Mercado Pago (23/12/2026): empresas da demonstração já começam conectadas (conta de teste)
  if (!feito('mp-v1')) for (const o of s.organizacoes) if (o.mp_conectado === undefined) { o.mp_conectado = true; o.mp_conectado_em = new Date().toISOString(); o.mp_conta_teste = true; }
  if (!feito('a_pe-v3')) {
    for (const z of s.zonas) {
      const r = z.regras;
      if (r.carga_max_kg?.a_pe === 3) r.carga_max_kg.a_pe = 8;
      if ([1.2, 1.5].includes(r.limite_km?.a_pe)) r.limite_km.a_pe = 2;
      if (r.raio_busca_km?.a_pe === 0.8) r.raio_busca_km.a_pe = 1.2;
    }
    const perto = { 'u-marta': { lat: -15.8128, lng: -48.0590 }, 'u-lucas': { lat: -15.8135, lng: -48.0575 } };
    for (const e of s.entregadores) if (perto[e.id] && e.status === 'aprovado' && !e.online) { e.online = true; e.local = perto[e.id]; }
  }
  // catálogo da distribuidora com categorias próprias (energéticos, chocolates, vinhos) e um produto com variações
  if (!feito('catalogo-distribuidora') && s.lojas.some((l) => l.id === 'l-dist')) {
    const nova = (nome) => { const ja = s.categorias.find((c) => c.loja_id === 'l-dist' && R.normalizarNome(c.nome) === R.normalizarNome(nome)); if (ja) return ja.id;
      const c = { id: uid(), loja_id: 'l-dist', nome, ordem: s.categorias.filter((x) => x.loja_id === 'l-dist').length, ativa: true }; s.categorias.push(c); return c.id; };
    const prod = (cat, nome, preco, peso, extra = {}) => { if (s.produtos.some((p) => p.loja_id === 'l-dist' && p.nome === nome)) return;
      s.produtos.push({ id: uid(), loja_id: 'l-dist', categoria_id: cat, nome, descricao: '', preco, preco_promocional: null, peso_kg: peso, restricao: null, disponivel: true, estoque: null, ordem: 0, imagens: [], variacoes: [], ...extra }); };
    const cEn = nova('Energéticos'), cCh = nova('Chocolates'), cVi = nova('Vinhos');
    prod(cEn, 'Energético', 8, 0.3, { estoque: 40, variacoes: [{ id: uid(), nome: 'Lata 269 ml', preco: 8 }, { id: uid(), nome: 'Lata 473 ml', preco: 12 }] });
    prod(cCh, 'Chocolate ao leite 90 g', 7.5, 0.1, { estoque: 25 });
    prod(cCh, 'Bombom sortido (caixa)', 16, 0.3);
    prod(cVi, 'Vinho tinto seco 750 ml', 45, 1.3, { restricao: 'alcool', preco_promocional: 39.9 });
  }
  if (!feito('cupons-exemplo')) {
    const cup = (loja_id, codigo, tipo, valor, extra = {}) => s.cupons.push({ id: uid(), loja_id, codigo, tipo, valor, pedido_minimo: 0, desconto_maximo: null, inicio: null, fim: null,
      limite_total: null, limite_por_cliente: null, ativo: true, custeio: 'loja', pct_loja: 100, usos: 0, criado_em: agora(), ...extra });
    if (s.lojas.some((l) => l.id === 'l-dist')) {
      cup('l-dist', 'VIZIN10', 'percentual', 10, { desconto_maximo: 15 });
      cup('l-dist', 'PRIMEIRACOMPRA', 'fixo', 10, { pedido_minimo: 30, limite_por_cliente: 1 });
      cup('l-dist', 'FRETEGRATIS', 'frete_gratis', 0, { pedido_minimo: 20, custeio: 'dividido', pct_loja: 50 });
    }
    if (s.lojas.some((l) => l.id === 'l-padaria')) cup('l-padaria', 'PAOQUENTE', 'percentual', 5);
  }
  if (!feito('maquininha-exemplo') && s.lojas.some((l) => l.id === 'l-dist'))
    s.maquininhas.push({ id: uid(), loja_id: 'l-dist', identificacao: 'Maquininha 01', serial: 'SN-0001', status: 'disponivel', entregador_id: null, historico: [{ em: agora(), acao: 'cadastro', por: 'Sistema', obs: 'Exemplo do beta' }] });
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
  adicionarTeste(s); aplicarCapas(s); migrar(s);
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
const pagamentoDo = (pedidoId) => S.pagamentos.find((x) => x.pedido_id === pedidoId);
const historicoPg = (pg, acao, extra = {}) => { pg.historico ||= []; pg.historico.push({ em: agora(), acao, por: usuarioId, por_nome: nome(usuarioId) || 'Sistema', ...extra }); };
const lojaDoUsuario = (lojaId, papeis) => { const l = lojaPorId(lojaId); if (!l || !ehMembro(l.organizacao_id, papeis)) falha('Sem permissão nesta loja'); return l; };
const FIM_ENTREGA = ['concluida', 'falhou', 'cancelada'];
// encerra o compartilhamento de localização quando a entrega acaba (concluída, falhou, cancelada)
function encerrarRastro(entregaId) { const r = S.rastros[entregaId]; if (r && r.compartilhando) { r.compartilhando = false; r.encerrado_em = agora(); } }
// devolve o uso do cupom quando o pedido não vai adiante (cancelado, recusado, pagamento recusado e cancelado)
function liberarCupom(ped) {
  const u = S.usos_cupom.find((x) => x.pedido_id === ped.id && !x.liberado);
  if (!u) return; u.liberado = true; const c = S.cupons.find((x) => x.id === u.cupom_id); if (c) c.usos = Math.max(0, c.usos - 1);
}

// cria (ou renomeia) categoria da loja sem duplicar: "Energéticos" = "energeticos" = " ENERGÉTICOS "
function criarOuEditarCategoria(c) {
  lojaDoUsuario(c.loja_id, ['dono', 'gerente']);
  const nomeLimpo = R.limparNome(c.nome);
  if (!nomeLimpo) falha('Informe o nome da categoria');
  if (nomeLimpo.length > 40) falha('Nome da categoria com até 40 caracteres');
  const chave = R.normalizarNome(nomeLimpo);
  const igual = S.categorias.find((x) => x.loja_id === c.loja_id && x.id !== c.id && R.normalizarNome(x.nome) === chave);
  const atual = c.id && S.categorias.find((x) => x.id === c.id);
  if (atual) {
    if (atual.loja_id !== c.loja_id) falha('Categoria de outra loja');
    if (igual) falha(`Já existe a categoria "${igual.nome}" nesta loja`);
    atual.nome = nomeLimpo; return atual;
  }
  if (igual) { igual.ativa = true; return igual; }   // criar de novo uma que já existe: reaproveita (e reativa)
  const nova = { id: uid(), loja_id: c.loja_id, nome: nomeLimpo, ordem: S.categorias.filter((x) => x.loja_id === c.loja_id).length, ativa: true };
  S.categorias.push(nova); return nova;
}
// ---------- cadastro do entregador ---------------------------------------------------
function cpfValido(c) {
  const d = String(c || '').replace(/\D/g, ''); if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
  const dv = (n) => { let s = 0; for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === +d[9] && dv(10) === +d[10];
}
// valida e devolve só o que é guardado. CPF: só os 2 últimos dígitos ficam aqui (no Supabase, o completo vai para private.entregador_dados).
function validarDadosEntregador(d, exigeCpf) {
  const t = (v) => String(v || '').trim();
  if (t(d.nome_completo).split(' ').length < 2) falha('Informe o nome completo');
  if (exigeCpf && !cpfValido(d.cpf)) falha('CPF inválido');
  if (t(d.telefone).replace(/\D/g, '').length < 10) falha('Telefone com DDD');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t(d.email))) falha('E-mail inválido');
  if (!d.nascimento) falha('Informe a data de nascimento');
  if ((Date.now() - Date.parse(d.nascimento)) / 31557600000 < 18) falha('É preciso ter 18 anos ou mais');
  if (t(d.cep).replace(/\D/g, '').length !== 8) falha('CEP com 8 dígitos');
  for (const [k, n] of [['logradouro', 'Endereço'], ['numero', 'Número'], ['bairro', 'Bairro'], ['cidade', 'Cidade']]) if (!t(d[k])) falha(`Informe: ${n}`);
  const cpfDig = String(d.cpf || '').replace(/\D/g, '');
  return { nome_completo: t(d.nome_completo), cpf: cpfDig ? '***.***.***-' + cpfDig.slice(-2) : undefined, telefone: t(d.telefone), email: t(d.email).toLowerCase(), nascimento: d.nascimento,
    cep: t(d.cep).replace(/\D/g, ''), logradouro: t(d.logradouro), numero: t(d.numero), complemento: t(d.complemento), bairro: t(d.bairro), cidade: t(d.cidade) };
}
const DOCS_EXIGIDOS = (mod) => ['documento_foto', 'selfie', 'comprovante_residencia', ...(['moto', 'carro'].includes(mod) ? ['cnh'] : [])];
// incompleto ↔ aguardando verificação conforme dados e documentos; em análise/aprovado/recusado/bloqueado só a operação muda
function atualizarStatusCadastro(e) {
  if (!['incompleto', 'aguardando_verificacao'].includes(e.status)) return;
  const dadosOk = ['nome_completo', 'telefone', 'email', 'cep', 'logradouro', 'numero', 'bairro', 'cidade'].every((k) => e.dados?.[k]);
  const docsOk = DOCS_EXIGIDOS(e.modalidade).every((t) => e.documentos.some((d) => d.tipo === t && d.status !== 'recusado'));
  e.status = dadosOk && docsOk ? 'aguardando_verificacao' : 'incompleto';
}

// rota real vinda da tela só vale se for plausível: nem menor que a linha reta, nem absurdamente maior
// (quadras de Brasília têm muito contorno: até 5× a reta + 0,5 km). Em produção a rota é calculada no servidor.
function rotaPlausivel(reta, rota) { return !!(rota && rota.fonte === 'rota' && rota.km >= reta * 0.95 && rota.km <= reta * 5 + 0.5); }

// itens do carrinho → linhas com preço do catálogo (nunca o preço que veio da tela). Usado na cotação e na criação do pedido.
function linhasDoCatalogo(lojaId, itens) {
  return itens.map((i) => {
      const pr = S.produtos.find((p) => p.id === i.produto_id && p.loja_id === lojaId && p.disponivel) || falha('Produto indisponível');
      const cat = S.categorias.find((c) => c.id === pr.categoria_id);
      if (cat && cat.ativa === false) falha(`Produto indisponível: ${pr.nome}`);
      if (!(i.quantidade >= 1 && Number.isInteger(i.quantidade))) falha('Quantidade inválida');
      const usado = itens.filter((y) => y.produto_id === pr.id).reduce((s, y) => s + y.quantidade, 0);
      if (pr.estoque != null && pr.estoque < usado) falha(`Sem estoque suficiente: ${pr.nome}`);
      let preco = pr.preco_promocional ?? pr.preco, nomeItem = pr.nome;
      if (pr.variacoes?.length) {
        const v = pr.variacoes.find((y) => y.id === i.variacao_id) || falha(`Escolha uma opção de ${pr.nome}`);
        preco = v.preco; nomeItem = `${pr.nome} · ${v.nome}`;
      }
      return { produto_id: pr.id, variacao_id: i.variacao_id || null, nome: nomeItem, preco_unit: preco, quantidade: i.quantidade, peso_kg: pr.peso_kg, restricao: pr.restricao, observacao: i.observacao || null };
  });
}

// ---------- webhook do provedor de pagamento (simulador TESTE) ---------------------------
// Em produção: Edge Function recebe o webhook do provedor, confere a assinatura HMAC com o segredo do servidor e chama fn_pagamento_webhook.
// Aqui a assinatura é simulada com o mesmo formato, e cada evento só é processado uma vez (idempotência por id do evento).
const SEGREDO_TESTE = 'vizin-beta-teste';
function assinar(txt) { let h = 2166136261; for (const ch of SEGREDO_TESTE + '|' + txt) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
function processarWebhook(ev) {
  if (!ev?.id || ev.assinatura !== assinar(`${ev.id}|${ev.pagamento_id}|${ev.tipo}`)) falha('Webhook recusado: assinatura inválida');
  if (S.webhooks.some((w) => w.id === ev.id)) return { duplicado: true };   // mesmo evento duas vezes: ignora
  S.webhooks.push({ id: ev.id, pagamento_id: ev.pagamento_id, tipo: ev.tipo, recebido_em: agora() });
  const pg = S.pagamentos.find((x) => x.id === ev.pagamento_id) || falha('Pagamento não encontrado');
  if (pg.origem !== 'app') falha('Webhook só vale para pagamento pelo app');
  const ped = pedidoPorId(pg.pedido_id);
  if (ev.tipo === 'pagamento.aprovado') {
    if (pg.status === 'aprovado') return { duplicado: true };   // segundo aviso de aprovação: não cobra duas vezes
    if (!['aguardando', 'processando'].includes(pg.status)) falha(`Pagamento ${R.STATUS_PAGAMENTO[pg.status]}: não pode ser aprovado`);
    pg.status = 'aprovado'; pg.confirmado_em = agora(); historicoPg(pg, 'aprovado', { fonte: 'webhook', evento: ev.id });
    lancar(ped.id, 'cliente:' + ped.cliente_id, 'vizin:custodia_teste', 'pagamento_app', pg.valor, 'realizado', 'Pagamento pelo app aprovado (TESTE)');
    if (ped.status === 'aguardando_pagamento') { ped.status = 'aguardando_loja'; evento(ped.id, 'pagamento_aprovado'); evento(ped.id, 'aguardando_loja'); }
  } else if (ev.tipo === 'pagamento.recusado') {
    if (!['aguardando', 'processando'].includes(pg.status)) return { ignorado: true };
    pg.status = 'recusado'; historicoPg(pg, 'recusado', { fonte: 'webhook', evento: ev.id, motivo: ev.motivo || 'Recusado pelo emissor (teste)' });
    evento(ped.id, 'pagamento_recusado', { motivo: ev.motivo });
  }
  return { ok: true };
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
    .map((e) => ({ e, el: R.elegibilidade(e, en, { ...ped, _pagamento: pagamentoDo(ped.id) }, l, r) }))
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
  if (en) { en.status = 'cancelada'; encerrarRastro(en.id); S.ofertas.filter((o) => o.entrega_id === en.id && o.status === 'pendente').forEach((o) => { o.status = 'encerrada'; o.respondida_em = agora(); }); }
  for (const it of ped.itens) { const pr = S.produtos.find((x) => x.id === it.produto_id); if (pr && pr.estoque != null) pr.estoque += it.quantidade; }
  for (const pg of S.pagamentos.filter((x) => x.pedido_id === ped.id)) {
    if (pg.status === 'aprovado') {
      pg.status = 'reembolsado'; historicoPg(pg, 'reembolsado', { motivo });
      lancar(ped.id, pg.origem === 'app' ? 'vizin:custodia_teste' : 'loja:' + ped.loja_id, 'cliente:' + ped.cliente_id, 'reembolso', pg.valor, 'compensacao',
        pg.origem === 'app' ? 'Reembolso automático do pagamento pelo app (TESTE)' : 'Reembolso a fazer pela loja ao cliente');
    } else if (['aguardando', 'processando', 'recusado'].includes(pg.status)) { pg.status = 'cancelado'; historicoPg(pg, 'cancelado', { motivo }); }
  }
  liberarCupom(ped);
  evento(ped.id, status, { motivo });
}

// visão do pedido para cada papel (o entregador só vê endereço depois de aceitar)
function verPedido(p, papel) {
  const en = entregaDoPedido(p.id);
  const base = { ...p, loja_nome: lojaPorId(p.loja_id)?.nome, entrega: en ? { ...en, entregador_nome: nome(en.entregador_id),
    entregador_modalidade: S.entregadores.find((x) => x.id === en.entregador_id)?.modalidade } : null,
    pagamento: S.pagamentos.find((x) => x.pedido_id === p.id), repasse: S.repasses.find((x) => x.pedido_id === p.id),
    eventos: S.eventos.filter((e) => e.pedido_id === p.id), ocorrencias: S.ocorrencias.filter((o) => o.pedido_id === p.id), cliente_nome: nome(p.cliente_id) };
  base.pagamento_rotulo = R.rotuloPagamento(base.pagamento);
  // Pix direto para a loja: QR/copia e cola com a chave da loja e o valor (grátis, sem provedor; a loja confirma com JÁ PAGO)
  if (papel === 'cliente' && p.metodo_pagamento === 'pix_loja' && base.pagamento?.status === 'aguardando') {
    const l = lojaPorId(p.loja_id); const z = zona(l.zona_id);
    if (l.chave_pix) base.pix_copia = R.pixCopiaECola({ chave: l.chave_pix, nome: l.nome, cidade: z?.cidade || 'Brasilia', valor: p.total_cliente, txid: 'VIZIN' + p.codigo });
  }
  base.nao_lidas = S.mensagens.filter((m) => m.pedido_id === p.id && m.autor_id !== usuarioId && !m.lida_por.includes(usuarioId)).length;
  base.chat_aberto = !!en && ['atribuida', 'coletada'].includes(en.status) && !!en.entregador_id;
  base.tem_chat = S.mensagens.some((m) => m.pedido_id === p.id) || base.chat_aberto;
  delete base.rota_pontos;
  if (papel !== 'cliente') delete base.codigo_entrega;
  if (papel === 'entregador') { base.endereco = { texto: p.endereco.texto }; delete base.pagamento; }   // entregador não vê telefone do cliente nem dados de pagamento
  return base;
}
// quem participa do chat de um pedido: o cliente e o entregador da entrega (operador só lê)
function papelNoChat(p) {
  if (!p) return null;
  const en = entregaDoPedido(p.id);
  if (p.cliente_id === usuarioId) return 'cliente';
  if (en?.entregador_id === usuarioId) return 'entregador';
  if (ehOperador()) return 'operador';
  return null;
}
const RETENCAO_CHAT_DIAS = 30;
// telefone digitado no chat vira "[telefone oculto]" (números pessoais não ficam expostos)
const ocultarTelefone = (t) => t.replace(/(\+?\(?\d[\d\s().-]{7,}\d)/g, (m) => (m.replace(/\D/g, "").length >= 8 ? "[telefone oculto]" : m));

// ---------- API ---------------------------------------------------------------------
export const api = {
  modo: 'demo',
  async iniciar() { S = await ler(); if (!S || S.versao !== 2) { S = semente(); await gravar(S); } else if (adicionarTeste(S) | aplicarCapas(S) | migrar(S)) await gravar(S); },
  ouvir(cb) { ouvintes.add(cb); return () => ouvintes.delete(cb); },
  async reiniciarDemo() { await transacao((s) => { Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, semente()); }); },
  async tick() {   // em produção: pg_cron chama processar_ofertas()
    const precisa = S.ofertas.some((o) => o.status === 'pendente' && Date.parse(o.expira_em) < Date.now())
      || S.entregas.some((e) => e.status === 'ofertando' && !S.ofertas.some((o) => o.entrega_id === e.id && o.status === 'pendente'));
    if (precisa) await transacao(() => processarOfertas());
  },

  // ----- sessão
  sessao: () => { const x = eu(); if (!x) return null; return { ...x, papeis: api.papeis(), modalidade: S.entregadores.find((e) => e.id === x.id)?.modalidade || null }; },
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
      e.documentos.push({ id: uid(), tipo, path, status: 'pendente' }); atualizarStatusCadastro(e);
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
  // catálogo: o cliente vê só categorias ativas e produtos disponíveis delas; a loja (todos) vê tudo, com contagem por categoria
  async catalogo(lojaId, { todos = false } = {}) {
    const cats = S.categorias.filter((c) => c.loja_id === lojaId && (todos || c.ativa !== false)).sort((a, b) => a.ordem - b.ordem);
    const ativas = new Set(cats.map((c) => c.id));
    const produtos = S.produtos.filter((p) => p.loja_id === lojaId && (todos || (p.disponivel && ativas.has(p.categoria_id))))
      .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome));
    return { categorias: cats.map((c) => ({ ...c, produtos: S.produtos.filter((p) => p.categoria_id === c.id).length })), produtos };
  },
  // busca de produtos em todas as lojas visíveis da zona (nome, descrição e nome da categoria da loja)
  async buscarProdutos(termo) {
    const x = eu(); const z = zonaDoPonto(x?.local); const t = R.normalizarNome(termo);
    if (!z || t.length < 2) return [];
    const lojas = S.lojas.filter((l) => l.zona_id === z.id && lojaVisivel(l));
    const res = [];
    for (const l of lojas) for (const p of S.produtos.filter((q) => q.loja_id === l.id && q.disponivel)) {
      const c = S.categorias.find((k) => k.id === p.categoria_id);
      if (!c || c.ativa === false) continue;
      if ([p.nome, p.descricao, c.nome].some((v) => R.normalizarNome(v).includes(t))) res.push({ ...p, loja_nome: l.nome, loja_categoria: l.categoria, categoria_nome: c.nome, loja_aberta: lojaAbertaAgora(l) });
    }
    return res.slice(0, 40);
  },
  // métodos que o cliente pode escolher nesta loja (online só aparece quando há integração; no beta, o simulador TESTE)
  metodosLoja(l) { return [...(PAGAMENTO_TESTE && l.aceita_pagamento_app !== false && orgPorId(l.organizacao_id)?.mp_conectado !== false ? ['online_teste'] : []), ...l.metodos_pagamento]; },
  async cotar(lojaId, itens, { cupom = '', kmReal = null, metodo = null } = {}) {
    const x = eu(), l = lojaPorId(lojaId);
    if (!x?.local || !l) return null;
    const c = cupom ? S.cupons.find((k) => k.loja_id === lojaId && k.codigo === R.normalizarCodigo(cupom)) || null : null;
    const usos = c ? S.usos_cupom.filter((u) => u.cupom_id === c.id && u.cliente_id === x.id && !u.liberado).length : 0;
    let linhas; try { linhas = linhasDoCatalogo(lojaId, itens); } catch (e) { return { erro: e.message }; }
    const kmOk = rotaPlausivel(R.distanciaKm(l.local, x.local), { km: kmReal, fonte: kmReal ? 'rota' : null }) ? kmReal : null;   // mesma regra do criarPedido
    const cot = R.cotarPedido({ itens: linhas, loja: l, destino: x.local, comissaoPct: orgPorId(l.organizacao_id).comissao_pct, r: regras(l.zona_id),
      kmReal: kmOk, cupom: c, usosCliente: usos, pagamentoOnline: R.ehOnline(metodo) });
    if (cupom && !c) cot.cupom = { ok: false, motivo: 'Cupom não encontrado nesta loja' };
    if (!R.dentroDaArea(x.local, zona(l.zona_id).area) || R.distanciaKm(l.local, x.local) > l.raio_atendimento_km) cot.fora_do_raio = true;   // mesma regra do criarPedido
    return cot;
  },
  // rota: { km, fonte, pontos } calculada antes (R.rotaReal). chave: id único do checkout, evita pedido duplicado em clique duplo.
  // formaApp: 'pix' | 'cartao' quando o pagamento é pelo app (o provedor cobra e divide: loja, entregador e VIZIN)
  async criarPedido({ lojaId, itens, metodo, observacao = '', cupom = '', rota = null, chave = null, formaApp = 'pix' }) {
    return transacao(() => {
      const x = exigir();
      if (chave) { const ja = S.pedidos.find((p) => p.chave === chave && p.cliente_id === x.id); if (ja) return ja; }   // pedido duplicado: devolve o mesmo
      if (!x.local) falha('Informe seu endereço');
      const l = lojaPorId(lojaId); const o = l && orgPorId(l.organizacao_id);
      if (!l || !lojaVisivel(l)) falha('Loja indisponível');
      if (!lojaAbertaAgora(l)) falha('A loja está fechada agora');
      if (!api.metodosLoja(l).includes(metodo)) falha('Forma de pagamento não aceita por esta loja');
      const z = zona(l.zona_id);
      if (z.status !== 'ativa') falha('Zona ainda não atendida');
      if (!R.dentroDaArea(x.local, z.area)) falha(`Endereço fora da zona atendida (${z.nome})`);
      if (R.distanciaKm(l.local, x.local) > l.raio_atendimento_km) falha('Endereço fora do raio de entrega da loja');
      if (!itens.length) falha('Carrinho vazio');
      const linhas = linhasDoCatalogo(lojaId, itens);   // preço sempre do catálogo, congelado no item
      // distância: rota real informada só é aceita se for plausível (nem menor que a linha reta, nem 3× maior)
      const reta = R.distanciaKm(l.local, x.local);
      const rotaOk = rotaPlausivel(reta, rota);
      const cupomObj = cupom ? S.cupons.find((k) => k.loja_id === lojaId && k.codigo === R.normalizarCodigo(cupom)) || falha('Cupom não encontrado nesta loja') : null;
      const usos = cupomObj ? S.usos_cupom.filter((u) => u.cupom_id === cupomObj.id && u.cliente_id === x.id && !u.liberado).length : 0;
      const c = R.cotarPedido({ itens: linhas, loja: l, destino: x.local, comissaoPct: o.comissao_pct, r: z.regras, kmReal: rotaOk ? rota.km : null, cupom: cupomObj, usosCliente: usos });
      if (cupomObj && !c.cupom.ok) falha(c.cupom.motivo);
      if (c.subtotal < l.pedido_minimo) falha(`Pedido mínimo da loja: R$ ${l.pedido_minimo.toFixed(2).replace('.', ',')}`);
      if (c.sem_entregador) falha('Nenhuma modalidade de entrega pode levar este pedido (distância, peso ou restrição). Fale com a loja.');
      linhas.forEach((li) => { const pr = S.produtos.find((p) => p.id === li.produto_id); if (pr.estoque != null) pr.estoque -= li.quantidade; });
      const online = R.ehOnline(metodo);
      const ped = {
        id: uid(), codigo: ++S.seq, chave, zona_id: z.id, organizacao_id: o.id, loja_id: l.id, cliente_id: x.id, status: online ? 'aguardando_pagamento' : 'aguardando_loja',
        endereco: { texto: x.endereco, telefone: x.telefone }, destino: x.local, km_rota: c.km_rota, km_fonte: rotaOk ? 'rota real' : 'estimada', rota_pontos: rotaOk ? rota.pontos : null,
        peso_total_kg: c.peso_total_kg, subtotal: c.subtotal, taxa_entrega_calculada: c.taxa_entrega_calculada, taxa_entrega_cliente: c.taxa_entrega_cliente,
        cupom_codigo: cupomObj?.codigo || null, desconto_produtos: c.desconto_produtos, desconto_entrega: c.desconto_entrega, desconto_total: c.desconto_total,
        desconto_custo_loja: c.desconto_custo_loja, desconto_custo_plataforma: c.desconto_custo_plataforma,
        quem_paga_entrega: l.quem_paga_entrega, total_cliente: c.total_cliente, comissao_pct: o.comissao_pct, comissao_valor: c.comissao_valor,
        metodo_pagamento: metodo, previsao_preparo_min: null, observacao, motivo: null, itens: linhas,
        codigo_entrega: String(Math.floor(Math.random() * 10000)).padStart(4, '0'),
        criado_em: agora(), aceito_em: null, pronto_em: null, coletado_em: null, concluido_em: null, cancelado_em: null,
      };
      S.pedidos.push(ped);
      const formaPg = online ? (formaApp === 'cartao' ? 'cartao_app' : 'pix_app') : metodo;
      const pg = { id: uid(), pedido_id: ped.id, metodo, forma: formaPg, origem: online ? 'app' : 'loja', teste: metodo === 'online_teste', recebedor: online ? 'split' : 'loja',
        taxa_provedor: online ? R.custoProvedor(formaPg, ped.total_cliente) : 0,
        valor: ped.total_cliente, status: 'aguardando', confirmado_em: null, historico: [], criado_em: agora() };
      historicoPg(pg, 'criado'); S.pagamentos.push(pg);
      if (cupomObj) { cupomObj.usos++; S.usos_cupom.push({ id: uid(), cupom_id: cupomObj.id, pedido_id: ped.id, cliente_id: x.id, desconto: c.desconto_total, em: agora(), liberado: false }); }
      evento(ped.id, online ? 'aguardando_pagamento' : 'aguardando_loja', cupomObj ? { cupom: cupomObj.codigo, desconto: c.desconto_total } : null);
      return ped;
    });
  },
  // SIMULADOR DE PAGAMENTO (TESTE): o cliente escolhe o resultado; o "provedor" responde por webhook assinado.
  pagamentoDoPedido(id) { const p = pedidoPorId(id), pg = p && p.cliente_id === usuarioId && pagamentoDo(id); return pg ? { forma: pg.forma, status: pg.status } : null; },
  async simularPagamento(pedidoId, resultado) {
    if (!PAGAMENTO_TESTE) falha('Simulador de pagamento desligado');
    return transacao(() => {
      const p = S.pedidos.find((q) => q.id === pedidoId && q.cliente_id === usuarioId) || falha('Pedido não encontrado');
      const pg = pagamentoDo(p.id);
      if (!['aprovar', 'recusar', 'pendente'].includes(resultado)) falha('Resultado de teste inválido');
      if (!pg?.teste) falha('Este pedido não usa o pagamento de teste');
      if (p.status !== 'aguardando_pagamento') falha('Este pedido não está aguardando pagamento');
      if (pg.status === 'recusado') { pg.status = 'aguardando'; historicoPg(pg, 'nova_tentativa'); }
      if (!['aguardando', 'processando'].includes(pg.status)) falha(`Pagamento ${R.STATUS_PAGAMENTO[pg.status]}`);
      pg.status = 'processando'; historicoPg(pg, 'processando', { resultado_teste: resultado });
      if (resultado === 'pendente') { pg.status = 'aguardando'; historicoPg(pg, 'aguardando', { motivo: 'Cliente ainda não pagou (teste)' }); return { status: 'aguardando' }; }
      const id = uid(), tipo = resultado === 'aprovar' ? 'pagamento.aprovado' : 'pagamento.recusado';
      processarWebhook({ id, pagamento_id: pg.id, tipo, motivo: resultado === 'recusar' ? 'Cartão recusado pelo emissor (teste)' : null, assinatura: assinar(`${id}|${pg.id}|${tipo}`) });
      return { status: pg.status, evento: id };
    });
  },
  // endpoint de webhook (no beta, chamado pelo simulador; reenviar o mesmo evento não aprova duas vezes)
  async webhookPagamento(ev) { return transacao(() => processarWebhook(ev)); },
  assinarTeste: (id, pagamentoId, tipo) => assinar(`${id}|${pagamentoId}|${tipo}`),
  async pedidosCliente() { const x = exigir(); return S.pedidos.filter((p) => p.cliente_id === x.id).map((p) => verPedido(p, 'cliente')).sort((a, b) => b.codigo - a.codigo); },
  async cancelarCliente(id) {
    return transacao(() => {
      const p = S.pedidos.find((q) => q.id === id && q.cliente_id === usuarioId) || falha('Pedido não encontrado');
      if (!['aguardando_pagamento', 'aguardando_loja'].includes(p.status)) falha('A loja já aceitou. Abra uma ocorrência para pedir o cancelamento.');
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
  // MERCADO PAGO (demonstração): em produção é o OAuth da Edge Function mp-conectar; aqui só marca a empresa como conectada.
  async conectarMercadoPago(orgId) {
    return transacao(() => {
      if (!ehMembro(orgId, ['dono', 'gerente'])) falha('Só dono ou gerente conecta o Mercado Pago');
      const o = orgPorId(orgId); o.mp_conectado = true; o.mp_conectado_em = agora(); o.mp_conta_teste = true;
    });
  },
  async desconectarMercadoPago(orgId) {
    return transacao(() => {
      if (!ehMembro(orgId, ['dono', 'gerente'])) falha('Sem permissão');
      const o = orgPorId(orgId); o.mp_conectado = false; o.mp_conectado_em = null;
    });
  },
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
      o.mp_conectado = false;   // empresa nova conecta o próprio Mercado Pago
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
  // ----- categorias da loja (cada loja tem as suas; nome único por loja ignorando maiúsculas, acentos e espaços)
  async salvarCategoria(c) {
    return transacao(() => criarOuEditarCategoria(c));
  },
  async alternarCategoria(id, ativa) {
    return transacao(() => { const c = S.categorias.find((x) => x.id === id) || falha('Categoria não encontrada'); lojaDoUsuario(c.loja_id, ['dono', 'gerente']); c.ativa = !!ativa; });
  },
  async moverCategoria(id, direcao) {
    return transacao(() => {
      const c = S.categorias.find((x) => x.id === id) || falha('Categoria não encontrada'); lojaDoUsuario(c.loja_id, ['dono', 'gerente']);
      const lista = S.categorias.filter((x) => x.loja_id === c.loja_id).sort((a, b) => a.ordem - b.ordem);
      const i = lista.indexOf(c), j = i + direcao; if (j < 0 || j >= lista.length) return;
      [lista[i], lista[j]] = [lista[j], lista[i]]; lista.forEach((x, k) => { x.ordem = k; });
    });
  },
  // excluir: com produtos vinculados, exige uma categoria de destino da mesma loja para transferir
  async apagarCategoria(id, destinoId = null) {
    return transacao(() => {
      const c = S.categorias.find((x) => x.id === id) || falha('Categoria não encontrada'); lojaDoUsuario(c.loja_id, ['dono', 'gerente']);
      const vinculados = S.produtos.filter((p) => p.categoria_id === id);
      if (vinculados.length) {
        const d = S.categorias.find((x) => x.id === destinoId && x.loja_id === c.loja_id && x.id !== id) || falha(`Escolha para qual categoria vão os ${vinculados.length} produto(s)`);
        vinculados.forEach((p) => { p.categoria_id = d.id; });
      }
      S.categorias = S.categorias.filter((x) => x.id !== id);
      S.categorias.filter((x) => x.loja_id === c.loja_id).sort((a, b) => a.ordem - b.ordem).forEach((x, k) => { x.ordem = k; });
      return vinculados.length;
    });
  },
  async salvarProduto(p) {
    return transacao(() => {
      const l = lojaPorId(p.loja_id); if (!l || !ehMembro(l.organizacao_id, ['dono', 'gerente'])) falha('Só dono ou gerente edita o catálogo');
      if (p.id) { const antigo = S.produtos.find((x) => x.id === p.id); if (!antigo || antigo.loja_id !== l.id) falha('Produto não encontrado nesta loja'); }
      if (!p.nome?.trim()) falha('Informe o nome do produto');
      if (!(Number(p.preco) > 0)) falha('Preço inválido');
      if (p.preco_promocional && !(Number(p.preco_promocional) > 0 && Number(p.preco_promocional) < Number(p.preco))) falha('O preço promocional precisa ser menor que o preço de venda');
      if (!(Number(p.peso_kg) >= 0)) falha('Peso inválido');
      if (p.estoque !== '' && p.estoque != null && !(Number(p.estoque) >= 0)) falha('Estoque inválido');
      if ((p.imagens || []).length > 5) falha('Máximo de 5 fotos');
      // categoria: existente desta loja ou nova (criada na hora, sem duplicar)
      let categoria_id = p.categoria_id;
      if (p.nova_categoria?.trim()) categoria_id = criarOuEditarCategoria({ loja_id: l.id, nome: p.nova_categoria }).id;
      const cat = S.categorias.find((x) => x.id === categoria_id && x.loja_id === l.id) || falha('Escolha ou crie uma categoria desta loja');
      const variacoes = (p.variacoes || []).filter((v) => v.nome?.trim()).map((v) => {
        if (!(Number(v.preco) > 0)) falha(`Preço inválido na opção "${v.nome}"`);
        return { id: v.id || uid(), nome: R.limparNome(v.nome), preco: r2(+v.preco) };
      });
      const { nova_categoria, ...resto } = p;
      const limpo = { ...resto, nome: R.limparNome(p.nome), categoria_id: cat.id, preco: r2(+p.preco), preco_promocional: p.preco_promocional ? r2(+p.preco_promocional) : null, peso_kg: r2(+p.peso_kg),
        estoque: p.estoque === '' || p.estoque == null ? null : Math.floor(+p.estoque), restricao: p.restricao || null, variacoes };
      const i = S.produtos.findIndex((x) => x.id === p.id);
      if (i >= 0) S.produtos[i] = { ...S.produtos[i], ...limpo, loja_id: l.id };
      else S.produtos.push({ disponivel: true, ordem: 0, imagens: [], ...limpo, loja_id: l.id, id: uid() });
      return { categoria_id: cat.id };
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
    // pedido pelo app só chega à loja depois do pagamento aprovado
    return S.pedidos.filter((p) => p.loja_id === lojaId && S.eventos.some((e) => e.pedido_id === p.id && e.tipo === 'aguardando_loja'))
      .map((p) => verPedido(p, 'loja')).sort((a, b) => b.codigo - a.codigo);
  },
  async lojaAceitar(id, previsaoMin) {
    return transacao(() => {
      const p = pedidoDaLoja(id);
      if (p.status !== 'aguardando_loja') falha('Pedido não está aguardando aceite');
      if (!(previsaoMin >= 1 && previsaoMin <= 240)) falha('Previsão inválida');
      const l = lojaPorId(p.loja_id), r = regras(p.zona_id);
      // a pé só entra se o pagamento pelo app estiver APROVADO agora (validação no servidor, não na tela)
      const mods = R.modalidadesDoPedido({ km: p.km_rota, pesoKg: p.peso_total_kg, restricoes: p.itens.map((i) => i.restricao).filter(Boolean), pagamento: pagamentoDo(p.id), loja: l, r });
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
  // JÁ PAGO: a loja confirma que recebeu direto (Pix na chave da loja, dinheiro ou maquininha). Nunca aprova pagamento pelo app.
  async lojaConfirmarPagamento(id, forma = null) {
    return transacao(() => {
      const p = pedidoDaLoja(id); if (!ehMembro(p.organizacao_id)) falha('Só a equipe da loja confirma pagamento');
      const pg = pagamentoDo(p.id) || falha('Pedido sem pagamento');
      if (pg.origem === 'app') falha('Pagamento pelo app só é aprovado pela confirmação do provedor de pagamento. A loja não pode aprovar manualmente.');
      if (pg.status === 'aprovado') falha('Este pagamento já foi confirmado');
      if (pg.status !== 'aguardando') falha(`Pagamento ${R.STATUS_PAGAMENTO[pg.status]}: não pode ser confirmado`);
      if (['cancelado', 'recusado'].includes(p.status)) falha('Pedido cancelado');
      const f = forma || pg.metodo;
      if (!['pix_loja', 'dinheiro_entrega', 'cartao_entrega'].includes(f)) falha('Forma de pagamento inválida');
      pg.status = 'aprovado'; pg.forma = f; pg.confirmado_em = agora(); pg.confirmado_por = usuarioId; pg.confirmacao_manual = true;
      historicoPg(pg, 'ja_pago', { forma: f });
      lancar(p.id, 'cliente:' + p.cliente_id, 'loja:' + p.loja_id, 'produtos', p.total_cliente, 'realizado', `JÁ PAGO: recebido pela loja (${R.METODOS[f]}) · ${nome(usuarioId)}`);
      evento(p.id, 'pagamento_confirmado', { forma: R.METODOS[f], por: nome(usuarioId) });
    });
  },

  // ----- cupons da loja (isolados por loja; validados de novo na criação do pedido)
  async cupons(lojaId) {
    lojaDoUsuario(lojaId);
    return S.cupons.filter((c) => c.loja_id === lojaId).map((c) => {
      const usos = S.usos_cupom.filter((u) => u.cupom_id === c.id && !u.liberado);
      const peds = usos.map((u) => pedidoPorId(u.pedido_id)).filter(Boolean);
      return { ...c, pedidos: peds.length, entregues: peds.filter((p) => p.status === 'entregue').length,
        desconto_concedido: r2(usos.reduce((s, u) => s + u.desconto, 0)), vendas: r2(peds.filter((p) => p.status === 'entregue').reduce((s, p) => s + p.subtotal, 0)) };
    }).sort((a, b) => b.criado_em.localeCompare(a.criado_em));
  },
  async salvarCupom(c) {
    return transacao(() => {
      lojaDoUsuario(c.loja_id, ['dono', 'gerente']);
      const codigo = R.normalizarCodigo(c.codigo);
      if (codigo.length < 3) falha('Código com pelo menos 3 letras ou números');
      if (!R.TIPOS_CUPOM[c.tipo]) falha('Tipo de cupom inválido');
      if (c.tipo === 'percentual' && !(c.valor > 0 && c.valor <= 100)) falha('Percentual entre 1 e 100');
      if (c.tipo === 'fixo' && !(c.valor > 0)) falha('Informe o valor do desconto');
      if (c.inicio && c.fim && c.fim < c.inicio) falha('A validade termina antes de começar');
      if (S.cupons.some((x) => x.loja_id === c.loja_id && x.codigo === codigo && x.id !== c.id)) falha('Já existe um cupom com esse código nesta loja');
      const num = (v) => (v === '' || v == null ? null : r2(+v));
      const limpo = { codigo, tipo: c.tipo, valor: c.tipo === 'frete_gratis' ? 0 : r2(+c.valor), pedido_minimo: num(c.pedido_minimo) || 0, desconto_maximo: num(c.desconto_maximo),
        inicio: c.inicio || null, fim: c.fim || null, limite_total: num(c.limite_total), limite_por_cliente: num(c.limite_por_cliente),
        custeio: c.custeio || 'loja', pct_loja: c.custeio === 'dividido' ? Math.min(100, Math.max(0, +c.pct_loja || 50)) : c.custeio === 'plataforma' ? 0 : 100, ativo: c.ativo !== false };
      if (limpo.custeio !== 'loja' && !ehOperador()) {   // desconto bancado pelo VIZIN depende de acordo comercial
        const o = orgPorId(lojaPorId(c.loja_id).organizacao_id); if (!o.fundador) falha('Cupom bancado pelo VIZIN só com acordo comercial (fale com a operação)');
      }
      const atual = S.cupons.find((x) => x.id === c.id && x.loja_id === c.loja_id);
      if (c.id && !atual) falha('Cupom não encontrado nesta loja');
      if (atual) Object.assign(atual, limpo);
      else S.cupons.push({ id: uid(), loja_id: c.loja_id, usos: 0, criado_em: agora(), ...limpo });
    });
  },
  async alternarCupom(id, ativo) {
    return transacao(() => { const c = S.cupons.find((x) => x.id === id) || falha('Cupom não encontrado'); lojaDoUsuario(c.loja_id, ['dono', 'gerente']); c.ativo = !!ativo; });
  },

  // ----- maquininhas físicas da loja (controle de quem está com o equipamento; não confirmam pagamento sozinhas)
  async maquininhas(lojaId) {
    lojaDoUsuario(lojaId);
    return S.maquininhas.filter((m) => m.loja_id === lojaId).map((m) => ({ ...m, entregador_nome: nome(m.entregador_id) }));
  },
  async salvarMaquininha(m) {
    return transacao(() => {
      lojaDoUsuario(m.loja_id, ['dono', 'gerente']);
      if (!m.identificacao?.trim()) falha('Informe a identificação do equipamento');
      const atual = S.maquininhas.find((x) => x.id === m.id && x.loja_id === m.loja_id);
      if (atual) { atual.identificacao = m.identificacao.trim(); atual.serial = m.serial || ''; }
      else S.maquininhas.push({ id: uid(), loja_id: m.loja_id, identificacao: m.identificacao.trim(), serial: m.serial || '', status: 'disponivel', entregador_id: null,
        historico: [{ em: agora(), acao: 'cadastro', por: nome(usuarioId) }] });
    });
  },
  async movimentarMaquininha(id, acao, { entregadorId = null, obs = '' } = {}) {
    return transacao(() => {
      const m = S.maquininhas.find((x) => x.id === id) || falha('Equipamento não encontrado');
      lojaDoUsuario(m.loja_id, ['bloquear', 'desbloquear', 'indisponivel'].includes(acao) ? ['dono', 'gerente'] : undefined);
      if (acao === 'retirada') {
        if (m.status !== 'disponivel') falha('Equipamento não está disponível');
        const e = S.entregadores.find((x) => x.id === entregadorId && x.status === 'aprovado') || falha('Escolha um entregador aprovado');
        m.status = 'com_entregador'; m.entregador_id = e.id;
      } else if (acao === 'devolucao') {
        if (m.status !== 'com_entregador') falha('Equipamento não está com entregador'); m.status = 'disponivel'; m.entregador_id = null;
      } else if (acao === 'ocorrencia') { if (!obs.trim()) falha('Descreva a ocorrência'); }
      else if (acao === 'bloquear') { m.status = 'bloqueada'; }
      else if (acao === 'indisponivel') { m.status = 'indisponivel'; }
      else if (acao === 'desbloquear') { if (m.status === 'com_entregador') falha('Registre a devolução primeiro'); m.status = 'disponivel'; m.entregador_id = null; }
      else falha('Ação inválida');
      m.historico.push({ em: agora(), acao, por: nome(usuarioId), entregador: entregadorId ? nome(entregadorId) : null, obs: obs || null });
    });
  },
  // entregadores que já trabalharam para a loja ou estão aprovados na zona (para registrar retirada de maquininha)
  async entregadoresDaZona(lojaId) {
    const l = lojaDoUsuario(lojaId);
    return S.entregadores.filter((e) => e.zona_id === l.zona_id && e.status === 'aprovado').map((e) => ({ id: e.id, nome: nome(e.id), modalidade: e.modalidade }));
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
  // cadastro completo do entregador. Dados pessoais ficam só com o entregador e a operação (no Supabase: schema private + bucket privado).
  async salvarEntregador(d) {
    return transacao(() => {
      const x = exigir();
      const zonaId = zonaDoPonto(x.local)?.id || 'z-tag-norte';
      const r = regras(zonaId);
      if (!r.modalidades_ativas.includes(d.modalidade)) falha('Modalidade não disponível nesta zona');
      if (['moto', 'carro'].includes(d.modalidade) && !d.placa) falha('Moto e carro precisam de placa');
      if (!d.termos) falha('É preciso aceitar os termos de uso e as regras de segurança');
      let e = S.entregadores.find((y) => y.id === x.id);
      const pessoais = validarDadosEntregador(d, !e || !e.dados?.cpf);
      if (e) {
        if (['bloqueado'].includes(e.status)) falha('Cadastro bloqueado. Fale com a operação VIZIN.');
        if (e.modalidade !== d.modalidade) { e.status = 'aguardando_verificacao'; e.online = false; e.local = null; }   // nova modalidade volta para análise
        Object.assign(e, { modalidade: d.modalidade, placa: d.placa || null });
        e.dados = { ...e.dados, ...pessoais, cpf: e.dados?.cpf || pessoais.cpf };
      } else {
        e = { id: x.id, zona_id: zonaId, modalidade: d.modalidade, placa: d.placa || null, status: 'incompleto', motivo_status: null,
          online: false, local: null, entregas_concluidas: 0, idade_verificada: false, termos_versao: 'v1', termos_aceitos_em: agora(),
          dados: pessoais, documentos: [], criado_em: agora() };
        S.entregadores.push(e);
      }
      atualizarStatusCadastro(e);
      return e.status;
    });
  },
  // ----- rastreamento por GPS (só durante a entrega ativa e só com o entregador compartilhando)
  async enviarPosicao(entregaId, p) {
    return transacao(() => {
      const en = S.entregas.find((x) => x.id === entregaId && x.entregador_id === usuarioId) || falha('Entrega não encontrada');
      if (!['atribuida', 'coletada'].includes(en.status)) { encerrarRastro(en.id); falha('A entrega não está ativa: compartilhamento encerrado'); }
      if (!(Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180)) falha('Posição inválida');
      const r = (S.rastros[en.id] ||= { pontos: [], compartilhando: true, iniciado_em: agora() });
      r.compartilhando = true;
      const pt = { lat: +(+p.lat).toFixed(6), lng: +(+p.lng).toFixed(6), precisao: p.precisao ? Math.round(p.precisao) : null, fonte: p.fonte || 'gps', em: agora() };
      r.ultima = pt; r.pontos.push(pt); if (r.pontos.length > 400) r.pontos.splice(0, r.pontos.length - 400);
      const e = S.entregadores.find((y) => y.id === usuarioId); if (e) e.local = { lat: pt.lat, lng: pt.lng };
    });
  },
  async pararCompartilhar(entregaId) {
    return transacao(() => {
      const en = S.entregas.find((x) => x.id === entregaId && x.entregador_id === usuarioId) || falha('Entrega não encontrada');
      const r = S.rastros[en.id]; if (r) { r.compartilhando = false; r.pausado_em = agora(); }
    });
  },
  // DEMONSTRAÇÃO: diz quem precisa agir agora no pedido e em qual conta entrar, para testar o fluxo inteiro sozinho
  demoProximoPasso(pedidoId) {
    const p = pedidoPorId(pedidoId); if (!p) return null;
    const l = lojaPorId(p.loja_id), en = entregaDoPedido(p.id);
    const gestor = S.membros.find((m) => m.organizacao_id === l.organizacao_id && m.usuario_id !== p.cliente_id && ['dono', 'gerente', 'atendente'].includes(m.papel))
      || S.membros.find((m) => m.organizacao_id === l.organizacao_id);
    const loja = (texto) => gestor && { texto, usuario_id: gestor.usuario_id, papel: 'parceiro', nome: nome(gestor.usuario_id) };
    if (p.status === 'aguardando_pagamento') return { texto: 'Falta pagar: use "Pagar agora" acima.' };
    if (p.status === 'aguardando_loja') return loja('A loja precisa aceitar o pedido.');
    if (en && en.status === 'ofertando') {
      const o = S.ofertas.find((x) => x.entrega_id === en.id && x.status === 'pendente');
      return o ? { texto: `Oferta enviada para ${nome(o.entregador_id)}${S.entregadores.find((e) => e.id === o.entregador_id)?.modalidade === 'a_pe' ? ' (a pé)' : ''}: falta aceitar.`, usuario_id: o.entregador_id, papel: 'entregador', nome: nome(o.entregador_id) }
        : { texto: 'Procurando entregador perto da loja…' };
    }
    if (en && en.status === 'intervencao') return { texto: 'Ninguém aceitou a tempo: o operador pode reofertar ou atribuir.', usuario_id: 'u-op', papel: 'operador', nome: 'Operador VIZIN' };
    if (en && ['atribuida', 'coletada'].includes(en.status)) return { texto: en.status === 'atribuida' ? `${nome(en.entregador_id)} vai buscar o pedido na loja.` : `${nome(en.entregador_id)} está a caminho com o pedido.`, usuario_id: en.entregador_id, papel: 'entregador', nome: nome(en.entregador_id) };
    if (['em_preparo', 'pronto'].includes(p.status)) return loja(p.status === 'em_preparo' ? 'A loja está preparando: marque "Pronto" para chamar o entregador.' : 'Pedido pronto na loja.');
    return null;
  },
  // o cliente vê o entregador só enquanto a entrega está ativa; depois disso não há posição
  async rastreio(pedidoId) {
    const p = pedidoPorId(pedidoId); if (!p) return null;
    const en = entregaDoPedido(p.id);
    if (!(p.cliente_id === usuarioId || ehOperador() || en?.entregador_id === usuarioId)) return null;
    const l = lojaPorId(p.loja_id);
    const base = { loja_local: l.local, loja_nome: l.nome, destino: p.destino, rota_planejada: p.rota_pontos || [l.local, p.destino], km_fonte: p.km_fonte || 'estimada' };
    if (!en || !en.entregador_id) return { ...base, estado: 'sem_entregador' };
    if (FIM_ENTREGA.includes(en.status)) return { ...base, estado: 'encerrado' };
    const r = S.rastros[en.id];
    const mod = S.entregadores.find((x) => x.id === en.entregador_id)?.modalidade;
    return { ...base, estado: en.status, modalidade: mod, entregador_nome: nome(en.entregador_id), compartilhando: !!r?.compartilhando, ultima: r?.ultima || null,
      percorrido: (r?.pontos || []).filter((q) => Date.parse(q.em) >= Date.parse(en.atribuida_em || 0)).map(({ lat, lng }) => ({ lat, lng })) };
  },
  // ----- chat cliente ↔ entregador (sem telefones; aberto só durante a entrega; histórico guardado por 30 dias)
  async mensagens(pedidoId) {
    const p = pedidoPorId(pedidoId) || falha('Pedido não encontrado');
    const papel = papelNoChat(p) || falha('Sem acesso a esta conversa');
    const en = entregaDoPedido(p.id);
    return { papel, aberto: !!en && ['atribuida', 'coletada'].includes(en.status) && !!en.entregador_id,
      outro: papel === 'cliente' ? nome(en?.entregador_id) : nome(p.cliente_id),
      lista: S.mensagens.filter((m) => m.pedido_id === p.id).map((m) => ({ ...m, autor_nome: nome(m.autor_id), minha: m.autor_id === usuarioId })) };
  },
  async enviarMensagem(pedidoId, texto) {
    return transacao(() => {
      const p = pedidoPorId(pedidoId) || falha('Pedido não encontrado');
      const papel = papelNoChat(p); if (!['cliente', 'entregador'].includes(papel)) falha('Só cliente e entregador conversam aqui');
      const en = entregaDoPedido(p.id);
      if (!en || !['atribuida', 'coletada'].includes(en.status)) falha('A conversa fica aberta só durante a entrega');
      const t = String(texto || '').trim(); if (!t) falha('Escreva uma mensagem'); if (t.length > 500) falha('Mensagem com até 500 caracteres');
      S.mensagens.push({ id: uid(), pedido_id: p.id, autor_id: usuarioId, papel, texto: ocultarTelefone(t), em: agora(), lida_por: [usuarioId] });
    });
  },
  async marcarLidas(pedidoId) {
    const p = pedidoPorId(pedidoId); if (!p || !papelNoChat(p)) return;
    if (!S.mensagens.some((m) => m.pedido_id === pedidoId && !m.lida_por.includes(usuarioId))) return;
    return transacao(() => S.mensagens.filter((m) => m.pedido_id === pedidoId && !m.lida_por.includes(usuarioId)).forEach((m) => m.lida_por.push(usuarioId)));
  },
  // total de mensagens não lidas do usuário (selo no topo)
  naoLidas() { return usuarioId ? S.mensagens.filter((m) => m.autor_id !== usuarioId && !m.lida_por.includes(usuarioId) && papelNoChat(pedidoPorId(m.pedido_id))).length : 0; },
  // ----- carteira do entregador: valores registrados (previstos) x recebidos de fato (confirmados por ele)
  async carteira() {
    const e = S.entregadores.find((y) => y.id === usuarioId) || falha('Cadastro não encontrado');
    const reps = S.repasses.filter((x) => x.entregador_id === e.id);
    const ini = (d) => { const x = new Date(); if (d === 'dia') x.setHours(0, 0, 0, 0); if (d === 'semana') { x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); } if (d === 'mes') { x.setHours(0, 0, 0, 0); x.setDate(1); } return x.getTime(); };
    const soma = (lista) => r2(lista.reduce((s, x) => s + x.valor, 0));
    const desde = (t) => reps.filter((x) => Date.parse(x.criado_em) >= t);
    const ajustes = S.lancamentos.filter((l) => l.para === 'entregador:' + e.id && l.tipo === 'ajuste').map((l) => ({ ...l, codigo: pedidoPorId(l.pedido_id)?.codigo }));
    return {
      registrado: soma(reps), pendente: soma(reps.filter((x) => x.status === 'pendente')), pago_sem_confirmar: soma(reps.filter((x) => x.status === 'pago')),
      recebido: soma(reps.filter((x) => x.status === 'confirmado')), dia: soma(desde(ini('dia'))), semana: soma(desde(ini('semana'))), mes: soma(desde(ini('mes'))),
      entregas: S.entregas.filter((x) => x.entregador_id === e.id && x.status === 'concluida').length, falhas: S.entregas.filter((x) => x.entregador_id === e.id && x.status === 'falhou').length,
      ajustes, movimentos: reps.map((x) => ({ ...x, codigo: pedidoPorId(x.pedido_id)?.codigo, loja: lojaPorId(pedidoPorId(x.pedido_id)?.loja_id)?.nome })).reverse(),
    };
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
      en.status = 'concluida'; en.concluida_em = agora(); en.recebedor_nome = recebedor.trim(); encerrarRastro(en.id);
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
      en.status = 'falhou'; en.concluida_em = agora(); encerrarRastro(en.id); p.status = 'falha_entrega'; p.concluido_em = agora(); p.motivo = R.OCORRENCIAS[tipo];
      S.pagamentos.filter((x) => x.pedido_id === p.id && ['aguardando', 'processando'].includes(x.status)).forEach((x) => { x.status = 'cancelado'; historicoPg(x, 'cancelado', { motivo: 'Entrega não realizada' }); });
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
      if (tipo === 'entregador') {
        if (!['incompleto', 'aguardando_verificacao', 'em_analise', 'aprovado', 'recusado', 'bloqueado'].includes(status)) falha('Status de entregador inválido');
        if (['recusado', 'bloqueado'].includes(status) && !motivo?.trim()) falha('Informe o motivo');
        if (status !== 'aprovado' && S.entregas.some((x) => x.entregador_id === alvo.id && ['atribuida', 'coletada'].includes(x.status))) falha('Entregador com entrega em andamento: reatribua a entrega antes');
        alvo.motivo_status = motivo; if (status !== 'aprovado') { alvo.online = false; alvo.local = null; } else alvo.idade_verificada = true;
      }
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
