// Deixe em branco para usar o modo demonstração (tudo no navegador).
// Para produção: crie o projeto no Supabase, rode supabase/migrations/*.sql e preencha abaixo.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';
export const MODO = SUPABASE_URL ? 'supabase' : 'demo';
export const NOME_APP = 'VIZIN';
export const SLOGAN = 'Seu bairro em movimento.';
export const BETA = true;   // versão beta de demonstração: mostra o selo "Beta" (desligue quando for para produção)
export const PAGAMENTO_TESTE = true;   // beta: mostra o simulador de pagamento pelo app, sempre marcado como TESTE (nunca em produção)
