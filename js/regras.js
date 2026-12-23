// VIZIN · regras de negócio em JavaScript.
// Espelho de supabase/migrations/002_regras.sql. No modo demonstração valem de verdade;
// com Supabase servem só de prévia na tela (o banco recalcula tudo).

export const REGRAS_PADRAO = {
  taxa_entrega: { base: 5, por_km: 1.5, minimo: 6, maximo: 18, arredondar: 0.5, fator_rota: 1.3 },
  remuneracao: { pct_taxa: 1, minimo: 6, falha_pct: 0.5 },
  modalidades_ativas: ['a_pe', 'bicicleta', 'bike_eletrica', 'moto', 'carro'],
  a_pe: { exige_pagamento_app: true },   // a pé só com pagamento pelo app aprovado (regra do piloto)
  limite_km: { a_pe: 2, bicicleta: 4, bike_eletrica: 6, moto: 10, carro: 10 },
  carga_max_kg: { a_pe: 8, bicicleta: 8, bike_eletrica: 12, moto: 25, carro: 120 },
  raio_busca_km: { a_pe: 1.2, bicicleta: 2, bike_eletrica: 3, moto: 5, carro: 5 },
  oferta: { grupo: 3, segundos: 45, rodadas: 3, expansao: 0.5 },
  novato: { entregas: 10, valor_maximo: 150 },
  loja: { prazo_aceite_min: 5 },
};

export const MODALIDADES = ['a_pe', 'bicicleta', 'bike_eletrica', 'moto', 'carro'];
export const NOME_MODALIDADE = { a_pe: 'A pé', bicicleta: 'Bicicleta', bike_eletrica: 'Bicicleta elétrica', moto: 'Moto', carro: 'Carro' };
export const ICONE_MODALIDADE = { a_pe: '🚶', bicicleta: '🚲', bike_eletrica: '⚡', moto: '🏍️', carro: '🚗' };

export const STATUS_PEDIDO = {
  aguardando_loja: 'Aguardando a loja', recusado: 'Recusado pela loja', em_preparo: 'Em preparo', pronto: 'Pronto para retirada',
  em_entrega: 'Saiu para entrega', entregue: 'Entregue', falha_entrega: 'Entrega não realizada', cancelado: 'Cancelado',
};
export const STATUS_ENTREGA = {
  propria: 'Entrega própria da loja', ofertando: 'Procurando entregador', intervencao: 'Sem entregador: aguardando operador',
  atribuida: 'Entregador a caminho da loja', coletada: 'Com o entregador', concluida: 'Concluída', falhou: 'Falhou', cancelada: 'Cancelada',
};
export const METODOS = {
  pix_loja: 'Pix direto para a loja', dinheiro_entrega: 'Dinheiro na entrega', cartao_entrega: 'Cartão na maquininha (na entrega)',
  online_teste: 'Pagar pelo app (Pix ou cartão)', online: 'Pagar pelo app (Pix ou cartão)',
};
export const RESTRICOES = {
  alcool: 'Bebida alcoólica (+18)', transporte_especial: 'Transporte especial (só entrega própria)', receita: 'Exige receita',
};
export const OCORRENCIAS = {
  cliente_ausente: 'Cliente ausente', endereco_nao_encontrado: 'Endereço não encontrado', recusa_cliente: 'Cliente recusou',
  produto_avariado: 'Produto avariado', produto_incorreto: 'Produto incorreto', atraso: 'Atraso', acidente: 'Acidente',
  pagamento: 'Problema no pagamento', outro: 'Outro',
};
export const FALHAS_ENTREGA = ['cliente_ausente', 'endereco_nao_encontrado', 'recusa_cliente', 'produto_avariado', 'acidente', 'outro'];

const r2 = (v) => Math.round(v * 100) / 100;
export const arredondarCima = (v, passo) => Math.ceil(Math.round((v / passo) * 1e6) / 1e6) * passo;

