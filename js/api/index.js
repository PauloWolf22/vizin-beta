import { MODO } from '../config.js?v=202612230013';
const mod = MODO === 'supabase' ? await import('./supabase.js?v=202612230013') : await import('./demo.js?v=202612230013');
export const api = mod.api;
