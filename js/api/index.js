import { MODO } from '../config.js';
const mod = MODO === 'supabase' ? await import('./supabase.js') : await import('./demo.js');
export const api = mod.api;