export function distanciaKm(a, b) {
  const R = 6371.0088, rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const kmRota = (a, b, r = REGRAS_PADRAO) => r2(distanciaKm(a, b) * r.taxa_entrega.fator_rota);

// ponto dentro de polígono [[lat,lng],...] (ray casting)
export function dentroDaArea(p, area) {
  let dentro = false;
  for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
    const [yi, xi] = area[i], [yj, xj] = area[j];
    if ((yi > p.lat) !== (yj > p.lat) && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) dentro = !dentro;
  }
  return dentro;
}

export function modalidadesPermitidas(km, pesoKg, restricoes, r = REGRAS_PADRAO) {
  if (restricoes.includes('transporte_especial')) return [];
  return r.modalidades_ativas.filter((m) => km <= r.limite_km[m] && pesoKg <= r.carga_max_kg[m]);
}

export function taxaEntrega(km, r = REGRAS_PADRAO) {
  const t = r.taxa_entrega;
  return r2(Math.min(t.maximo, Math.max(t.minimo, arredondarCima(t.base + t.por_km * km, t.arredondar))));
}

export const valorEntregador = (taxa, r = REGRAS_PADRAO) => r2(Math.max(taxa * r.remuneracao.pct_taxa, r.remuneracao.minimo));

// horários: {"0": null, "1": ["08:00","20:00"], ...} (0 = domingo)
export function noHorario(horarios, agora = new Date()) {
  if (!horarios || !Object.keys(horarios).length) return true;
  const faixa = horarios[String(agora.getDay())];
  if (!faixa) return false;
  const m = agora.getHours() * 60 + agora.getMinutes();
  const min = (s) => { const [h, mm] = s.split(':').map(Number); return h * 60 + mm; };
  return m >= min(faixa[0]) && m <= min(faixa[1]);
}

// Monta os valores de um pedido (igual a criar_pedido / cotar no SQL)
// kmReal: distância por rota real (rotaReal), quando houver. cupom: objeto do cupom da loja (validado aqui).
// pagamentoOnline: o cliente vai pagar pelo app? (só prévia: "a pé" depende do pagamento APROVADO, conferido no aceite)
export function cotarPedido({ itens, loja, destino, comissaoPct = 0, r = REGRAS_PADRAO, kmReal = null, cupom = null, usosCliente = 0, pagamentoOnline = false }) {
  const subtotal = r2(itens.reduce((s, i) => s + i.preco_unit * i.quantidade, 0));
  const peso = r2(itens.reduce((s, i) => s + (i.peso_kg || 0) * i.quantidade, 0));
  const restricoes = [...new Set(itens.map((i) => i.restricao).filter(Boolean))];
  const km = kmReal ?? kmRota(loja.local, destino, r);
  const base = modalidadesPermitidas(km, peso, restricoes, r);
  const pagPrevisto = pagamentoOnline ? { origem: 'app', status: 'aprovado' } : null;
  const motivoAPe = motivoSemAPe({ km, pesoKg: peso, pagamento: pagPrevisto, loja, r });
  const modalidades = base.filter((m) => m !== 'a_pe' || !motivoAPe);
  const taxa = taxaEntrega(km, r);
  const taxaCliente = loja.quem_paga_entrega === 'loja' ? 0 : taxa;
  const cup = cupom ? aplicarCupom(cupom, { subtotal, taxaCliente, usosCliente }) : null;
  const desc = cup?.ok ? cup : { desconto_produtos: 0, desconto_entrega: 0, desconto_total: 0, custo_loja: 0, custo_plataforma: 0 };
  // comissão sobre o valor de produtos que a loja realmente recebe (desconto bancado pela loja não paga comissão; não há dupla cobrança)
  const baseComissao = r2(subtotal - Math.min(desc.custo_loja, desc.desconto_produtos));
  return {
    subtotal, peso_total_kg: peso, restricoes, km_rota: km, modalidades, modalidades_base: base, motivo_sem_a_pe: modalidades.includes('a_pe') ? null : (motivoAPe || 'Item que exige outro tipo de transporte'),
    taxa_entrega_calculada: taxa, taxa_entrega_cliente: taxaCliente, quem_paga_entrega: loja.quem_paga_entrega,
    cupom: cup, desconto_produtos: desc.desconto_produtos, desconto_entrega: desc.desconto_entrega, desconto_total: desc.desconto_total,
    desconto_custo_loja: desc.custo_loja, desconto_custo_plataforma: desc.custo_plataforma,
    total_cliente: r2(subtotal - desc.desconto_produtos + taxaCliente - desc.desconto_entrega), comissao_pct: comissaoPct, comissao_valor: r2(baseComissao * comissaoPct),
    valor_entregador: valorEntregador(taxa, r),
    fora_do_raio: distanciaKm(loja.local, destino) > loja.raio_atendimento_km,
    sem_entregador: loja.entrega_propria === 'nunca' && base.length === 0,
    vai_propria: loja.entrega_propria === 'sempre' || base.length === 0,
  };
}

