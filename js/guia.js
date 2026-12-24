// VIZIN · Passo a passo de cada perfil (cliente, loja, entregador, operação).
// Aparece sozinho na PRIMEIRA vez que a pessoa entra na aba dela; depois fica no botão "Como funciona".
// Os números vêm das regras da zona (regras.js), então o guia nunca contradiz o app.
import { html, useState, useEffect } from './ui.js?v=202612232130';
import { REGRAS_PADRAO as R } from './regras.js?v=202612232130';

const brl = (v) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const n = (v) => v.toLocaleString('pt-BR');
const VERSAO = 'v1';   // trocar quando o conteúdo mudar muito: todo mundo vê de novo

const FUNCAO = {
  cliente: { titulo: 'Como comprar na VIZIN', subtitulo: 'Do pedido até a entrega na sua porta, em 9 passos.' },
  parceiro: { titulo: 'Como vender na VIZIN', subtitulo: 'Do cadastro da loja até o repasse ao entregador, em 11 passos.' },
  entregador: { titulo: 'Como entregar na VIZIN', subtitulo: 'Do cadastro até receber pela corrida, em 10 passos.' },
  operador: { titulo: 'Como operar a VIZIN', subtitulo: 'O que a equipe VIZIN acompanha e quando age, em 6 passos.' },
};

