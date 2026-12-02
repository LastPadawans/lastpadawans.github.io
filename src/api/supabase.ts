import { createClient } from '@supabase/supabase-js';

// Public by design: the publishable key only identifies the project; access is enforced by
// Row Level Security and the Edge Functions. Never put the secret key in the site.
const SUPABASE_URL = 'https://bawvvsgdglhwfkjvnwup.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__hMJiEHGciTBCpj78HTpQQ_dK8dIpQ2';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: 'pkce' },
});
