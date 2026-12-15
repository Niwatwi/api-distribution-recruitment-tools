import { getActiveUserProfile } from "@/lib/server-user";

export const runtime = "nodejs";

const allowedRoles = new Set(["admin", "hr", "supervisor"]);
const validAreaCode = (value: string) => /^[A-Z0-9-]{2,12}$/.test(value);

async function getAdminContext(request: Request) {
  const context = await getActiveUserProfile(request);
  if (!context.ok) return context;
  if (context.profile.role !== "admin") {
    return {
      ok: false as const,
      status: 403,
      message: "Administrator access is required",
    };
  }
  return context;
}

export async function GET(request: Request) {
  const context = await getAdminContext(request);
  if (!context.ok)
    return Response.json(
      { error: context.message },
      { status: context.status },
    );

  const [{ data: authData, error: authError }, { data: profiles, error }] =
    await Promise.all([
      context.adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
      context.adminClient
        .from("user_profiles")
        .select(
          "id,email,full_name,role,area_code,is_active,created_at,updated_at",
        ),
    ]);

  if (authError || error)
    return Response.json(
      { error: authError?.message || error?.message || "Could not load users" },
      { status: 500 },
    );

  const profileById = new Map(
    (profiles || []).map((profile) => [profile.id, profile]),
  );
  const users = (authData.users || []).map((user) => {
    const profile = profileById.get(user.id);
    return {
      id: user.id,
      email: user.email || profile?.email || "",
      full_name:
        profile?.full_name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        "",
      role: profile?.role || "hr",
      area_code: profile?.area_code || "",
      is_active: profile?.is_active === true,
      email_confirmed_at: user.email_confirmed_at,
      last_sign_in_at: user.last_sign_in_at,
      created_at: user.created_at,
    };
  });

  return Response.json({ users });
}

export async function POST(request: Request) {
  const context = await getAdminContext(request);
  if (!context.ok)
    return Response.json(
      { error: context.message },
      { status: context.status },
    );

  let body: {
    email?: string;
    fullName?: string;
    role?: string;
    areaCode?: string;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  const fullName = String(body.fullName || "").trim();
  const role = String(body.role || "hr");
  const areaCode = String(body.areaCode || "")
    .trim()
    .toUpperCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return Response.json(
      { error: "Enter a valid email address" },
      { status: 400 },
    );
  }
  if (!fullName || fullName.length > 160 || !allowedRoles.has(role)) {
    return Response.json({ error: "Name or role is invalid" }, { status: 400 });
  }
  if (role === "supervisor" && !validAreaCode(areaCode)) {
    return Response.json(
      { error: "A valid area code is required for supervisors" },
      { status: 400 },
    );
  }

  const { data, error } =
    await context.adminClient.auth.admin.inviteUserByEmail(email, {
      data: { full_name: fullName },
    });
  if (error || !data.user) {
    return Response.json(
      { error: error?.message || "Could not invite user" },
      { status: 400 },
    );
  }

  const { error: profileError } = await context.adminClient
    .from("user_profiles")
    .upsert(
      {
        id: data.user.id,
        email,
        full_name: fullName,
        role,
        area_code: role === "supervisor" ? areaCode : null,
        is_active: false,
      },
      { onConflict: "id" },
    );

  if (profileError)
    return Response.json(
      {
        error: `Invitation sent, but the profile could not be saved: ${profileError.message}`,
      },
      { status: 500 },
    );

  return Response.json(
    { invited: true, userId: data.user.id },
    { status: 201 },
  );
}

