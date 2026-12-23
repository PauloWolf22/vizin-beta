// ATENÇÃO: adaptador herdado do protótipo Pertinho, ainda NÃO atualizado para as RPCs do VIZIN (supabase/migrations/002_regras.sql).
// Reescrever junto com o primeiro projeto Supabase real. Enquanto SUPABASE_URL estiver vazio, o app usa api/demo.js.
// Modo produção: Supabase (Postgres + PostGIS + Auth + Storage + Realtime).
// Mesma interface de demo.js. Toda regra de dinheiro e de aceite roda no banco (RPCs de 002_funcoes.sql).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js?v=202612230013';
import * as R from '../regras.js?v=202612230013';

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const ouvintes = new Set();
const avisar = () => ouvintes.forEach((cb) => cb());
const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const ewkt = (p) => `SRID=4326;POINT(${p.lng} ${p.lat})`;
const ponto = (o, lat = 'lat', lng = 'lng') => (o && o[lat] != null ? { lat: o[lat], lng: o[lng] } : null);

let C = { usuario: null, bairro: null, tarifas: R.TARIFAS_PADRAO, saldo: 0 };
let canal = null;

async function carregarSessao() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { C.usuario = null; return; }
  const perfil = ok(await sb.from('perfis').select('*').eq('id', session.user.id).single());
  const end = (await sb.from('enderecos').select('*').eq('usuario_id', perfil.id).eq('padrao', true).maybeSingle()).data;
  const [lat, lng] = end ? await coordsEndereco(end.id) : [null, null];
  C.usuario = { ...perfil, local: lat != null ? { lat, lng } : null, endereco: end ? `${end.logradouro} ${end.numero || ''} ${end.complemento || ''}`.trim() : '' };
  C.bairro = ok(await sb.from('bairros').select('id,nome,cidade,uf,raio_km').eq('id', perfil.bairro_id).single());
  C.tarifas = ok(await sb.from('tarifas').select('params').eq('bairro_id', perfil.bairro_id).single()).params;
  C.saldo = ok(await sb.rpc('meu_saldo'));
  ligarTempoReal();
}

async function coordsEndereco(id) {
  // enderecos não tem lat/lng gerados; lemos via RPC simples
  const { data } = await sb.rpc('endereco_coords', { p_id: id });
  return data ? [data.lat, data.lng] : [null, null];
}

function ligarTempoReal() {
  if (canal) sb.removeChannel(canal);
  // RLS filtra: cada um só recebe mudanças dos pedidos que pode ver
  canal = sb.channel('pedidos').on('postgres_changes', { event: '*', schema: 'public', table: 'pedidos' }, async () => {
    C.saldo = (await sb.rpc('meu_saldo')).data ?? C.saldo;
    avisar();
  }).subscribe();
}

const mapLoja = (l) => l && ({ ...l, local: ponto(l) });

