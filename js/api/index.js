import { MODO } from '../config.js?v=202612232030';
const mod = MODO === 'supabase' ? await import('./supabase.js?v=202612232030') : await import('./demo.js?v=202612232030');
export const api = mod.api;
