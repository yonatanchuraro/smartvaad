import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

export const isConfigured = Boolean(url && key && !key.includes('PASTE'));

export const supabase = createClient(url ?? 'http://localhost:0', key ?? 'missing', {
  auth: { persistSession: true, autoRefreshToken: true },
});
