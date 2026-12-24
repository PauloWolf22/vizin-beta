import { MODO } from '../config.js?v=202612232152';
const mod = MODO === 'supabase' ? await import('./supabase.js?v=202612232152') : await import('./demo.js?v=202612232152');
export const api = mod.api;
