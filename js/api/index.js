import { MODO } from '../config.js?v=202612232050';
const mod = MODO === 'supabase' ? await import('./supabase.js?v=202612232050') : await import('./demo.js?v=202612232050');
export const api = mod.api;
