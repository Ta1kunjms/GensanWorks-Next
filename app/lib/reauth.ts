import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase";

// Re-authentication for sensitive account actions (adviser review Round 2, F1).
// Passwords live in Supabase Auth; the profile tables' password_hash column is
// a legacy placeholder ('auth_managed') and must never be used to verify one.

export const reauth = {
  /** True when the Auth user has a password sign-in identity (email provider). */
  async hasPasswordIdentity(userId: string): Promise<{ hasPassword: boolean; email: string | null }> {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
    if (error || !data?.user) return { hasPassword: false, email: null };
    const identities = data.user.identities ?? [];
    return { hasPassword: identities.some((i) => i.provider === "email"), email: data.user.email ?? null };
  },

  /**
   * Verifies a password against Supabase Auth with a stateless client, then
   * revokes the temporary session it created. Never touches the caller's cookies.
   */
  async verifyPassword(email: string, password: string): Promise<boolean> {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anon || !email || !password) return false;
    const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data?.session) return false;
    await client.auth.signOut({ scope: "local" }).catch(() => undefined);
    return true;
  },
};