// Entregador é elegível para esta entrega? Devolve { ok, motivo, distancia }
export function elegibilidade(ent, entrega, pedido, loja, r = REGRAS_PADRAO) {
  if (!ent || ent.status !== 'aprovado') return { ok: false, motivo: 'Cadastro não aprovado' };
  if (!ent.online || !ent.local) return { ok: false, motivo: 'Offline' };
  const distancia = r2(distanciaKm(ent.local, loja.local));
  const raio = r.raio_busca_km[ent.modalidade] * Math.pow(1 + r.oferta.expansao, entrega.rodada);
  if (!entrega.modalidades_permitidas.includes(ent.modalidade)) return { ok: false, distancia, motivo: 'Modalidade incompatível (distância/peso/pagamento)' };
  // a pé: confere de novo no despacho (pagamento pode ter mudado depois do aceite)
  if (ent.modalidade === 'a_pe') { const m = motivoSemAPe({ km: pedido.km_rota, pesoKg: pedido.peso_total_kg, pagamento: pedido._pagamento, loja, r }); if (m) return { ok: false, distancia, motivo: m }; }
  if (pedido.itens.some((i) => i.restricao === 'alcool') && !ent.idade_verificada) return { ok: false, distancia, motivo: 'Idade não verificada' };
  if (ent.entregas_concluidas < r.novato.entregas && pedido.total_cliente > r.novato.valor_maximo) return { ok: false, distancia, motivo: 'Limite de novato' };
  if (distancia > raio) return { ok: false, distancia, motivo: `Fora do raio (${r2(raio)} km)` };
  return { ok: true, distancia };
}

