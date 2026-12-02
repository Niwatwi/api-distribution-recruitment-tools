import { createClient } from "@supabase/supabase-js";

export type ProfileRole = "admin" | "hr" | "supervisor";

export type ActiveUserProfile = {
  id: string;
  email: string;
  full_name: string;
  role: ProfileRole;
  area_code: string | null;
  is_active: boolean;
};

export async function getActiveUserProfile(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  const accessToken = authorization.replace(/^Bearer\s+/i, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!accessToken || !url || !anonKey || !serviceKey) {
    return {
      ok: false as const,
      status: 401,
      message: "Authentication is required",
    };
  }

  const authClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: authData, error: authError } =
    await authClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return {
      ok: false as const,
      status: 401,
      message: "Your session has expired. Sign in again.",
    };
  }

  const adminClient = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: profile, error } = await adminClient
    .from("user_profiles")
    .select("id,email,full_name,role,area_code,is_active")
    .eq("id", authData.user.id)
    .maybeSingle();

  if (error || !profile || profile.is_active !== true) {
    return {
      ok: false as const,
      status: 403,
      message: "An active user profile is required",
    };
  }

  return {
    ok: true as const,
    accessToken,
    user: authData.user,
    profile: profile as ActiveUserProfile,
    adminClient,
  };
}
