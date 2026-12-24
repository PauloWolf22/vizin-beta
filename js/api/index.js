import { MODO } from '../config.js?v=202612232130';
const mod = MODO === 'supabase' ? await import('./supabase.js?v=202612232130') : await import('./demo.js?v=202612232130');
export const api = mod.api;