// Links de navegação externa
export const linkMaps = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const linkWaze = (p) => `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;

// ---------- pagamentos ----------------------------------------------------------------
// status financeiro do pagamento (espelho de pagamentos.status no SQL 006)
export const STATUS_PAGAMENTO = {
  aguardando: 'Aguardando pagamento', processando: 'Processando', aprovado: 'Aprovado', recusado: 'Recusado', cancelado: 'Cancelado', reembolsado: 'Reembolsado',
};
export const METODOS_ONLINE = ['online_teste'];   // PIX/cartão online reais entram aqui quando houver integração com um provedor
export const ehOnline = (metodo) => METODOS_ONLINE.includes(metodo) || metodo === 'online';
// rótulo do pagamento para loja, cliente e operador (diferencia app, Pix direto e confirmação manual)
export function rotuloPagamento(pg) {
  if (!pg) return 'Sem pagamento';
  if (pg.status === 'aprovado') {
    if (pg.origem === 'app') { const f = pg.forma === 'cartao_app' ? ' · cartão' : pg.forma === 'pix_app' ? ' · Pix' : ''; return (pg.teste ? 'Pago pelo aplicativo (TESTE)' : 'Pago pelo aplicativo') + f; }
    if (pg.forma === 'pix_loja') return 'PIX recebido pela loja';
    return 'Pagamento confirmado manualmente pela loja';
  }
  return STATUS_PAGAMENTO[pg.status] || pg.status;
}

// ---------- categorias por loja ---------------------------------------------------------
export const CATEGORIAS_SUGERIDAS = ['Bebidas', 'Energéticos', 'Chocolates', 'Doces e guloseimas', 'Vinhos', 'Cervejas', 'Bebidas sem álcool',
  'Bebidas alcoólicas', 'Produtos alimentícios', 'Mercearia', 'Salgadinhos', 'Lanches', 'Insumos', 'Produtos de conveniência', 'Higiene e limpeza', 'Outros'];
// "Energéticos", " energeticos " e "ENERGÉTICOS" são a mesma categoria
export const normalizarNome = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
export const limparNome = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// ---------- cupons ----------------------------------------------------------------------
export const TIPOS_CUPOM = { percentual: 'Percentual', fixo: 'Valor fixo', frete_gratis: 'Frete grátis' };
export const CUSTEIO_CUPOM = { loja: 'A loja', plataforma: 'O VIZIN', dividido: 'Dividido' };
export const normalizarCodigo = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
// valida e calcula o desconto. Mesma função roda na prévia e na criação do pedido (no SQL: fn_validar_cupom).
export function aplicarCupom(c, { subtotal, taxaCliente, usosCliente = 0, agora = new Date() }) {
  if (!c) return { ok: false, motivo: 'Cupom não encontrado nesta loja' };
  if (!c.ativo) return { ok: false, motivo: 'Cupom desativado' };
  const hoje = agora.toISOString().slice(0, 10);
  if (c.inicio && hoje < c.inicio) return { ok: false, motivo: 'Cupom ainda não está valendo' };
  if (c.fim && hoje > c.fim) return { ok: false, motivo: 'Cupom vencido' };
  if (c.limite_total != null && c.usos >= c.limite_total) return { ok: false, motivo: 'Cupom esgotado (limite de uso atingido)' };
  if (c.limite_por_cliente != null && usosCliente >= c.limite_por_cliente) return { ok: false, motivo: 'Você já usou este cupom o número máximo de vezes' };
  if (subtotal < (c.pedido_minimo || 0)) return { ok: false, motivo: `Pedido mínimo para este cupom: R$ ${Number(c.pedido_minimo).toFixed(2).replace('.', ',')}` };
  let produtos = 0, entrega = 0;
  if (c.tipo === 'percentual') produtos = subtotal * (c.valor / 100);
  else if (c.tipo === 'fixo') produtos = c.valor;
  else if (c.tipo === 'frete_gratis') { entrega = taxaCliente; if (!taxaCliente) return { ok: false, motivo: 'A entrega já é grátis neste pedido' }; }
  if (c.desconto_maximo) produtos = Math.min(produtos, c.desconto_maximo);
  produtos = r2(Math.min(produtos, subtotal)); entrega = r2(entrega);
  const total = r2(produtos + entrega);
  const pctLoja = c.custeio === 'loja' ? 1 : c.custeio === 'plataforma' ? 0 : (c.pct_loja ?? 50) / 100;
  return { ok: true, codigo: c.codigo, desconto_produtos: produtos, desconto_entrega: entrega, desconto_total: total,
    custo_loja: r2(total * pctLoja), custo_plataforma: r2(total - r2(total * pctLoja)) };
}

// ---------- entrega a pé ----------------------------------------------------------------
// motivo pelo qual "a pé" não pode levar (null = pode). Validado de novo no aceite da loja e no despacho.
export function motivoSemAPe({ km, pesoKg, pagamento, loja, r = REGRAS_PADRAO }) {
  if (!r.modalidades_ativas.includes('a_pe')) return 'Modalidade a pé desligada nesta zona';
  if (loja && loja.aceita_a_pe === false) return 'Loja não habilitada para entrega a pé';
  if (km > r.limite_km.a_pe) return `Distância acima do limite a pé (${r.limite_km.a_pe} km)`;
  if (pesoKg > r.carga_max_kg.a_pe) return `Peso acima do limite a pé (${r.carga_max_kg.a_pe} kg)`;
  if (r.a_pe?.exige_pagamento_app !== false && !(pagamento && pagamento.origem === 'app' && pagamento.status === 'aprovado')) return 'A pé só com pagamento pelo app aprovado';
  return null;
}
// modalidades finais do pedido: base (distância/peso) menos "a pé" quando o pagamento não permite
export function modalidadesDoPedido({ km, pesoKg, restricoes, pagamento, loja, r = REGRAS_PADRAO }) {
  return modalidadesPermitidas(km, pesoKg, restricoes, r).filter((m) => m !== 'a_pe' || !motivoSemAPe({ km, pesoKg, pagamento, loja, r }));
}

// ---------- rastreamento ---------------------------------------------------------------
export const VELOCIDADE_KMH = { a_pe: 4.5, bicicleta: 14, bike_eletrica: 18, moto: 24, carro: 22 };
export const GPS_ATUAL_SEG = 60;   // posição mais velha que isso não é "atual"

// ---------- distância por rota real (OSRM / OpenStreetMap) -------------------------------
// Usa o roteador público do OpenStreetMap (perfil bicicleta, parecido com a pé). Sem resposta em 4 s, cai na estimativa (linha reta × fator).
const cacheRota = new Map();
export async function rotaReal(a, b, r = REGRAS_PADRAO) {
  const chave = [a.lat, a.lng, b.lat, b.lng].map((v) => v.toFixed(5)).join(',');
  if (cacheRota.has(chave)) return cacheRota.get(chave);
  const estimada = { km: kmRota(a, b, r), fonte: 'estimada', pontos: [a, b] };
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 4000);
    const url = `https://routing.openstreetmap.de/routed-bike/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=simplified&geometries=geojson`;
    const j = await (await fetch(url, { signal: ctl.signal })).json(); clearTimeout(t);
    const rt = j.routes?.[0]; if (!rt) throw new Error('sem rota');
    const pontos = rt.geometry.coordinates.map(([lng, lat]) => ({ lat: +lat.toFixed(6), lng: +lng.toFixed(6) }));
    const res = { km: r2(rt.distance / 1000), fonte: 'rota', pontos: pontos.length > 160 ? pontos.filter((_, i) => i % Math.ceil(pontos.length / 160) === 0).concat(pontos.at(-1)) : pontos };
    cacheRota.set(chave, res); return res;
  } catch { return estimada; }
}
// distância ao longo de uma linha a partir do ponto mais próximo dela
export function kmRestante(pontos, p) {
  if (!pontos?.length) return null;
  let iMin = 0, dMin = Infinity;
  pontos.forEach((q, i) => { const d = distanciaKm(q, p); if (d < dMin) { dMin = d; iMin = i; } });
  let soma = dMin;
  for (let i = iMin; i < pontos.length - 1; i++) soma += distanciaKm(pontos[i], pontos[i + 1]);
  return r2(soma);
}

