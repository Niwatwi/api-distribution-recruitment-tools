import { getActiveUserProfile } from "@/lib/server-user";

export const runtime = "nodejs";

export async function PUT(request: Request) {
  const context = await getActiveUserProfile(request);
  if (!context.ok)
    return Response.json({ error: context.message }, { status: context.status });
  if (context.profile.role !== "admin")
    return Response.json(
      { error: "Administrator access is required" },
      { status: 403 },
    );

  let body: { userId?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (
    !body ||
    typeof body.userId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.userId)
  ) {
    return Response.json({ error: "ข้อมูลผู้ใช้ไม่ถูกต้อง" }, { status: 400 });
  }
  if (
    typeof body.password !== "string" ||
    Array.from(body.password).length < 8 ||
    new TextEncoder().encode(body.password).length > 72
  ) {
    return Response.json(
      { error: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร และไม่เกิน 72 ไบต์" },
      { status: 400 },
    );
  }

  const { error } = await context.adminClient.auth.admin.updateUserById(
    body.userId,
    { password: body.password },
  );
  if (error) return Response.json({ error: error.message }, { status: 400 });

  return Response.json({ updated: true });
}
