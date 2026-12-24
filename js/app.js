import { html, render, useState, useEffect, useRef, tentar, aviso, Avisos } from './ui.js?v=202612232152';
import { api } from './api/index.js?v=202612232152';
import { Logo } from './logo.js?v=202612232152';
import { BotaoTema } from './tema.js?v=202612232152';
import { useLuz, reduzMovimento, ativarBrilhoBotoes, FundoGrade } from './efeitos.js?v=202612232152';
import { focoLiquido } from './foco.js?v=202612232152';
import { BETA } from './config.js?v=202612232152';
import { Inicio } from './telas/inicio.js?v=202612232152';
import { TelaCliente } from './telas/cliente.js?v=202612232152';
import { TelaParceiro } from './telas/parceiro.js?v=202612232152';
import { TelaEntregador } from './telas/entregador.js?v=202612232152';
import { TelaOperador } from './telas/operador.js?v=202612232152';
import { Guia } from './guia.js?v=202612232152';

await api.iniciar();
// Em produção quem roda isto é o pg_cron (processar_ofertas a cada minuto)
setInterval(() => api.tick && api.tick(), 3000);

const PAPEIS = [
  ['cliente', 'Comprar', '🛍️'],
  ['parceiro', 'Minha empresa', '🏪'],
  ['entregador', 'Entregar', '🚲'],
  ['operador', 'Operação VIZIN', '🧭'],
];

// Link direto para testar (só na demonstração): #/teste abre o sistema já logado na conta de teste.
// #/teste?parceiro | ?entregador | ?cliente escolhe a área; #/teste?admin entra como Operador VIZIN.
const atalhoTeste = () => {
  const h = location.hash; if (api.modo !== 'demo' || !h.startsWith('#/teste')) return;
  const area = h.split('?')[1], alvo = area === 'admin' ? 'u-op' : 'u-teste';
  const jaDentro = api.sessao()?.id === alvo;   // mesma conta já aberta: recarrega para trocar de área
  if (area === 'admin') sessionStorage.removeItem('vizin-papel-u-op');
  else sessionStorage.setItem('vizin-papel-u-teste', ['parceiro', 'entregador', 'cliente'].includes(area) ? area : 'cliente');
  history.replaceState(null, '', '#/app');
  if (jaDentro) location.reload(); else api.entrar(alvo);
};
atalhoTeste(); addEventListener('hashchange', atalhoTeste);   // registrado antes do App: ele já lê #/app

// Rotas por hash: (vazio) = boas-vindas · #/entrar[?parceiro|entregador|cliente] = login · #/app = sistema
const lerRota = () => {
  const h = location.hash;
  if (h.startsWith('#/entrar')) return { tela: 'entrar', modo: h.split('?')[1] || 'parceiro' };
  if (h.startsWith('#/app')) return { tela: 'app' };
  return { tela: 'inicio' };
};