export const PASSOS = {
  // ======================================================= CLIENTE
  cliente: [
    { icone: '📍', titulo: 'Confirme o seu endereço',
      texto: 'Tudo na VIZIN depende de onde você está: quais lojas aparecem, quanto custa a entrega e quem pode levar.',
      itens: ['O endereço aparece no topo da tela. Toque em "alterar" para trocar.', 'Só aparecem lojas que entregam no seu bairro.', 'Mudou de lugar (trabalho, casa de alguém)? Troque o endereço antes de pedir.'],
      dica: 'Capriche no complemento (bloco, casa, apartamento, ponto de referência). É o que o entregador lê ao chegar.' },
    { icone: '🏪', titulo: 'Escolha a loja e os produtos',
      texto: 'Na aba "Lojas" estão os comércios do bairro. Cada loja tem as categorias dela (por exemplo: Água, Gás, Chocolates).',
      itens: ['Toque na loja para ver o catálogo. Use a busca para achar rápido.', 'Toque em "Adicionar". Alguns produtos pedem para escolher uma opção (sabor, tamanho): aí o botão vira "Escolher".', 'Aviso "Pesado: vai de moto ou carro" ou "Transporte especial": o produto não pode ir a pé ou de bicicleta.', 'Bebida alcoólica (+18): o entregador confere a maioridade na entrega.'],
      atencao: 'A loja pode ter pedido mínimo e horário de funcionamento. Fora do horário ela aparece como fechada.' },
    { icone: '🛍️', titulo: 'Revise a sacola',
      texto: 'A sacola fica ao lado (no celular, embaixo) e mostra o subtotal. Ajuste as quantidades com − e +.',
      itens: ['Cada pedido é de uma loja só. Para comprar em outra, faça outro pedido.', 'Toque em "Continuar" para fechar o pedido em 4 etapas: Sacola → Entrega → Cupom e resumo → Pagamento.', 'Em "Observação para a loja" escreva pedidos especiais ("pão bem assado", "troco para R$ 50").'] },
    { icone: '🚶', titulo: 'Veja quem pode levar',
      texto: 'Na etapa "Entrega" o app calcula a distância pela rua de verdade (não em linha reta) e o peso do pedido, e mostra quais tipos de entregador podem levar.',
      itens: [`A taxa de entrega é ${brl(R.taxa_entrega.base)} + ${brl(R.taxa_entrega.por_km)} por km de rota, no mínimo ${brl(R.taxa_entrega.minimo)} e no máximo ${brl(R.taxa_entrega.maximo)}. A taxa vai inteira para o entregador.`, `Entrega a pé (o diferencial da VIZIN): um vizinho leva andando. Vale para pedidos de até ${n(R.carga_max_kg.a_pe)} kg, a até ${n(R.limite_km.a_pe)} km de rota, e só quando você paga pelo app.`, 'Se aparecer "A pé indisponível", o motivo vem escrito logo abaixo (distância, peso ou forma de pagamento).'],
      dica: 'Quem está perto leva: quanto mais perto a loja, mais rápido e mais barato.' },
    { icone: '🎟️', titulo: 'Cupom e resumo',
      texto: 'Tem um cupom? Digite na etapa 3 e toque em "Aplicar". O resumo mostra subtotal, desconto, taxa de entrega e total.',
      itens: ['O cupom pode ter validade, valor mínimo de pedido e limite de usos.', 'Se você cancelar antes de pagar, o uso do cupom volta para você.'] },
    { icone: '💳', titulo: 'Escolha como pagar',
      texto: 'As formas que a loja aceita aparecem na etapa 4. Escolha a que for melhor para você.',
      itens: ['Pagar pelo app (Pix ou cartão): o mais rápido. O Pix é aprovado em segundos e o pedido já vai para a loja. É o que libera a entrega a pé.', 'Pix direto para a loja: depois de pedir, toque em "Mostrar QR code do Pix". O código já vem com o valor certo. A loja confirma quando o dinheiro cair.', 'Dinheiro na entrega: avise o troco na observação.', 'Cartão na entrega: na maquininha da loja, na hora de receber.'],
      atencao: 'Pagando pelo app, o pedido só vai para a loja depois que o pagamento é aprovado. Se o pagamento for recusado, aparece "Tentar de novo".' },
    { icone: '📦', titulo: 'Acompanhe o pedido',
      texto: 'Em "Meus pedidos" você vê cada etapa: Enviado → Em preparo → Pronto → A caminho → Entregue.',
      itens: [`A loja tem até ${R.loja.prazo_aceite_min} minutos para aceitar e informa a previsão de preparo.`, 'Quando o pedido fica pronto, a VIZIN oferece a entrega aos entregadores mais próximos da loja.', 'Quando alguém aceita, aparecem o nome, o tipo (a pé, bicicleta, moto…) e um mapa com o caminho até você.', 'Use "Conversa" para falar com o entregador durante a entrega. O seu telefone não é mostrado para ele.'] },
    { icone: '🔐', titulo: 'Receba com o código de entrega',
      texto: 'Cada pedido tem um código de 4 dígitos que aparece no seu card do pedido.',
      itens: ['Diga o código ao entregador SÓ quando estiver com o pedido na mão.', 'Sem o código a entrega não fecha. Isso protege você e o entregador.', 'Pode pedir para outra pessoa receber: passe o código para ela.'],
      atencao: 'Ninguém da VIZIN pede o seu código por telefone ou mensagem.' },
    { icone: '🆘', titulo: 'Se algo der errado',
      texto: 'Problema com o pedido tem solução pelo próprio app.',
      itens: ['Cancelar: dá para cancelar enquanto a loja ainda não aceitou.', 'Depois disso, use "Relatar problema" (produto errado, avariado, atraso…). A loja e a equipe VIZIN recebem e respondem.', 'Pagou pelo app e o pedido foi cancelado ou recusado pela loja? O valor é devolvido pelo mesmo meio.'] },
  ],

  // ======================================================= LOJA / PARCEIRO
  parceiro: [
    { icone: '🏢', titulo: 'Cadastre a empresa e a loja',
      texto: 'Na VIZIN você cadastra a EMPRESA (o CNPJ ou CPF) e, dentro dela, uma ou mais LOJAS. Uma empresa pode ter várias operações (por exemplo, distribuidora e ótica).',
      itens: ['Toque em "+ Nova loja" para abrir outra operação da mesma empresa.', 'Cada loja nova passa por análise da equipe VIZIN antes de aparecer para os clientes ("em implantação / análise").', 'As condições comerciais (mensalidade e comissão) estão em "Empresa e equipe" e seguem o contrato.'] },
    { icone: '⚙️', titulo: 'Preencha os dados da loja',
      texto: 'Em "Dados da loja" ficam as regras do seu atendimento. Vale a pena caprichar: é o que evita pedido errado.',
      itens: ['Horários de funcionamento: fora deles a loja aparece fechada.', 'Raio de atendimento, pedido mínimo e tempo de preparo padrão.', 'Formas de pagamento aceitas e chave Pix da loja.', 'Quem paga a entrega: o cliente ou a loja ("entrega grátis" vira um atrativo).', 'Entregador próprio: use quando nenhum entregador VIZIN pode levar (gás, carga pesada).', 'Aceita entrega a pé: deixe ligado para aproveitar os vizinhos que entregam andando.'] },
    { icone: '🤝', titulo: 'Conecte o Mercado Pago',
      texto: 'Em "Empresa e equipe", o dono ou gerente toca em "Conectar Mercado Pago" e autoriza com o login da conta da empresa.',
      itens: ['Pix e cartão pagos no app caem direto na SUA conta Mercado Pago. A VIZIN não segura o seu dinheiro.', 'A parte da VIZIN (comissão do contrato) sai sozinha na hora do pagamento.', 'Sem o Mercado Pago conectado, o cliente não consegue pagar pelo app e a entrega a pé não fica disponível para a sua loja.'],
      dica: 'O Pix pelo Mercado Pago custa cerca de 0,99% e é aprovado sozinho: você não precisa conferir extrato.' },
    { icone: '🗂️', titulo: 'Monte o catálogo',
      texto: 'Em "Produtos e categorias" você cria as categorias da SUA loja (elas são só suas) e cadastra os produtos.',
      itens: ['Foto, nome, preço e, se quiser, preço promocional.', 'Opções (sabor, tamanho, volume): o cliente escolhe uma e o preço muda conforme a opção.', 'Peso aproximado: é o que define se pode ir a pé ou de bicicleta.', 'Restrições: bebida alcoólica (+18), "pesado" ou "transporte especial" (só entrega própria).', 'Acabou o estoque? Desligue o interruptor do produto: ele some para os clientes sem ser apagado.'],
      atencao: 'Peso e restrições errados geram entrega impossível (galão de 20 L oferecido a quem está a pé). Confira.' },
    { icone: '🔔', titulo: 'Receba o pedido',
      texto: 'Pedidos novos chegam na coluna "Novos" da aba Pedidos. Deixe o interruptor "Recebendo pedidos" ligado.',
      itens: [`Você tem ${R.loja.prazo_aceite_min} minutos para responder.`, 'Aceitar: informe a previsão de preparo em minutos. O cliente vê essa previsão.', 'Recusar: escolha o motivo (falta de produto, fechando…). Se o cliente pagou pelo app, o valor volta para ele.', '"Pago pelo aplicativo" no card do pedido: o dinheiro já está garantido, pode preparar.'] },
    { icone: '👨‍🍳', titulo: 'Prepare e marque "Pronto"',
      texto: 'Ao aceitar, o pedido vai para "Em preparo". Quando estiver embalado, toque em "Pronto".',
      itens: [`A VIZIN oferece a entrega aos ${R.oferta.grupo} entregadores aprovados mais próximos da loja, que podem levar aquele pedido (pela distância e pelo peso).`, `Cada oferta vale ${R.oferta.segundos} segundos. Se ninguém aceitar, o raio aumenta e uma nova rodada começa (até ${R.oferta.rodadas} rodadas).`, 'Se ainda assim ninguém aceitar, a equipe VIZIN entra em ação e atribui um entregador.', 'O card mostra "Procurando entregador" e depois o nome de quem vai levar.'],
      dica: 'Embale bem e identifique o pedido com o número (#1001). Isso agiliza a retirada.' },
    { icone: '🛵', titulo: 'Entregue o pedido ao entregador',
      texto: 'O entregador chega, confere o número do pedido e toca em "Retirei o pedido". Ele NÃO vê o endereço do cliente antes de aceitar.',
      itens: ['Confira o nome do entregador no card antes de entregar a sacola.', 'Bebida alcoólica: lembre que ele vai conferir a maioridade de quem recebe.', 'Entrega própria: use "Saiu para entrega" e conclua com o código do cliente.'] },
    { icone: '✅', titulo: 'Confirme o pagamento ("JÁ PAGO")',
      texto: 'Pagamento pelo app é confirmado sozinho. Nas outras formas, quem confirma é você.',
      itens: ['Pix direto para a loja: quando o Pix cair, toque em "JÁ PAGO".', 'Dinheiro ou maquininha na entrega: confirme quando receber.', 'O pedido mostra sempre como foi pago: "Pago pelo aplicativo", "PIX recebido pela loja" etc.'],
      atencao: 'Nunca marque "JÁ PAGO" sem conferir o dinheiro na conta.' },
    { icone: '💸', titulo: 'Pague o entregador',
      texto: `A taxa de entrega é 100% do entregador (no mínimo ${brl(R.remuneracao.minimo)} por corrida). Quem paga é a loja, logo depois da entrega.`,
      itens: ['Em "Repasses a entregadores" aparece cada corrida com o valor e a chave Pix do entregador.', 'Pague por Pix e toque em "Marcar como pago". O entregador confirma o recebimento no app dele.', `Cliente ausente ou entrega que não deu certo sem culpa do entregador: ele recebe ${R.remuneracao.falha_pct * 100}% da corrida.`],
      dica: 'Pagar rápido faz os entregadores preferirem a sua loja.' },
    { icone: '🏷️', titulo: 'Cupons e maquininhas',
      texto: 'Ferramentas para vender mais e controlar o caixa.',
      itens: ['Cupons: desconto em porcentagem, valor fixo ou entrega grátis, com validade, pedido mínimo e limite de usos. Você define quem banca o desconto.', 'Maquininhas: cadastre as maquininhas e registre quem está com cada uma (útil quando o seu entregador leva).'] },
    { icone: '👥', titulo: 'Equipe e permissões',
      texto: 'Em "Empresa e equipe" você adiciona pessoas e escolhe o que cada uma pode fazer.',
      itens: ['Dono: tudo, inclusive dados da empresa e Mercado Pago.', 'Gerente: tudo da loja, catálogo, cupons e Mercado Pago.', 'Atendente: só os pedidos (aceitar, preparar, pronto).'] },
  ],

  // ======================================================= ENTREGADOR
  entregador: [
    { icone: '📝', titulo: 'Faça o seu cadastro',
      texto: 'Em "Meu cadastro" você preenche os dados, escolhe COMO vai entregar e envia os documentos.',
      itens: ['Modalidades: a pé, bicicleta, bicicleta elétrica, moto ou carro.', 'Documentos: documento com foto, selfie e comprovante de residência. Moto e carro também pedem a CNH.', 'Chave Pix: é por ela que as lojas pagam você.', 'Precisa ter 18 anos ou mais.'],
      dica: 'Não tem veículo? Entregue a pé. É o diferencial da VIZIN: pedidos leves, a poucas quadras de casa.' },
    { icone: '🔎', titulo: 'Aguarde a aprovação',
      texto: 'A equipe VIZIN confere os documentos. O status aparece no seu cadastro.',
      itens: ['Incompleto → Aguardando verificação → Em análise → Aprovado.', 'Se faltar algo, o motivo aparece escrito: é só corrigir e reenviar.', `Nas suas primeiras ${R.novato.entregas} entregas você recebe pedidos de até ${brl(R.novato.valor_maximo)}. Depois o limite sai.`] },
    { icone: '🟢', titulo: 'Fique online',
      texto: 'Na aba "Entregas", ligue "Online" quando quiser receber ofertas. Desligue quando quiser parar. Sem horário, sem meta.',
      itens: ['Enquanto está online, o app usa a sua localização para saber quem está mais perto das lojas.', 'Fora do online a sua localização não é usada.', 'Bateria e internet ligadas: oferta perdida vai para o próximo.'] },
    { icone: '📲', titulo: 'Receba e avalie a oferta',
      texto: `Quando uma loja perto marca um pedido como pronto, a oferta chega para os ${R.oferta.grupo} entregadores mais próximos que podem levar.`,
      itens: ['Antes de aceitar você vê: a loja, o valor que vai receber, a distância até a loja, a distância até o cliente e o peso.', `Você tem ${R.oferta.segundos} segundos para responder. A barra mostra o tempo.`, 'O endereço exato do cliente só aparece depois que você aceita (proteção do cliente).', 'Recusar não tem punição. Aceite só o que compensa.'] },
    { icone: '🚶', titulo: 'Entrega a pé: como funciona',
      texto: 'Quem entrega a pé recebe só pedidos que cabem numa caminhada.',
      itens: [`Até ${n(R.carga_max_kg.a_pe)} kg e até ${n(R.limite_km.a_pe)} km de rota entre a loja e o cliente.`, `As ofertas chegam de lojas a até ${n(R.raio_busca_km.a_pe)} km de você.`, 'Só pedidos já pagos pelo app: você não carrega dinheiro nem maquininha.', 'Nada de produto pesado ou de transporte especial (gás, galão de 20 L).'] },
    { icone: '🏪', titulo: 'Vá até a loja e retire',
      texto: 'Aceitou? O app mostra a loja, o pedido e os botões para navegar.',
      itens: ['Toque em Google Maps ou Waze para ir até a loja.', '"Compartilhar GPS": o cliente vê você chegando. O compartilhamento é só durante esta entrega e para sozinho no fim.', 'Na loja, confira o número do pedido e os itens e toque em "Retirei o pedido".', 'Imprevisto antes de retirar? "Desistir" devolve a entrega para outro entregador. Evite: atrapalha a loja e o cliente.'] },
    { icone: '🏠', titulo: 'Leve até o cliente',
      texto: 'Depois de retirar, aparecem o endereço do cliente e a navegação até ele.',
      itens: ['"Falar com o cliente": chat dentro do app. Nem você nem o cliente veem o telefone do outro.', 'Bebida alcoólica (🔞): confira um documento de quem recebe. Menor de idade não recebe.', 'Cliente vai pagar em dinheiro? Isso aparece na oferta e no pedido.'] },
    { icone: '🔐', titulo: 'Conclua com o código',
      texto: 'Na entrega, peça o código de 4 dígitos ao cliente.',
      itens: ['Digite o código e o nome de quem recebeu e toque em "Concluir entrega".', 'Sem o código a entrega não fecha. Isso protege você: prova que entregou.', `Não deu (cliente ausente, endereço não encontrado, recusa)? Toque em "Não consegui entregar" e escolha o motivo. Você recebe ${R.remuneracao.falha_pct * 100}% da corrida quando a falha não é sua.`],
      atencao: 'Nunca deixe o pedido sem o código, nem com vizinho ou portaria, sem o cliente autorizar pelo chat.' },
    { icone: '💰', titulo: 'Receba pela corrida',
      texto: `A taxa de entrega é 100% sua, no mínimo ${brl(R.remuneracao.minimo)} por corrida. A VIZIN não fica com nada da sua corrida.`,
      itens: ['Quem paga é a loja, por Pix na sua chave, logo depois da entrega.', 'Na aba "Carteira" aparece cada corrida: a receber, a loja marcou como pago, recebido.', 'Quando o Pix cair, confirme que recebeu. Fica tudo no histórico.', 'Não recebeu? Fale com a loja pelo telefone dela e, se não resolver, com a equipe VIZIN, que cobra a loja.'] },
    { icone: '🛡️', titulo: 'Segurança e boas práticas',
      texto: 'Algumas regras simples deixam todo mundo tranquilo.',
      itens: ['Respeite as leis de trânsito. Nenhuma entrega vale um acidente.', 'Acidente ou problema na rua: registre a ocorrência no pedido. A equipe VIZIN acompanha.', 'Seja educado com loja e cliente: o bairro é pequeno e a sua reputação vai junto em cada entrega.', 'Os seus documentos ficam guardados com segurança e não são mostrados para lojas nem clientes.'] },
  ],

  // ======================================================= OPERAÇÃO VIZIN
  operador: [
    { icone: '🧭', titulo: 'Operação ao vivo',
      texto: 'O painel mostra todos os pedidos da zona em andamento, com o tempo em cada etapa.',
      itens: ['Abra o pedido para ver a linha do tempo completa (quem fez o quê e quando).'] },
    { icone: '🚨', titulo: 'Intervenção: ninguém aceitou',
      texto: `Depois de ${R.oferta.rodadas} rodadas sem aceite, o pedido entra em intervenção e é com você.`,
      itens: ['Reofertar: começa as rodadas de novo, com raio maior.', 'Atribuir: escolha um entregador da lista e designe a entrega diretamente.', 'Sem saída: combine com a loja a entrega própria ou o cancelamento (com reembolso, se foi pago pelo app).'] },
    { icone: '🗃️', titulo: 'Aprovar cadastros',
      texto: 'Em "Cadastros" ficam lojas e entregadores esperando análise.',
      itens: ['Confira documentos, selfie e dados antes de aprovar.', 'Recusar ou pedir correção: escreva o motivo, porque a pessoa vê.', 'Bloquear: para casos de fraude ou de má conduta, com motivo registrado.'] },
    { icone: '⚠️', titulo: 'Ocorrências',
      texto: 'Problemas relatados por clientes, lojas e entregadores chegam aqui.',
      itens: ['Responda e mude o status (aberta → em andamento → resolvida).', 'Repasse não pago: cobre a loja.', 'Acidente: priorize o contato com o entregador.'] },
    { icone: '📐', titulo: 'Zonas e regras',
      texto: 'Cada bairro (zona) tem as próprias regras.',
      itens: ['Taxa de entrega (base, por km, mínimo e máximo) e remuneração mínima.', 'Limites de distância, de peso e de raio por modalidade (inclusive a pé).', 'Tempo das ofertas, tamanho do grupo e número de rodadas.', 'Mudanças valem para os próximos pedidos, não para os que estão andando.'] },
    { icone: '📒', titulo: 'Indicadores e livro financeiro',
      texto: 'Os números do negócio e o registro de cada valor.',
      itens: ['Indicadores: pedidos, ticket médio, tempo de entrega, taxa de aceite.', 'Livro financeiro: cada lançamento fica registrado e nunca é apagado. Um erro se corrige com um lançamento ao contrário.'] },
  ],
};

