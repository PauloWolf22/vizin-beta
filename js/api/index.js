import { MODO } from '../config.js?v=202612222349';
const mod = MODO === 'supabase' ? await import('./supabase.js?v=202612222349') : await import('./demo.js?v=202612222349');
export const api = mod.api;