function App() {
  const [, setV] = useState(0);
  const [rota, setRota] = useState(lerRota);
  useEffect(() => api.ouvir(() => setV((v) => v + 1)), []);
  useEffect(() => {
    const f = () => { const r = lerRota(); setRota(r); if (r.tela !== 'inicio' || !location.hash) scrollTo(0, 0); };
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  const usuario = api.sessao();

  // logado e na tela de login → vai para o sistema
  useEffect(() => { if (usuario && rota.tela === 'entrar') location.hash = '#/app'; }, [usuario?.id, rota.tela]);

  if (rota.tela === 'inicio') return html`<${Inicio} usuario=${usuario} /><${Avisos} />`;
  if (!usuario || rota.tela === 'entrar') return html`<${Entrar} modo=${rota.modo} /><${Avisos} />`;
  return html`<${Sistema} usuario=${usuario} />`;
}

function Sistema({ usuario }) {
  const chave = 'vizin-papel-' + usuario.id;
  const [papel, setPapelEstado] = useState('cliente');
  useEffect(() => {
    const p = usuario.papeis;
    setPapelEstado(sessionStorage.getItem(chave) || (p.includes('operador') ? 'operador' : p.includes('parceiro') ? 'parceiro' : p.includes('entregador') ? 'entregador' : 'cliente'));
  }, [usuario.id]);
  const setPapel = (p) => { sessionStorage.setItem(chave, p); setPapelEstado(p); };
  // "Entregar" e "Minha empresa" aparecem para todos: são a porta de cadastro
  const visiveis = PAPEIS.filter(([p]) => p !== 'operador' || usuario.papeis.includes('operador'));
  const zona = api.zonaDoPonto(usuario.local);
  const sair = async () => { await api.sair(); location.hash = ''; };
  let voltar = null; try { voltar = JSON.parse(sessionStorage.getItem('vizin-demo-voltar')); } catch {}
  // contador de mensagens não lidas + aviso quando chega uma nova
  const [naoLidas, setNaoLidas] = useState(() => api.naoLidas?.() || 0);
  const ultimas = useRef(naoLidas);
  useEffect(() => api.ouvir(() => { const n = api.naoLidas?.() || 0; if (n > ultimas.current) aviso('💬 Nova mensagem no chat do pedido'); ultimas.current = n; setNaoLidas(n); }), [usuario.id]);
  return html`
    <div class="vz vz-sistema">
    <div class="vz-aurora" aria-hidden="true"><i /><i /><i /></div>
    <${FundoGrade} />
    <header class="topo">
      <a class="marca-link" href="#" title="Página inicial da VIZIN">
        <${Logo} altura=${24} />
        <small>${zona ? `${zona.nome} · ${zona.cidade}/${zona.uf}` : 'Fora da área atendida'}</small>
      </a>
      <nav class="papeis">${visiveis.map(([p, t, i]) => html`<button class=${papel === p ? 'on' : ''} onClick=${() => setPapel(p)}><span>${p === 'entregador' && usuario.modalidade === 'a_pe' ? '🚶' : i}</span>${t}</button>`)}</nav>
      <div class="conta">
        ${naoLidas > 0 && html`<span class="selo-contador topo-chat" title="Mensagens não lidas">💬 ${naoLidas}</span>`}
        ${api.modo === 'demo'
          ? html`<select class="troca-usuario" onChange=${(e) => api.entrar(e.target.value)} title="Trocar de usuário (demonstração)">
              ${api.usuariosDemo().map((u) => html`<option value=${u.id} selected=${u.id === usuario.id}>${u.nome}</option>`)}</select>`
          : html`<span>${usuario.nome}</span>`}
        <${BotaoTema} classe="no-sistema" />
        <button class="link" onClick=${sair}>Sair</button>
      </div>
    </header>
    ${api.modo === 'demo' && voltar && voltar.id !== usuario.id && html`<div class="guia-demo voltar-demo"><span>🧪 Testando como <b>${usuario.nome.replace(/ \(.*\)/, '')}</b>. Quando terminar aqui:</span>
      <button class="pri pequeno" onClick=${() => { sessionStorage.removeItem('vizin-demo-voltar'); api.entrar(voltar.id); }}>Voltar para ${voltar.nome} (cliente)</button></div>`}
    <main class="conteudo" key=${usuario.id + papel}>
      ${papel === 'cliente' && html`<${TelaCliente} api=${api} usuario=${usuario} />`}
      ${papel === 'parceiro' && html`<${TelaParceiro} api=${api} usuario=${usuario} />`}
      ${papel === 'entregador' && html`<${TelaEntregador} api=${api} usuario=${usuario} />`}
      ${papel === 'operador' && usuario.papeis.includes('operador') && html`<${TelaOperador} api=${api} />`}
      ${(papel !== 'operador' || usuario.papeis.includes('operador')) && html`<${Guia} papel=${papel} usuario=${usuario} />`}
    </main>
    ${api.modo === 'demo' && html`<footer class="rodape">
      Modo demonstração: os dados ficam neste navegador. Abra outra aba com outro usuário para ver o pedido andar em tempo real.
      <button class="link" onClick=${() => confirm('Apagar todos os dados da demonstração?') && api.reiniciarDemo()}>Reiniciar demonstração</button>
    </footer>`}
    <${Avisos} />
    </div>`;
}

const ABAS = {
  parceiro: { nome: 'Lojas', titulo: 'Entrar como parceiro', texto: 'Acesse o painel da sua loja: pedidos, catálogo com fotos, equipe e repasses.', grupos: ['Parceiro fundador', 'Outro parceiro'] },
  entregador: { nome: 'Entregadores', titulo: 'Entrar como entregador', texto: 'Fique online, receba ofertas perto de você e acompanhe os seus repasses.', grupos: ['Entregadores'] },
  cliente: { nome: 'Clientes', titulo: 'Entrar para comprar', texto: 'Peça das lojas do bairro e acompanhe a entrega do começo ao fim.', grupos: ['Clientes'] },
};

function Entrar({ modo }) {
  const aba = ABAS[modo] ? modo : 'parceiro';
  const A = ABAS[aba];
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [nome, setNome] = useState('');
  const [criar, setCriar] = useState(false);
  const raiz = useRef();
  useLuz(raiz);
  const foto = useRef();
  // o motoboy do login tem o mesmo foco líquido do início: entra borrado em velocidade e escorre atrás do cursor
  useEffect(() => {
    if (reduzMovimento()) return;
    const foco = focoLiquido({ area: foto.current, imagens: [foto.current.querySelector('img')], posicao: [0.55, 0.4] });
    foco?.semear(0.16);
    return () => foco?.destruir();
  }, []);
  const demo = api.modo === 'demo';
  const usuarios = demo ? api.usuariosDemo().filter((u) => A.grupos.includes(u.grupo)) : [];
  const grupos = [...new Set(usuarios.map((u) => u.grupo))];
  // abre o sistema já na área escolhida (o operador continua na Operação)
  const abrirComo = (id) => { if (id !== 'u-op') sessionStorage.setItem('vizin-papel-' + id, aba); api.entrar(id); };
  const enviar = (e) => {
    e.preventDefault();
    if (demo) return aviso('Na demonstração não há senha: escolha um perfil logo abaixo.', 'erro');
    tentar(() => api.entrarEmail(email, senha, criar, nome), criar ? 'Conta criada' : null);
  };
  return html`<div class="vz vz-login" ref=${raiz}>
    <div class="vz-aurora" aria-hidden="true"><i /><i /><i /></div>
    <aside class="vz-login-foto vz-escuro" ref=${foto}>
      <img src="img/entregador-bag.jpg" alt="Entregador VIZIN de moto com a bag da marca" />
      <a class="vz-login-voltar" href="#">‹ Voltar para o início</a>
      <div><h2>Seu bairro<br/><span class="suave">em movimento.</span></h2>
        <p>Lojas do bairro, entregadores do bairro e cada pedido acompanhado do começo ao fim. Piloto em Taguatinga Norte.</p></div>
    </aside>
    <div class="vz-login-lado">
      <${BotaoTema} />
      <form class="vz-login-cartao" onSubmit=${enviar}>
        <div class="vz-login-marca"><${Logo} altura=${30} />${BETA && html`<span class="vz-beta">Beta</span>`}</div>
        <h1>${criar ? 'Criar conta' : A.titulo}</h1>
        <p>${criar ? 'Leva um minuto. Depois você completa o cadastro da loja ou do veículo dentro do painel.' : A.texto}</p>
        <div class="vz-abas" role="tablist">${Object.entries(ABAS).map(([k, v]) => html`<button type="button" role="tab" class=${k === aba ? 'on' : ''} onClick=${() => (location.hash = '#/entrar?' + k)}>${v.nome}</button>`)}</div>
        ${demo && !criar && html`<div class="vz-acesso">
          <span class="vz-acesso-rotulo">Acesso rápido para testar</span>
          <button type="button" class="vz-acesso-cartao vz-luz admin" onClick=${() => { sessionStorage.removeItem('vizin-papel-u-op'); api.entrar('u-op'); }}>
            <span class="vz-acesso-icone"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg></span>
            <span><strong>Administrador VIZIN</strong><small>Operação: aprova lojas e entregadores, regras da zona, pedidos e repasses.</small></span>
            <i>›</i>
          </button>
          <button type="button" class="vz-acesso-cartao vz-luz" onClick=${() => abrirComo('u-teste')}>
            <span class="vz-acesso-icone"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6L4.5 18.5A1.6 1.6 0 0 0 5.9 21h12.2a1.6 1.6 0 0 0 1.4-2.5L14 9V3"/><path d="M7.5 15h9"/></svg></span>
            <span><strong>Conta de teste</strong><small>É cliente, loja e entregador ao mesmo tempo. Abre em ${A.nome.toLowerCase()} e troca de área pelo topo.</small></span>
            <i>›</i>
          </button>
          <span class="vz-acesso-ou">ou entre com e-mail</span>
        </div>`}
        ${criar && html`<label class="vz-campo">Nome<input value=${nome} onInput=${(e) => setNome(e.target.value)} autocomplete="name" /></label>`}
        <label class="vz-campo">E-mail<input type="email" value=${email} onInput=${(e) => setEmail(e.target.value)} autocomplete="email" /></label>
        <label class="vz-campo">Senha<input type="password" value=${senha} onInput=${(e) => setSenha(e.target.value)} autocomplete=${criar ? 'new-password' : 'current-password'} /></label>
        <button class="vz-btn lime largo" type="submit">${criar ? 'Criar conta' : 'Entrar'}</button>
        <div class="vz-login-alt">${criar ? 'Já tem conta?' : aba === 'cliente' ? 'Primeira vez aqui?' : aba === 'entregador' ? 'Quer começar a entregar?' : 'Quer cadastrar a sua loja?'}
          <button type="button" onClick=${() => setCriar(!criar)}>${criar ? 'Entrar' : 'Criar conta'}</button></div>
        ${demo && html`<div class="vz-demo">
          <strong>Outros perfis da demonstração</strong>
          <small>Escolha um perfil para entrar sem senha. Abra outra aba com outro perfil para ver o pedido andar em tempo real.</small>
          ${grupos.map((g) => html`<h4>${g}</h4><div class="vz-demo-usuarios">${usuarios.filter((u) => u.grupo === g).map((u) => html`<button type="button" onClick=${() => abrirComo(u.id)}>${u.nome}</button>`)}</div>`)}
        </div>`}
      </form>
    </div>
  </div>`;
}

ativarBrilhoBotoes();
render(html`<${App} />`, document.getElementById('app'));
