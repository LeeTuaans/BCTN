import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

type Role = "user" | "admin" | "content_moderator" | "forum_moderator";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeEmail(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .trim()
    .toLowerCase();
}

Deno.serve(async (req) => {
  // Preflight CORS
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  // 1) Read env
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!supabaseUrl || !anonKey || !serviceRoleKey) {
    return jsonResponse(
      { error: "Missing Supabase env vars in function runtime" },
      500,
    );
  }

  // 2) Authenticated client for caller (uses Authorization header)
  const authHeader = req.headers.get("Authorization") ?? "";
  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: callerAuth, error: callerAuthErr } = await callerClient.auth.getUser();
  if (callerAuthErr || !callerAuth?.user) {
    return jsonResponse({ error: "Unauthorized" }, 401);
  }

  const callerId = callerAuth.user.id;

  // 3) Check caller role in public.users
  const { data: callerProfile, error: callerProfileErr } = await callerClient
    .from("users")
    .select("role, is_banned")
    .eq("id", callerId)
    .maybeSingle();

  if (callerProfileErr) {
    return jsonResponse(
      { error: `Cannot read caller profile: ${callerProfileErr.message}` },
      403,
    );
  }

  if (!callerProfile || callerProfile.is_banned) {
    return jsonResponse({ error: "Forbidden" }, 403);
  }

  const callerRole = (callerProfile.role ?? "user") as Role;
  const allowedCreatorRoles: Role[] = ["admin", "forum_moderator", "content_moderator"];
  if (!allowedCreatorRoles.includes(callerRole)) {
    return jsonResponse({ error: "Insufficient permission" }, 403);
  }

  // 4) Parse request body
  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  const email = normalizeEmail(body.email);
  const password = String(body.password ?? "");
  const name = String(body.name ?? "");
  const role = (String(body.role ?? "user") as Role) || "user";

  const phoneNumber = body.phoneNumber ?? null;
  const address = body.address ?? null;
  const bio = body.bio ?? null;

  // Validate inputs
  if (!email || !password) {
    return jsonResponse({ error: "Missing required fields: email, password" }, 400);
  }

  // Ensure role matches your CHECK constraint
  const allowedRoles: Role[] = ["user", "admin", "content_moderator", "forum_moderator"];
  if (!allowedRoles.includes(role)) {
    return jsonResponse({ error: "Invalid role" }, 400);
  }

  // 5) Admin client (service role)
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  // 6) Create auth user (bypass signup restrictions)
  const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { name, role },
  });

  if (createErr || !created?.user) {
    return jsonResponse(
      { error: createErr?.message ?? "Create user failed" },
      400,
    );
  }

  const newUserId = created.user.id;

  // 7) Upsert profile in public.users (do not rely on trigger)
  const { error: upsertErr } = await adminClient
    .from("users")
    .upsert(
      {
        id: newUserId,
        email,
        name,
        role,
        phoneNumber,
        address,
        bio,
        is_banned: false,
        warning_count: 0,
      },
      { onConflict: "id" },
    );

  if (upsertErr) {
    return jsonResponse(
      { error: `Profile upsert failed: ${upsertErr.message}` },
      400,
    );
  }

  return jsonResponse({ user: created.user }, 200);
});
