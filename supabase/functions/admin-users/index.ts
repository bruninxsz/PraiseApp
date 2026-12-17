import { createClient, type User } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, PATCH, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

function toAdminUser(user: User, role: string, trainingCount: number) {
  return {
    id: user.id,
    email: user.email || "",
    display_name: user.user_metadata?.display_name || user.email?.split("@")[0] || "Cantor(a)",
    role,
    created_at: user.created_at,
    last_sign_in_at: user.last_sign_in_at,
    training_count: trainingCount,
  };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return reply(401, { error: "Entre na sua conta para continuar." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publicKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !publicKey || !serviceRoleKey) return reply(500, { error: "A função administrativa não está configurada." });

  const callerClient = createClient(supabaseUrl, publicKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerResult, error: authError } = await callerClient.auth.getUser();
  const caller = callerResult.user;
  if (authError || !caller) return reply(401, { error: "Sua sessão expirou. Entre novamente." });

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerProfile, error: profileError } = await admin
    .from("profiles")
    .select("role")
    .eq("id", caller.id)
    .maybeSingle();

  if (profileError) return reply(500, { error: "Não foi possível verificar sua permissão administrativa." });
  if (callerProfile?.role !== "admin") return reply(403, { error: "Acesso permitido somente a usuários administradores." });

  try {
    if (request.method === "GET") {
      const users: User[] = [];
      let page = 1;
      const perPage = 1000;
      while (true) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
        if (error) return reply(502, { error: "Não foi possível listar as contas do Supabase Auth." });
        users.push(...data.users);
        if (data.users.length < perPage) break;
        page += 1;
      }

      const [{ data: profiles, error: profilesError }, { data: counts, error: countsError }] = await Promise.all([
        admin.from("profiles").select("id,display_name,role"),
        admin.rpc("admin_training_counts"),
      ]);
      if (profilesError || countsError) return reply(502, { error: "Não foi possível carregar o resumo dos usuários." });

      const profileById = new Map((profiles || []).map((profile) => [profile.id, profile]));
      const countById = new Map((counts || []).map((row) => [row.user_id, Number(row.training_count)]));
      const rows = users
        .map((user) => {
          const profile = profileById.get(user.id);
          return {
            ...toAdminUser(user, profile?.role || "member", countById.get(user.id) || 0),
            display_name: profile?.display_name || user.user_metadata?.display_name || user.email?.split("@")[0] || "Cantor(a)",
          };
        })
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      return reply(200, { users: rows });
    }

    if (request.method === "PATCH") {
      const body = await request.json();
      const id = typeof body.id === "string" ? body.id : "";
      const displayName = typeof body.display_name === "string" ? body.display_name.trim() : "";
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!id || displayName.length < 2 || displayName.length > 80) {
        return reply(400, { error: "Informe um nome entre 2 e 80 caracteres." });
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        return reply(400, { error: "Informe um e-mail válido." });
      }

      const { data: targetResult, error: targetError } = await admin.auth.admin.getUserById(id);
      if (targetError || !targetResult.user) return reply(404, { error: "Usuário não encontrado." });
      const target = targetResult.user;
      const changedEmail = email !== (target.email || "").toLowerCase();
      const { data: updatedResult, error: updateError } = await admin.auth.admin.updateUserById(id, {
        ...(changedEmail ? { email, email_confirm: true } : {}),
        user_metadata: { ...target.user_metadata, display_name: displayName },
      });
      if (updateError || !updatedResult.user) return reply(400, { error: updateError?.message || "Não foi possível atualizar a conta." });

      const { error: profileUpdateError } = await admin
        .from("profiles")
        .upsert({ id, display_name: displayName }, { onConflict: "id" });
      if (profileUpdateError) return reply(502, { error: "A conta foi atualizada, mas o perfil não pôde ser sincronizado." });

      const { data: targetProfile } = await admin.from("profiles").select("role").eq("id", id).maybeSingle();
      return reply(200, {
        user: toAdminUser(updatedResult.user, targetProfile?.role || "member", 0),
        display_name: displayName,
      });
    }

    if (request.method === "DELETE") {
      const body = await request.json();
      const id = typeof body.id === "string" ? body.id : "";
      if (!id) return reply(400, { error: "Informe o usuário que deseja excluir." });
      if (id === caller.id) return reply(409, { error: "Não é possível excluir a própria conta pela página de administração." });

      const { data: targetProfile, error: targetProfileError } = await admin
        .from("profiles")
        .select("role")
        .eq("id", id)
        .maybeSingle();
      if (targetProfileError) return reply(502, { error: "Não foi possível verificar a classe do usuário." });
      if (targetProfile?.role === "admin") {
        const { count, error: adminCountError } = await admin
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "admin");
        if (adminCountError) return reply(502, { error: "Não foi possível confirmar se existe outro administrador." });
        if ((count || 0) <= 1) return reply(409, { error: "Promova outro usuário a administrador antes de excluir o último admin." });
      }

      const { error: deleteError } = await admin.auth.admin.deleteUser(id);
      if (deleteError) return reply(400, { error: deleteError.message });
      return reply(200, { deleted: true, id });
    }

    return reply(405, { error: "Método não permitido." });
  } catch (error) {
    console.error("admin-users error", error);
    return reply(500, { error: "Ocorreu um erro ao processar a solicitação administrativa." });
  }
});