export const DUVIDAS = {
  cliente: [
    ['Por que a entrega a pé não aparece para mim?', `Ela só vale para pedidos de até ${n(R.carga_max_kg.a_pe)} kg, a até ${n(R.limite_km.a_pe)} km de rota da loja e pagos pelo app. O motivo aparece escrito na etapa "Entrega".`],
    ['A VIZIN cobra alguma taxa de mim?', 'Você paga os produtos e a taxa de entrega, que vai inteira para o entregador. Não há mensalidade para o cliente.'],
    ['Paguei e a loja recusou. E agora?', 'Pagamento pelo app volta automaticamente pelo mesmo meio. Pix direto para a loja é devolvido pela própria loja.'],
    ['Posso pedir de duas lojas ao mesmo tempo?', 'Sim, mas são dois pedidos separados, cada um com a sua entrega.'],
  ],
  parceiro: [
    ['Quanto custa vender na VIZIN?', 'A mensalidade e a comissão estão em "Empresa e equipe" e seguem o seu contrato. Parceiro fundador tem condições especiais por tempo limitado.'],
    ['O dinheiro passa pela VIZIN?', 'Não. Pelo app, o pagamento cai na sua conta Mercado Pago e a comissão da VIZIN sai sozinha. Nas outras formas, o cliente paga você diretamente.'],
    ['E se nenhum entregador aceitar?', 'O raio aumenta a cada rodada. Depois da última, a equipe VIZIN atribui alguém ou combina com você a entrega própria.'],
    ['Posso usar o meu próprio entregador?', 'Pode. Em "Dados da loja" escolha quando usar a entrega própria (sempre, nunca ou só quando necessário).'],
  ],
  entregador: [
    ['Preciso pagar alguma coisa para entregar?', 'Não. Não há mensalidade nem taxa sobre a sua corrida.'],
    ['Quanto tempo demora para eu receber?', 'A loja paga por Pix logo depois da entrega. Se demorar, avise a equipe VIZIN, que cobra a loja.'],
    ['Posso trocar de modalidade?', 'Sim, em "Meu cadastro". Moto e carro precisam da CNH aprovada.'],
    ['Recusar ofertas me prejudica?', 'Não. Aceite só o que compensa. Desistir DEPOIS de aceitar é que atrapalha. Evite.'],
  ],
  operador: [
    ['Posso mudar uma regra no meio do dia?', 'Pode. Ela vale para os próximos pedidos; os que estão andando seguem a regra antiga.'],
  ],
};

