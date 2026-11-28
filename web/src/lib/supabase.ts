import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Cliente servidor (service role, ignora RLS). Só use em Server Components,
// Route Handlers e Server Actions — nunca em componente com "use client".
// Lazy: só lê process.env e lança erro quando chamado, não no import,
// para `next build` funcionar sem .env.

let serverClient: SupabaseClient | undefined;

export function supabaseServer(): SupabaseClient {
  if (serverClient) return serverClient;

  const url = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error(
      "Faltam SUPABASE_URL e/ou SUPABASE_SERVICE_ROLE_KEY no .env",
    );
  }

  serverClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return serverClient;
}

let browserClient: SupabaseClient | undefined;

export function supabaseBrowser(): SupabaseClient {
  if (browserClient) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Faltam NEXT_PUBLIC_SUPABASE_URL e/ou NEXT_PUBLIC_SUPABASE_ANON_KEY no .env",
    );
  }

  browserClient = createClient(url, anonKey);
  return browserClient;
}
