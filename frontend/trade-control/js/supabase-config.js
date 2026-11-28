/* TRADE CONTROL — cliente Supabase público.
   A chave sb_publishable é própria para frontend. Nunca coloque service_role/sb_secret aqui. */
(() => {
  'use strict';
  const SUPABASE_URL = 'https://mtdsdzxiizszqjwywvbq.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_0c92PhY645naUmT3iTMeAQ_8H_vDRAk';

  if (!window.supabase?.createClient) {
    window.tradeSupabaseStatus = 'sdk_not_loaded';
    console.error('TRADE CONTROL: biblioteca Supabase não foi carregada.');
    return;
  }

  try {
    window.tradeSupabase = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY,
      {
        auth: {
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: true
        }
      }
    );
    window.tradeSupabaseStatus = 'initialized';
    console.info('TRADE CONTROL: cliente Supabase inicializado.');
  } catch (error) {
    window.tradeSupabaseStatus = 'error';
    console.error('TRADE CONTROL: falha ao inicializar o Supabase.', error);
  }
})();
