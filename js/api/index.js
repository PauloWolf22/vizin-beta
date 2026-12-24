import { MODO } from '../config.js?v=202612232100';
const mod = MODO === 'supabase' ? await import('./supabase.js?v=202612232100') : await import('./demo.js?v=202612232100');
export const api = mod.api;
