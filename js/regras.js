// VIZIN · regras de negócio em JavaScript.
// Espelho de supabase/migrations/002_regras.sql. No modo demonstração valem de verdade;
// com Supabase servem só de prévia na tela (o banco recalcula tudo).

export const REGRAS_PADRAO = {
  taxa_entrega: { base: 5, por_km: 1.5, minimo: 6, maximo: 18, arredondar: 0.5, fator_rota: 1.3 },
  remuneracao: { pct_taxa: 1, minimo: 6, falha_pct: 0.5 },
  modalidades_ativas: ['bicicleta', 'bike_eletrica', 'moto', 'carro'],
  limite_km: { a_pe: 1.2, bicicleta: 4, bike_eletrica: 6, moto: 10, carro: 10 },
  carga_max_kg: { a_pe: 3, bicicleta: 8, bike_eletrica: 12, moto: 25, carro: 120 },
  raio_busca_km: { a_pe: 0.8, bicicleta: 2, bike_eletrica: 3, moto: 5, carro: 5 },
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
  pix_loja: 'Pix direto para a loja', dinheiro_entrega: 'Dinheiro na entrega', cartao_entrega: 'Cartão na entrega', online: 'Pagamento online',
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
export function cotarPedido({ itens, loja, destino, comissaoPct = 0, r = REGRAS_PADRAO }) {
  const subtotal = r2(itens.reduce((s, i) => s + i.preco_unit * i.quantidade, 0));
  const peso = r2(itens.reduce((s, i) => s + (i.peso_kg || 0) * i.quantidade, 0));
  const restricoes = [...new Set(itens.map((i) => i.restricao).filter(Boolean))];
  const km = kmRota(loja.local, destino, r);
  const modalidades = modalidadesPermitidas(km, peso, restricoes, r);
  const taxa = taxaEntrega(km, r);
  const taxaCliente = loja.quem_paga_entrega === 'loja' ? 0 : taxa;
  return {
    subtotal, peso_total_kg: peso, restricoes, km_rota: km, modalidades,
    taxa_entrega_calculada: taxa, taxa_entrega_cliente: taxaCliente, quem_paga_entrega: loja.quem_paga_entrega,
    total_cliente: r2(subtotal + taxaCliente), comissao_pct: comissaoPct, comissao_valor: r2(subtotal * comissaoPct),
    valor_entregador: valorEntregador(taxa, r),
    fora_do_raio: distanciaKm(loja.local, destino) > loja.raio_atendimento_km,
    sem_entregador: loja.entrega_propria === 'nunca' && modalidades.length === 0,
    vai_propria: loja.entrega_propria === 'sempre' || modalidades.length === 0,
  };
}

// Entregador é elegível para esta entrega? Devolve { ok, motivo, distancia }
export function elegibilidade(ent, entrega, pedido, loja, r = REGRAS_PADRAO) {
  if (!ent || ent.status !== 'aprovado') return { ok: false, motivo: 'Cadastro não aprovado' };
  if (!ent.online || !ent.local) return { ok: false, motivo: 'Offline' };
  const distancia = r2(distanciaKm(ent.local, loja.local));
  const raio = r.raio_busca_km[ent.modalidade] * Math.pow(1 + r.oferta.expansao, entrega.rodada);
  if (!entrega.modalidades_permitidas.includes(ent.modalidade)) return { ok: false, distancia, motivo: 'Modalidade incompatível (distância/peso)' };
  if (pedido.itens.some((i) => i.restricao === 'alcool') && !ent.idade_verificada) return { ok: false, distancia, motivo: 'Idade não verificada' };
  if (ent.entregas_concluidas < r.novato.entregas && pedido.total_cliente > r.novato.valor_maximo) return { ok: false, distancia, motivo: 'Limite de novato' };
  if (distancia > raio) return { ok: false, distancia, motivo: `Fora do raio (${r2(raio)} km)` };
  return { ok: true, distancia };
}

// Links de navegação externa
export const linkMaps = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`;
export const linkWaze = (p) => `https://waze.com/ul?ll=${p.lat},${p.lng}&navigate=yes`;
