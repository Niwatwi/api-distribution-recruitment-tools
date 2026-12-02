import { createClient } from "@supabase/supabase-js";
import { hashThaiNationalId } from "@/lib/national-id";

export const runtime = "nodejs";

type SubmitBody = {
  jobCode?: string;
  token?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  resumeUrl?: string;
  details?: Record<string, unknown>;
  privacyConsent?: boolean;
  formerEmployeeCheckConsent?: boolean;
  nationalId?: string;
  website?: string;
};

export async function POST(request: Request) {
  let body: SubmitBody;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const nationalId = String(body.nationalId || "").trim();
  const nationalIdSecret = process.env.NATIONAL_ID_HMAC_SECRET || "";
  let identityHmac: string | null = null;
  if (nationalId) {
    if (!body.formerEmployeeCheckConsent) {
      return Response.json(
        { error: "กรุณายินยอมแยกต่างหากก่อนตรวจประวัติพนักงานเดิม" },
        { status: 400 },
      );
    }
    if (nationalIdSecret.length < 32) {
      return Response.json(
        { error: "ระบบตรวจประวัติยังไม่ได้ตั้งค่า NATIONAL_ID_HMAC_SECRET" },
        { status: 503 },
      );
    }
    try {
      identityHmac = hashThaiNationalId(nationalId, nationalIdSecret);
    } catch (error) {
      return Response.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "เลขประจำตัวประชาชนไม่ถูกต้อง",
        },
        { status: 400 },
      );
    }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !anonKey || (identityHmac && !serviceKey)) {
    return Response.json(
      { error: "ระบบสมัครงานยังไม่ได้ตั้งค่าการเชื่อมต่อครบถ้วน" },
      { status: 503 },
    );
  }

  const details = { ...(body.details || {}) };
  delete details.national_id;

  const publicClient = createClient(supabaseUrl, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await publicClient.rpc(
    "ats_submit_public_application",
    {
      p_job_code: body.jobCode || "",
      p_token: body.token || "",
      p_full_name: body.fullName || "",
      p_email: body.email || "",
      p_phone: body.phone || "",
      p_location: body.location || "",
      p_linkedin_url: body.linkedinUrl || "",
      p_resume_url: body.resumeUrl || "",
      p_application_details: details,
      p_privacy_consent: body.privacyConsent === true,
      p_website: body.website || "",
    },
  );

  if (error) return Response.json({ error: error.message }, { status: 400 });

  const applicationCode = String(data?.application_code || "");
  if (!applicationCode)
    return Response.json({ error: "ไม่พบเลขอ้างอิงใบสมัคร" }, { status: 502 });

  if (identityHmac && serviceKey) {
    const adminClient = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: application, error: applicationError } = await adminClient
      .from("ats_applications")
      .select("id")
      .eq("application_code", applicationCode)
      .maybeSingle();
    if (applicationError || !application) {
      console.error("Application identity indexing failed", {
        code: applicationError?.code,
      });
      return Response.json({ applicationCode, identityCheckPending: true });
    }

    const { error: indexError } = await adminClient
      .from("ats_application_identity_checks")
      .upsert(
        { application_id: application.id, identity_hmac: identityHmac },
        { onConflict: "application_id" },
      );
    if (indexError) {
      console.error("Application identity index write failed", {
        code: indexError.code,
      });
      return Response.json({ applicationCode, identityCheckPending: true });
    }
  }

  return Response.json({ applicationCode });
}