const chave = (u, p) => `vizin-guia:${VERSAO}:${u}:${p}`;

export function Guia({ papel, usuario }) {
  const passos = PASSOS[papel];
  const [aberto, setAberto] = useState(false);
  const [i, setI] = useState(0);
  const [tudo, setTudo] = useState(false);
  // primeira vez nesta aba: abre sozinho (um instante depois, para a tela montar antes)
  useEffect(() => {
    if (!passos) return;
    let visto = true; try { visto = !!localStorage.getItem(chave(usuario.id, papel)); } catch {}
    if (!visto) { const t = setTimeout(() => { setI(0); setTudo(false); setAberto(true); }, 450); return () => clearTimeout(t); }
  }, [usuario.id, papel]);
  useEffect(() => {
    if (!aberto) return;
    const tecla = (e) => { if (e.key === 'Escape') fechar(); else if (!tudo && e.key === 'ArrowRight') setI((x) => Math.min(x + 1, total - 1)); else if (!tudo && e.key === 'ArrowLeft') setI((x) => Math.max(x - 1, 0)); };
    addEventListener('keydown', tecla); return () => removeEventListener('keydown', tecla);
  }, [aberto, tudo]);
  if (!passos) return null;
  const duvidas = DUVIDAS[papel] || [];
  const total = passos.length + (duvidas.length ? 1 : 0);   // último passo: dúvidas comuns
  const fechar = () => { try { localStorage.setItem(chave(usuario.id, papel), new Date().toISOString()); } catch {} setAberto(false); };
  const f = FUNCAO[papel];
  const ultimo = i === total - 1;

  const Passo = ({ p, n }) => html`<section class="guia-passo">
    <div class="guia-passo-topo"><span class="guia-icone" aria-hidden="true">${p.icone}</span><div><small>Passo ${n} de ${passos.length}</small><h4>${p.titulo}</h4></div></div>
    <p class="guia-texto">${p.texto}</p>
    ${p.itens?.length > 0 && html`<ul class="guia-itens">${p.itens.map((t) => html`<li>${t}</li>`)}</ul>`}
    ${p.dica && html`<p class="guia-dica"><b>Dica:</b> ${p.dica}</p>`}
    ${p.atencao && html`<p class="guia-atencao"><b>Atenção:</b> ${p.atencao}</p>`}
  </section>`;
  const Duvidas = () => html`<section class="guia-passo">
    <div class="guia-passo-topo"><span class="guia-icone" aria-hidden="true">💬</span><div><small>Para terminar</small><h4>Dúvidas comuns</h4></div></div>
    <div class="guia-duvidas">${duvidas.map(([q, r]) => html`<details><summary>${q}</summary><p>${r}</p></details>`)}</div>
    <p class="guia-dica">Este passo a passo fica sempre no botão <b>“Como funciona”</b>, no canto da tela.</p>
  </section>`;

  return html`
    <button class="guia-botao" onClick=${() => { setI(0); setTudo(false); setAberto(true); }} aria-label="Como funciona: passo a passo"><span aria-hidden="true">📖</span> Como funciona</button>
    ${aberto && html`<div class="modal-fundo guia-fundo" onClick=${(e) => e.target === e.currentTarget && fechar()}>
      <div class="modal largo guia" role="dialog" aria-modal="true" aria-label=${f.titulo}>
        <header class="guia-cab">
          <div><span class="guia-rotulo">Passo a passo</span><h3>${f.titulo}</h3><p>${f.subtitulo}</p></div>
          <button class="icone" onClick=${fechar} aria-label="Fechar">✕</button>
        </header>
        <div class="guia-barra" aria-hidden="true"><i style=${`width:${tudo ? 100 : ((i + 1) / total) * 100}%`} /></div>
        <div class="guia-corpo">
          ${!tudo && html`<nav class="guia-indice" aria-label="Passos">${passos.map((p, k) => html`<button class=${k === i ? 'on' : k < i ? 'feito' : ''} onClick=${() => setI(k)}><span>${k < i ? '✓' : k + 1}</span>${p.titulo}</button>`)}
            ${duvidas.length > 0 && html`<button class=${i === total - 1 ? 'on' : ''} onClick=${() => setI(total - 1)}><span>?</span>Dúvidas comuns</button>`}</nav>`}
          <div class="guia-conteudo" key=${tudo ? 'tudo' : i}>
            ${tudo ? html`${passos.map((p, k) => html`<${Passo} p=${p} n=${k + 1} />`)}${duvidas.length > 0 && html`<${Duvidas} />`}`
              : i < passos.length ? html`<${Passo} p=${passos[i]} n=${i + 1} />` : html`<${Duvidas} />`}
          </div>
        </div>
        <footer class="guia-rodape">
          <button class="link" onClick=${() => setTudo(!tudo)}>${tudo ? 'Ver um passo por vez' : 'Ver tudo numa página'}</button>
          <div class="acoes">
            ${tudo ? html`<button class="pri" onClick=${fechar}>Entendi, começar</button>`
              : html`${i > 0 ? html`<button class="sec" onClick=${() => setI(i - 1)}>Voltar</button>` : html`<button class="sec" onClick=${fechar}>Pular</button>`}
                <button class="pri" onClick=${() => (ultimo ? fechar() : setI(i + 1))}>${ultimo ? 'Entendi, começar' : 'Próximo'}</button>`}
          </div>
        </footer>
      </div></div>`}`;
}
