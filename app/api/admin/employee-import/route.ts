import { getActiveUserProfile } from "@/lib/server-user";
import { hashThaiNationalId } from "@/lib/national-id";

export const runtime = "nodejs";

type ImportRow = {
  date_stamp?: unknown;
  day_num?: unknown;
  month_num?: unknown;
  year_num?: unknown;
  employee_type?: unknown;
  area?: unknown;
  area_code?: unknown;
  role?: unknown;
  employee_id?: unknown;
  fullname?: unknown;
  email?: unknown;
  version?: unknown;
  status_app?: unknown;
  con?: unknown;
  status_report?: unknown;
  remark?: unknown;
  national_id?: unknown;
};

const text = (value: unknown) => String(value ?? "").trim();
const nullableText = (value: unknown) => text(value) || null;
const isFormerEmployeeStatus = (value: unknown) =>
  [
    "แจ้งลาออก",
    "ลาออก",
    "เลิกจ้าง",
    "ให้ออก",
    "ถูกเลิกจ้าง",
    "resigned",
    "terminated",
  ].includes(text(value).toLowerCase());

export async function POST(request: Request) {
  const context = await getActiveUserProfile(request);
  if (!context.ok)
    return Response.json(
      { error: context.message },
      { status: context.status },
    );
  if (!(["admin", "hr"] as string[]).includes(context.profile.role)) {
    return Response.json(
      { error: "HR or administrator access is required" },
      { status: 403 },
    );
  }

  let body: { rows?: ImportRow[] };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (
    !Array.isArray(body.rows) ||
    body.rows.length === 0 ||
    body.rows.length > 500
  ) {
    return Response.json(
      { error: "Upload between 1 and 500 rows at a time" },
      { status: 400 },
    );
  }

  const nationalIdSecret = process.env.NATIONAL_ID_HMAC_SECRET || "";
  const containsNationalIds = body.rows.some((row) => text(row.national_id));
  if (containsNationalIds && nationalIdSecret.length < 32) {
    return Response.json(
      {
        error:
          "ตั้งค่า NATIONAL_ID_HMAC_SECRET ฝั่ง server ก่อนนำเข้าเลขบัตรประชาชน",
      },
      { status: 503 },
    );
  }
  const rowsWithHashes: {
    row: Record<string, unknown>;
    identityHmac: string | null;
  }[] = [];
  try {
    for (const row of body.rows) {
      const employeeId = text(row.employee_id);
      const con = text(row.con);
      if (!employeeId || employeeId.length > 120 || !con || con.length > 240) {
        throw new Error(
          "Employee ID and Con are required and must be within length limits",
        );
      }

      const nationalId = text(row.national_id);
      const identityHmac = nationalId
        ? hashThaiNationalId(nationalId, nationalIdSecret)
        : null;
      const status = nullableText(row.status_app);
      rowsWithHashes.push({
        identityHmac,
        row: {
          date_stamp: nullableText(row.date_stamp),
          day_num: Number(row.day_num) || null,
          month_num: Number(row.month_num) || null,
          year_num: Number(row.year_num) || null,
          employee_type: nullableText(row.employee_type),
          area: nullableText(row.area),
          area_code: nullableText(row.area_code)?.toUpperCase() || null,
          role: nullableText(row.role),
          employee_id: employeeId,
          fullname: nullableText(row.fullname),
          email: nullableText(row.email),
          version: nullableText(row.version),
          status_app: status,
          con,
          status_report: nullableText(row.status_report),
          remark: nullableText(row.remark),
        },
      });
    }
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Invalid import data" },
      { status: 400 },
    );
  }

  const uniqueRows = new Map(
    rowsWithHashes.map((entry) => [String(entry.row.con), entry]),
  );
  const entries = Array.from(uniqueRows.values());
  const conValues = entries.map((entry) => String(entry.row.con));
  const { data: conflicts, error: conflictError } = await context.adminClient
    .from("data_app")
    .select("con,source_application_id")
    .in("con", conValues);
  if (conflictError)
    return Response.json({ error: conflictError.message }, { status: 500 });
  if (conflicts?.some((row) => row.source_application_id)) {
    return Response.json(
      { error: "Manual imports cannot overwrite ATS-created employee records" },
      { status: 409 },
    );
  }

  const { data: savedRows, error: saveError } = await context.adminClient
    .from("data_app")
    .upsert(
      entries.map((entry) => entry.row),
      { onConflict: "con" },
    )
    .select("id,con");
  if (saveError)
    return Response.json({ error: saveError.message }, { status: 500 });

  const idByCon = new Map((savedRows || []).map((row) => [row.con, row.id]));
  const identityRows = entries
    .filter((entry) => entry.identityHmac)
    .flatMap((entry) => {
      const dataAppId = idByCon.get(String(entry.row.con));
      return dataAppId
        ? [{ data_app_id: dataAppId, identity_hmac: entry.identityHmac }]
        : [];
    });

  if (identityRows.length > 0) {
    const { error: indexError } = await context.adminClient
      .from("employee_identity_index")
      .upsert(identityRows, { onConflict: "data_app_id" });
    if (indexError) {
      console.error("Employee identity indexing failed", {
        code: indexError.code,
      });
      return Response.json(
        {
          error:
            "นำเข้าข้อมูลแล้ว แต่จัดทำดัชนีตรวจประวัติไม่สำเร็จ กรุณานำเข้าแถวเดิมซ้ำ",
        },
        { status: 500 },
      );
    }
  }

  return Response.json({ imported: entries.length });
}
