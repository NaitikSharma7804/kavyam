import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function requireAdminUser(): Promise<
  | { ok: true; userId: string; email: string | null }
  | { ok: false; status: number; error: string }
> {
  const supabaseServer = await createSupabaseServerClient();
  if (!supabaseServer) {
    return { ok: false, status: 503, error: "Supabase not configured" };
  }

  const {
    data: { user },
  } = await supabaseServer.auth.getUser();

  if (!user) {
    return { ok: false, status: 401, error: "Authentication required" };
  }

  const adminClient = createSupabaseAdminClient();
  const { data: profile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    return { ok: false, status: 403, error: "Admin role required" };
  }

  return { ok: true, userId: user.id, email: user.email || null };
}