// ---------- pagamento pelo app: custo estimado do provedor (referência dez/2026, a confirmar na contratação) ----------
// Pix ~0,99% (Mercado Pago / Pagar.me); cartão de crédito à vista ~3,99% + R$ 0,39. Ver docs/04-PAGAMENTOS.md.
export const TAXAS_PROVEDOR = { pix_app: { pct: 0.0099, fixo: 0 }, cartao_app: { pct: 0.0399, fixo: 0.39 } };
export const custoProvedor = (forma, valor) => { const t = TAXAS_PROVEDOR[forma]; return t ? Math.round((valor * t.pct + t.fixo) * 100) / 100 : 0; };
export const NOME_FORMA_APP = { pix_app: 'Pix pelo app', cartao_app: 'Cartão pelo app' };

// ---------- Pix copia e cola (BR Code estático do Banco Central, sem custo e sem provedor) ----------
// Gera o texto que o banco do cliente lê no QR: chave da loja, valor e identificador do pedido. Confirmação continua manual ("JÁ PAGO").
const campo = (id, v) => id + String(v.length).padStart(2, '0') + v;
function crc16(s) {
  let c = 0xffff;
  for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
const semAcento = (t, max) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 ]/g, '').toUpperCase().slice(0, max) || 'VIZIN';
export function pixCopiaECola({ chave, nome, cidade, valor, txid }) {
  const conta = campo('00', 'br.gov.bcb.pix') + campo('01', chave);
  const corpo = campo('00', '01') + campo('26', conta) + campo('52', '0000') + campo('53', '986') + campo('54', valor.toFixed(2)) + campo('58', 'BR')
    + campo('59', semAcento(nome, 25)) + campo('60', semAcento(cidade, 15)) + campo('62', campo('05', (txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***')) + '6304';
  return corpo + crc16(corpo);
}