export const api = {
  modo: 'supabase',

  async iniciar() {
    await carregarSessao();
    sb.auth.onAuthStateChange(() => setTimeout(async () => { await carregarSessao(); avisar(); }, 0)); // nunca await dentro do callback
  },
  ouvir(cb) { ouvintes.add(cb); return () => ouvintes.delete(cb); },

  sessao: () => C.usuario,
  usuariosDemo: () => [],
  async entrarEmail(email, senha, criar = false, nome = '') {
    ok(criar ? await sb.auth.signUp({ email, password: senha, options: { data: { nome } } })
             : await sb.auth.signInWithPassword({ email, password: senha }));
  },
  async sair() { await sb.auth.signOut(); },
  async atualizarMeuLocal(local, endereco) {
    ok(await sb.rpc('salvar_endereco_padrao', { p_lat: local.lat, p_lng: local.lng, p_texto: endereco ?? C.usuario.endereco ?? '' }));
    await carregarSessao(); avisar();
  },

  bairro: () => C.bairro,
  tarifas: () => C.tarifas,
  async salvarTarifas(params) { ok(await sb.rpc('admin_tarifas', { p_bairro: C.bairro.id, p_params: params })); C.tarifas = params; avisar(); },

  urlFoto: (path) => (path ? (path.startsWith('data:') ? path : sb.storage.from('fotos').getPublicUrl(path).data.publicUrl) : null),
  async subirFoto(lojaId, blob) {
    const path = `lojas/${lojaId}/${crypto.randomUUID()}.webp`;
    ok(await sb.storage.from('fotos').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000' }));
    return path;
  },

  async lojas() {
    const lst = ok(await sb.from('estabelecimentos').select('*').eq('status', 'aprovado'));
    const u = C.usuario;
    return lst.map(mapLoja).map((l) => ({ ...l, km_rota: u?.local ? R.kmRota(l.local, u.local, C.tarifas) : null }))
      .sort((a, b) => (a.km_rota ?? 0) - (b.km_rota ?? 0));
  },
  async loja(id) { return mapLoja(ok(await sb.from('estabelecimentos').select('*').eq('id', id).single())); },
  async produtos(lojaId, { todos = false } = {}) {
    let q = sb.from('produtos').select('*').eq('estabelecimento_id', lojaId).order('ordem').order('nome');
    if (!todos) q = q.eq('ativo', true);
    return ok(await q);
  },

  async minhasLojas() { return ok(await sb.from('estabelecimentos').select('*').eq('dono_id', C.usuario.id)).map(mapLoja); },
  async salvarLoja(d) {
    const { id, local, lat, lng, km_rota, status, nota, avaliacoes, dono_id, criado_em, ...campos } = d;
    const linha = { ...campos, local: ewkt(local) };
    const r = id ? ok(await sb.from('estabelecimentos').update(linha).eq('id', id).select().single())
                 : ok(await sb.from('estabelecimentos').insert({ ...linha, dono_id: C.usuario.id, bairro_id: C.bairro.id }).select().single());
    await carregarSessao(); avisar();
    return mapLoja(r);
  },
  async salvarProduto(p) {
    const linha = { ...p, preco: Number(p.preco), preco_promocional: p.preco_promocional ? Number(p.preco_promocional) : null,
      estoque: p.estoque === '' || p.estoque == null ? null : Number(p.estoque) };
    ok(p.id ? await sb.from('produtos').update(linha).eq('id', p.id) : await sb.from('produtos').insert(linha));
    avisar();
  },
  async apagarProduto(id) { ok(await sb.from('produtos').delete().eq('id', id)); avisar(); },
  async pedidosLoja(lojaId) {
    return ok(await sb.from('pedidos').select('*, itens:itens_pedido(*)').eq('estabelecimento_id', lojaId).order('codigo', { ascending: false }).limit(100));
  },
  async lojaStatus(id, status, motivo) { ok(await sb.rpc('loja_atualizar_status', { p_pedido: id, p_status: status, p_motivo: motivo ?? null })); avisar(); },

  async cotar(lojaId, itens, usarCarteira = false, gorjeta = 0) {
    const loja = await api.loja(lojaId);
    if (!C.usuario?.local || !loja) return null;
    return R.calcularPedido({ itens, loja, destino: C.usuario.local, gorjeta, usarCarteira, saldoCarteira: C.saldo, t: C.tarifas });
  },
  async criarPedido({ lojaId, itens, pagamento, gorjeta = 0, usarCarteira = false, observacao = '' }) {
    const ped = ok(await sb.rpc('criar_pedido', {
      p_estabelecimento: lojaId,
      p_itens: itens.map((i) => ({ produto_id: i.produto_id, quantidade: i.quantidade, observacao: i.observacao || null })),
      p_endereco: { texto: C.usuario.endereco }, p_lat: C.usuario.local.lat, p_lng: C.usuario.local.lng,
      p_pagamento: pagamento, p_gorjeta: gorjeta, p_usar_carteira: usarCarteira, p_observacao: observacao || null,
    }));
    // Pagamento: chamar a Edge Function "pagamentos" (cria cobrança Pix/cartão com split no gateway).
    // await sb.functions.invoke('pagamentos', { body: { pedido_id: ped.id } });
    C.saldo = ok(await sb.rpc('meu_saldo')); avisar();
    return ped;
  },
  async pedidosCliente() {
    const lst = ok(await sb.from('pedidos').select('*, itens:itens_pedido(*), loja:estabelecimentos(nome), avaliacoes(alvo)')
      .eq('cliente_id', C.usuario.id).order('codigo', { ascending: false }).limit(50));
    return Promise.all(lst.map(async (p) => ({ ...p, loja_nome: p.loja?.nome, avaliado: (p.avaliacoes || []).map((a) => a.alvo),
      pin: ['entregue', 'cancelado'].includes(p.status) ? null : (await sb.rpc('meu_pin', { p_pedido: p.id })).data })));
  },
  async cancelarCliente(id) { ok(await sb.rpc('cliente_cancelar', { p_pedido: id })); avisar(); },
  async avaliar(id, alvo, nota) { ok(await sb.rpc('avaliar_pedido', { p_pedido: id, p_alvo: alvo, p_nota: nota })); avisar(); },

  saldo: () => C.saldo,
  async extrato() { return ok(await sb.from('carteira_lancamentos').select('*').eq('usuario_id', C.usuario.id).order('id', { ascending: false }).limit(100)); },
  async sacar(valor) { ok(await sb.functions.invoke('saque', { body: { valor } })); avisar(); },

  async meuEntregador() {
    const e = (await sb.from('entregadores').select('*').eq('id', C.usuario?.id).maybeSingle()).data;
    return e && { ...e, local: ponto(e) };
  },
  async salvarEntregador(d) {
    const linha = { veiculo: d.veiculo, placa: d.placa || null };
    const existe = await api.meuEntregador();
    ok(existe ? await sb.from('entregadores').update(linha).eq('id', C.usuario.id)
              : await sb.from('entregadores').insert({ ...linha, id: C.usuario.id, bairro_id: C.bairro.id }));
    // documentos (CPF, selfie, CNH) vão para o bucket privado "documentos" e para private.documentos_entregador por Edge Function
    await carregarSessao(); avisar();
  },
  async posicao(local, online) { ok(await sb.rpc('entregador_posicao', { p_lat: local?.lat ?? 0, p_lng: local?.lng ?? 0, p_online: online })); avisar(); },
  async ofertas() {
    const lst = ok(await sb.rpc('ofertas_proximas'));
    return lst.map((o) => ({ ...o, elegivel: true }));   // o banco já devolve só as elegíveis
  },
  async aceitar(id) { ok(await sb.rpc('aceitar_pedido', { p_pedido: id })); avisar(); },
  async minhaEntrega() {
    const p = (await sb.from('pedidos').select('*, itens:itens_pedido(*), loja:estabelecimentos(*)').eq('entregador_id', C.usuario.id)
      .in('status', ['aceito', 'pronto', 'em_rota']).maybeSingle()).data;
    if (!p) return null;
    return { ...p, destino: ponto(p, 'destino_lat', 'destino_lng'), loja: mapLoja(p.loja), ganho: R.ganhoEntregador(p, C.tarifas) };
  },
  async desistir(id) { ok(await sb.rpc('entregador_desistir', { p_pedido: id })); avisar(); },
  async coletar(id) { ok(await sb.rpc('coletar_pedido', { p_pedido: id })); avisar(); },
  async concluir(id, pin) { ok(await sb.rpc('concluir_entrega', { p_pedido: id, p_pin: String(pin) })); avisar(); },
  async historicoEntregas() {
    return ok(await sb.from('pedidos').select('*').eq('entregador_id', C.usuario.id).eq('status', 'entregue').order('codigo', { ascending: false }).limit(50));
  },
  async expandirOfertas() { /* roda no servidor pelo pg_cron */ },

  async cadastros() {
    const lojas = ok(await sb.from('estabelecimentos').select('*, dono:perfis(nome)')).map((l) => ({ ...mapLoja(l), dono: l.dono?.nome }));
    const entregadores = ok(await sb.from('entregadores').select('*, perfil:perfis(nome)')).map((e) => ({ ...e, nome: e.perfil?.nome }));
    return { lojas, entregadores };
  },
  async statusCadastro(tipo, id, status) { ok(await sb.rpc('admin_status_cadastro', { p_tipo: tipo, p_id: id, p_status: status })); avisar(); },
  async metricas() { return ok(await sb.rpc('admin_metricas')); },
};
