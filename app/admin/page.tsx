"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserRoundCog,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type ManagedUser = {
  id: string;
  email: string;
  full_name: string;
  role: "admin" | "hr" | "supervisor";
  area_code: string;
  is_active: boolean;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  created_at: string;
};

type Notice = { kind: "success" | "error"; text: string } | null;
const roles = [
  { value: "hr", label: "HR" },
  { value: "supervisor", label: "Supervisor" },
  { value: "admin", label: "Admin" },
] as const;

async function requestAdminApi(path: string, method = "GET", body?: unknown) {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new Error("กรุณาเข้าสู่ระบบใหม่");

  const response = await fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || "ดำเนินการไม่สำเร็จ");
  return result;
}

export default function AdminPage() {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isInviting, setIsInviting] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [editingUser, setEditingUser] = useState<{
    id: string;
    fullName: string;
    email: string;
  } | null>(null);
  const [isSavingIdentity, setIsSavingIdentity] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<ManagedUser["role"]>("hr");
  const [areaCode, setAreaCode] = useState("K01");

  const loadUsers = async () => {
    setIsLoading(true);
    try {
      const result = await requestAdminApi("/api/admin/users");
      setUsers(result.users || []);
      setNotice(null);
    } catch (error) {
      setNotice({
        kind: "error",
        text:
          error instanceof Error ? error.message : "โหลดรายชื่อผู้ใช้ไม่สำเร็จ",
      });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const updateUser = (userId: string, patch: Partial<ManagedUser>) => {
    setUsers((current) =>
      current.map((user) =>
        user.id === userId ? { ...user, ...patch } : user,
      ),
    );
  };

  const inviteUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsInviting(true);
    setNotice(null);
    try {
      await requestAdminApi("/api/admin/users", "POST", {
        email,
        fullName,
        role,
        areaCode: role === "supervisor" ? areaCode : "",
      });
      setEmail("");
      setFullName("");
      await loadUsers();
      setNotice({
        kind: "success",
        text: "ส่งคำเชิญแล้ว บัญชีใหม่จะยังเข้าใช้ไม่ได้จนกว่า Admin จะเปิดสิทธิ์",
      });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "ส่งคำเชิญไม่สำเร็จ",
      });
    } finally {
      setIsInviting(false);
    }
  };

  const saveUser = async (user: ManagedUser) => {
    setSavingId(user.id);
    setNotice(null);
    try {
      await requestAdminApi("/api/admin/users", "PATCH", {
        userId: user.id,
        role: user.role,
        areaCode: user.area_code,
        isActive: user.is_active,
      });
      setNotice({
        kind: "success",
        text: `บันทึกสิทธิ์ของ ${user.email} แล้ว`,
      });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "บันทึกสิทธิ์ไม่สำเร็จ",
      });
      await loadUsers();
    } finally {
      setSavingId("");
    }
  };

  const saveIdentity = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingUser) return;
    setIsSavingIdentity(true);
    setNotice(null);
    try {
      const result = await requestAdminApi("/api/admin/users", "PUT", {
        userId: editingUser.id,
        fullName: editingUser.fullName,
        email: editingUser.email,
      });
      updateUser(editingUser.id, {
        full_name: result.fullName,
        email: result.email,
        email_confirmed_at: result.emailConfirmedAt,
      });
      setEditingUser({
        id: editingUser.id,
        fullName: result.fullName,
        email: result.email,
      });
      setNotice({ kind: "success", text: "บันทึกข้อมูลผู้ใช้แล้ว" });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "บันทึกข้อมูลไม่สำเร็จ",
      });
    } finally {
      setIsSavingIdentity(false);
    }
  };

  const savePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingUser) return;
    setNotice(null);
    if (newPassword !== confirmPassword) {
      setNotice({ kind: "error", text: "รหัสผ่านยืนยันไม่ตรงกัน" });
      return;
    }
    setIsSavingPassword(true);
    try {
      await requestAdminApi("/api/admin/users/password", "PUT", {
        userId: editingUser.id,
        password: newPassword,
      });
      setNewPassword("");
      setConfirmPassword("");
      setNotice({ kind: "success", text: "ตั้งรหัสผ่านใหม่แล้ว" });
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "ตั้งรหัสผ่านไม่สำเร็จ",
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-7 lg:px-9">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#343434] pb-5">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#83BD78]">
            <ShieldCheck size={15} /> Access control
          </div>
          <h1 className="text-2xl font-semibold text-white">จัดการผู้ใช้งาน</h1>
          <p className="mt-1 text-sm text-slate-400">
            แก้ไขข้อมูลผู้ใช้ กำหนดบทบาท พื้นที่ และสถานะการเข้าใช้ระบบ
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          disabled={isLoading}
          title="โหลดรายชื่อใหม่"
          className="inline-flex h-10 items-center gap-2 rounded-md border border-[#414141] px-3 text-sm text-slate-200 hover:bg-white/5 disabled:opacity-50"
        >
          <RefreshCw size={15} className={isLoading ? "animate-spin" : ""} />
          รีเฟรช
        </button>
      </header>

      {notice && (
        <div
          role="status"
          className={`mb-5 flex items-start gap-2 rounded-md border px-3 py-2.5 text-sm ${
            notice.kind === "success"
              ? "border-[#83BD78]/30 bg-[#83BD78]/10 text-[#a6d79d]"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {notice.kind === "success" ? (
            <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
          ) : (
            <AlertCircle size={17} className="mt-0.5 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <section className="mb-8 border-b border-[#343434] pb-7">
        <div className="mb-4 flex items-center gap-2">
          <UserRoundCog size={18} className="text-[#83BD78]" />
          <h2 className="text-base font-semibold text-white">เชิญผู้ใช้งาน</h2>
        </div>
        <form
          onSubmit={inviteUser}
          className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr_1fr_auto]"
        >
          <label className="grid gap-1.5 text-xs text-slate-400">
            ชื่อ-นามสกุล
            <input
              required
              maxLength={160}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              className="h-10 rounded-md border border-[#414141] bg-[#171717] px-3 text-sm text-white outline-none focus:border-[#83BD78]"
            />
          </label>
          <label className="grid gap-1.5 text-xs text-slate-400">
            อีเมล
            <input
              required
              type="email"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="h-10 rounded-md border border-[#414141] bg-[#171717] px-3 text-sm text-white outline-none focus:border-[#83BD78]"
            />
          </label>
          <label className="grid gap-1.5 text-xs text-slate-400">
            บทบาท
            <select
              value={role}
              onChange={(event) =>
                setRole(event.target.value as ManagedUser["role"])
              }
              className="h-10 rounded-md border border-[#414141] bg-[#171717] px-3 text-sm text-white outline-none focus:border-[#83BD78]"
            >
              {roles.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          {role === "supervisor" ? (
            <label className="grid gap-1.5 text-xs text-slate-400">
              เขต
              <select
                value={areaCode}
                onChange={(event) => setAreaCode(event.target.value)}
                className="h-10 rounded-md border border-[#414141] bg-[#171717] px-3 text-sm text-white outline-none focus:border-[#83BD78]"
              >
                {Array.from(
                  { length: 10 },
                  (_, index) => `K${String(index + 1).padStart(2, "0")}`,
                ).map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="hidden lg:block" />
          )}
          <button
            type="submit"
            disabled={isInviting}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-[#83BD78] px-4 text-sm font-semibold text-[#111] hover:bg-[#9dce93] disabled:opacity-60"
          >
            {isInviting ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : (
              <Plus size={16} />
            )}
            ส่งคำเชิญ
          </button>
        </form>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">บัญชีในระบบ</h2>
          <span className="text-xs text-slate-500">{users.length} บัญชี</span>
        </div>
        <div className="overflow-x-auto border-y border-[#343434]">
          <table className="w-full min-w-212.5 text-left text-sm">
            <thead className="bg-[#171717] text-xs uppercase text-slate-400">
              <tr>
                <th className="px-3 py-3 font-medium">ผู้ใช้งาน</th>
                <th className="px-3 py-3 font-medium">บทบาท</th>
                <th className="px-3 py-3 font-medium">เขต</th>
                <th className="px-3 py-3 font-medium">สถานะ</th>
                <th className="px-3 py-3 font-medium">เข้าใช้ล่าสุด</th>
                <th className="px-3 py-3 text-right font-medium">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2b2b2b]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    กำลังโหลดบัญชีผู้ใช้...
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    ไม่พบบัญชีในระบบ
                  </td>
                </tr>
              ) : (
                users.map((user) => (
                  <tr key={user.id} className="bg-[#101010]">
                    <td className="px-3 py-3">
                      <div className="font-medium text-white">
                        {user.full_name || "ยังไม่ระบุชื่อ"}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        {user.email}
                      </div>
                      {!user.email_confirmed_at && (
                        <div className="mt-1 text-[11px] text-[#D8423A]">
                          ยังไม่ยืนยันอีเมล
                        </div>
                      )}
                      {editingUser?.id === user.id && (
                        <div className="mt-3 grid min-w-56 gap-3">
                          <form onSubmit={saveIdentity} className="grid gap-2">
                            <label className="grid gap-1 text-xs text-slate-400">
                              ชื่อ-นามสกุล
                              <input
                                required
                                maxLength={160}
                                value={editingUser.fullName}
                                onChange={(event) =>
                                  setEditingUser({
                                    ...editingUser,
                                    fullName: event.target.value,
                                  })
                                }
                                className="h-9 rounded border border-[#414141] bg-[#171717] px-2 text-sm text-white"
                              />
                            </label>
                            <label className="grid gap-1 text-xs text-slate-400">
                              อีเมลเข้าสู่ระบบ
                              <input
                                required
                                type="email"
                                maxLength={254}
                                value={editingUser.email}
                                onChange={(event) =>
                                  setEditingUser({
                                    ...editingUser,
                                    email: event.target.value,
                                  })
                                }
                                className="h-9 rounded border border-[#414141] bg-[#171717] px-2 text-sm text-white"
                              />
                            </label>
                            <p className="text-xs text-slate-400">
                              การเปลี่ยนอีเมลมีผลต่อการเข้าสู่ระบบ
                              รหัสผ่านต้องบันทึกแยกด้านล่าง
                            </p>
                            <div className="flex gap-2">
                              <button
                                type="submit"
                                disabled={isSavingIdentity || isSavingPassword}
                                className="rounded border border-[#83BD78]/40 px-3 py-1.5 text-xs font-medium text-[#a6d79d] hover:bg-[#83BD78]/10 disabled:opacity-50"
                              >
                                {isSavingIdentity ? "กำลังบันทึก" : "บันทึกข้อมูล"}
                              </button>
                              <button
                                type="button"
                                disabled={isSavingIdentity || isSavingPassword}
                                onClick={() => {
                                  setEditingUser(null);
                                  setNewPassword("");
                                  setConfirmPassword("");
                                }}
                                className="rounded border border-[#414141] px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5 disabled:opacity-50"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          </form>
                          <form
                            onSubmit={savePassword}
                            className="grid gap-2 border-t border-[#414141] pt-3"
                          >
                            <label className="grid gap-1 text-xs text-slate-400">
                              รหัสผ่านใหม่
                              <input
                                required
                                type="password"
                                autoComplete="new-password"
                                minLength={8}
                                maxLength={72}
                                value={newPassword}
                                onChange={(event) => setNewPassword(event.target.value)}
                                className="h-9 rounded border border-[#414141] bg-[#171717] px-2 text-sm text-white"
                              />
                            </label>
                            <label className="grid gap-1 text-xs text-slate-400">
                              ยืนยันรหัสผ่านใหม่
                              <input
                                required
                                type="password"
                                autoComplete="new-password"
                                minLength={8}
                                maxLength={72}
                                value={confirmPassword}
                                onChange={(event) => setConfirmPassword(event.target.value)}
                                className="h-9 rounded border border-[#414141] bg-[#171717] px-2 text-sm text-white"
                              />
                            </label>
                            <p className="text-xs text-slate-400">
                              อย่างน้อย 8 ตัวอักษร ไม่เกิน 72 ไบต์
                            </p>
                            <button
                              type="submit"
                              disabled={isSavingIdentity || isSavingPassword}
                              className="justify-self-start rounded border border-[#83BD78]/40 px-3 py-1.5 text-xs font-medium text-[#a6d79d] hover:bg-[#83BD78]/10 disabled:opacity-50"
                            >
                              {isSavingPassword
                                ? "กำลังตั้งรหัสผ่าน"
                                : "ตั้งรหัสผ่านใหม่"}
                            </button>
                          </form>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <select
                        aria-label={`บทบาท ${user.email}`}
                        value={user.role}
                        onChange={(event) =>
                          updateUser(user.id, {
                            role: event.target.value as ManagedUser["role"],
                          })
                        }
                        className="h-9 rounded border border-[#414141] bg-[#171717] px-2 text-xs text-white"
                      >
                        {roles.map((item) => (
                          <option key={item.value} value={item.value}>
                            {item.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      {user.role === "supervisor" ? (
                        <select
                          aria-label={`เขต ${user.email}`}
                          value={user.area_code || "K01"}
                          onChange={(event) =>
                            updateUser(user.id, {
                              area_code: event.target.value,
                            })
                          }
                          className="h-9 rounded border border-[#414141] bg-[#171717] px-2 text-xs text-white"
                        >
                          {Array.from(
                            { length: 10 },
                            (_, index) =>
                              `K${String(index + 1).padStart(2, "0")}`,
                          ).map((area) => (
                            <option key={area} value={area}>
                              {area}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-slate-500">ทุกเขต</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-300">
                        <input
                          type="checkbox"
                          checked={user.is_active}
                          onChange={(event) =>
                            updateUser(user.id, {
                              is_active: event.target.checked,
                            })
                          }
                          className="h-4 w-4 accent-[#83BD78]"
                        />
                        {user.is_active ? "เปิดใช้งาน" : "ปิดใช้งาน"}
                      </label>
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-400">
                      {user.last_sign_in_at
                        ? new Date(user.last_sign_in_at).toLocaleDateString(
                            "th-TH",
                          )
                        : "ยังไม่เคยเข้าใช้"}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <button
                        type="button"
                        aria-label={`แก้ไขข้อมูล ${user.email}`}
                        disabled={isSavingIdentity || isSavingPassword}
                        onClick={() => {
                          setNewPassword("");
                          setConfirmPassword("");
                          setEditingUser({
                            id: user.id,
                            fullName: user.full_name,
                            email: user.email,
                          });
                        }}
                        className="mr-2 inline-flex items-center gap-1 rounded border border-[#414141] px-3 py-1.5 text-xs text-slate-200 hover:bg-white/5 disabled:opacity-50"
                      >
                        <Pencil size={13} /> แก้ไข
                      </button>
                      <button
                        type="button"
                        onClick={() => void saveUser(user)}
                        disabled={savingId === user.id}
                        className="rounded border border-[#83BD78]/40 px-3 py-1.5 text-xs font-medium text-[#a6d79d] hover:bg-[#83BD78]/10 disabled:opacity-50"
                      >
                        {savingId === user.id ? "กำลังบันทึก" : "บันทึก"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