export async function PUT(request: Request) {
  const context = await getAdminContext(request);
  if (!context.ok)
    return Response.json(
      { error: context.message },
      { status: context.status },
    );

  let body: { userId?: unknown; fullName?: unknown; email?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (
    !body ||
    typeof body.userId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.userId) ||
    typeof body.fullName !== "string" ||
    typeof body.email !== "string"
  ) {
    return Response.json({ error: "ข้อมูลผู้ใช้ไม่ถูกต้อง" }, { status: 400 });
  }

  const userId = body.userId;
  const fullName = body.fullName.trim();
  const email = body.email.trim().toLowerCase();
  if (!fullName || fullName.length > 160) {
    return Response.json(
      { error: "กรุณาระบุชื่อ-นามสกุลไม่เกิน 160 ตัวอักษร" },
      { status: 400 },
    );
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "กรุณาระบุอีเมลที่ถูกต้อง" }, { status: 400 });
  }

  const { data: profile, error: profileLookupError } = await context.adminClient
    .from("user_profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  if (profileLookupError)
    return Response.json({ error: profileLookupError.message }, { status: 500 });
  if (!profile)
    return Response.json({ error: "ไม่พบโปรไฟล์ผู้ใช้งาน" }, { status: 404 });

  const { data: authData, error: authLookupError } =
    await context.adminClient.auth.admin.getUserById(userId);
  if (authLookupError || !authData.user)
    return Response.json(
      { error: authLookupError?.message || "ไม่พบบัญชีผู้ใช้งาน" },
      { status: authLookupError?.status || 404 },
    );

  const emailChanged = authData.user.email?.toLowerCase() !== email;
  let emailConfirmedAt = authData.user.email_confirmed_at || null;
  if (emailChanged) {
    const { data, error } =
      await context.adminClient.auth.admin.updateUserById(userId, { email });
    if (error) return Response.json({ error: error.message }, { status: 400 });
    emailConfirmedAt = data.user?.email_confirmed_at || null;
  }

  const { data: updatedProfile, error: updateError } = await context.adminClient
    .from("user_profiles")
    .update({ email, full_name: fullName })
    .eq("id", userId)
    .select("id")
    .maybeSingle();
  if (updateError || !updatedProfile) {
    const reason = updateError?.message || "ไม่พบโปรไฟล์ผู้ใช้งาน";
    return Response.json(
      {
        error: emailChanged
          ? `เปลี่ยนอีเมลเข้าสู่ระบบแล้ว แต่บันทึกโปรไฟล์ไม่สำเร็จ กรุณาลองบันทึกอีกครั้ง: ${reason}`
          : `บันทึกโปรไฟล์ไม่สำเร็จ: ${reason}`,
      },
      { status: 500 },
    );
  }

  return Response.json({ updated: true, email, fullName, emailConfirmedAt });
}

export async function PATCH(request: Request) {
  const context = await getAdminContext(request);
  if (!context.ok)
    return Response.json(
      { error: context.message },
      { status: context.status },
    );

  let body: {
    userId?: string;
    role?: string;
    areaCode?: string;
    isActive?: boolean;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const userId = String(body.userId || "");
  const role = String(body.role || "");
  const areaCode = String(body.areaCode || "")
    .trim()
    .toUpperCase();
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      userId,
    ) ||
    !allowedRoles.has(role) ||
    typeof body.isActive !== "boolean"
  ) {
    return Response.json(
      { error: "User settings are invalid" },
      { status: 400 },
    );
  }
  if (role === "supervisor" && !validAreaCode(areaCode)) {
    return Response.json(
      { error: "A valid area code is required for supervisors" },
      { status: 400 },
    );
  }
  if (userId === context.user.id && (role !== "admin" || !body.isActive)) {
    return Response.json(
      {
        error: "You cannot deactivate or demote your own administrator account",
      },
      { status: 409 },
    );
  }

  const { data: current, error: currentError } = await context.adminClient
    .from("user_profiles")
    .select("id,role,is_active")
    .eq("id", userId)
    .maybeSingle();
  if (currentError || !current)
    return Response.json(
      { error: currentError?.message || "User profile not found" },
      { status: 404 },
    );

  if (
    current.role === "admin" &&
    current.is_active &&
    (role !== "admin" || !body.isActive)
  ) {
    const { data: otherAdmins, error: adminError } = await context.adminClient
      .from("user_profiles")
      .select("id")
      .eq("role", "admin")
      .eq("is_active", true)
      .neq("id", userId)
      .limit(1);
    if (adminError)
      return Response.json({ error: adminError.message }, { status: 500 });
    if (!otherAdmins?.length)
      return Response.json(
        { error: "At least one active administrator must remain" },
        { status: 409 },
      );
  }

  const { error } = await context.adminClient
    .from("user_profiles")
    .update({
      role,
      area_code: role === "supervisor" ? areaCode : null,
      is_active: body.isActive,
    })
    .eq("id", userId);
  if (error) return Response.json({ error: error.message }, { status: 500 });

  return Response.json({ updated: true });
}
