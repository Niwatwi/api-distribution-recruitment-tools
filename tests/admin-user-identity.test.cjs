const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../app/api/admin/users/route.ts");
const compiled = typescript.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const userId = "11111111-1111-4111-8111-111111111111";

function setup(options = {}) {
  const calls = [];
  const client = {
    auth: {
      admin: {
        async getUserById(id) {
          calls.push(["getUserById", id]);
          return {
            data: { user: { email: "old@example.test", email_confirmed_at: "2026-01-01" } },
            error: null,
          };
        },
        async updateUserById(id, attributes) {
          calls.push(["updateUserById", id, attributes]);
          return {
            data: { user: { email_confirmed_at: null } },
            error: options.authUpdateError || null,
          };
        },
      },
    },
    from(table) {
      assert.equal(table, "user_profiles");
      let update = false;
      return {
        select() { return this; },
        eq(field, value) { assert.equal(field, "id"); assert.equal(value, userId); return this; },
        update(values) { calls.push(["profileUpdate", values]); update = true; return this; },
        async maybeSingle() {
          return {
            data: update && options.profileUpdateError ? null : options.missingProfile ? null : { id: userId },
            error: update ? options.profileUpdateError || null : null,
          };
        },
      };
    },
  };
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = module.paths;
  loaded.require = (name) =>
    name === "@/lib/server-user"
      ? {
          getActiveUserProfile: async () => ({
            ok: true,
            profile: { role: options.role || "admin" },
            user: { id: userId },
            adminClient: client,
          }),
        }
      : require(name);
  loaded._compile(compiled, filename);
  return { put: loaded.exports.PUT, calls };
}

function request(body) {
  return new Request("http://localhost/api/admin/users", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("admin updates the login email and profile name together", async () => {
  const { put, calls } = setup();
  const response = await put(request({ userId, fullName: " New Name ", email: " NEW@example.test " }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    updated: true,
    email: "new@example.test",
    fullName: "New Name",
    emailConfirmedAt: null,
  });
  assert.deepEqual(calls, [
    ["getUserById", userId],
    ["updateUserById", userId, { email: "new@example.test" }],
    ["profileUpdate", { email: "new@example.test", full_name: "New Name" }],
  ]);
});

test("name-only updates do not change the auth email", async () => {
  const { put, calls } = setup();
  const response = await put(request({ userId, fullName: "Name", email: "old@example.test" }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [
    ["getUserById", userId],
    ["profileUpdate", { email: "old@example.test", full_name: "Name" }],
  ]);
});

test("non-admins and invalid identity data cannot update users", async () => {
  const nonAdmin = setup({ role: "hr" });
  assert.equal((await nonAdmin.put(request({ userId, fullName: "Name", email: "new@example.test" }))).status, 403);
  assert.deepEqual(nonAdmin.calls, []);
  for (const body of [
    { userId, fullName: " ", email: "new@example.test" },
    { userId, fullName: "Name", email: "invalid" },
    { userId: "invalid", fullName: "Name", email: "new@example.test" },
  ]) {
    const helper = setup();
    assert.equal((await helper.put(request(body))).status, 400);
    assert.deepEqual(helper.calls, []);
  }
});

test("auth update failure does not write the profile", async () => {
  const { put, calls } = setup({ authUpdateError: { message: "Email already registered" } });
  const response = await put(request({ userId, fullName: "Name", email: "new@example.test" }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "Email already registered");
  assert.equal(calls.some(([name]) => name === "profileUpdate"), false);
});

test("profile failure after email change reports the partial update", async () => {
  const { put } = setup({ profileUpdateError: { message: "database error" } });
  const response = await put(request({ userId, fullName: "Name", email: "new@example.test" }));
  assert.equal(response.status, 500);
  assert.match((await response.json()).error, /เปลี่ยนอีเมลเข้าสู่ระบบแล้ว.*database error/);
});

test("missing profiles cannot change auth email", async () => {
  const { put, calls } = setup({ missingProfile: true });
  const response = await put(request({ userId, fullName: "Name", email: "new@example.test" }));
  assert.equal(response.status, 404);
  assert.deepEqual(calls, []);
});
