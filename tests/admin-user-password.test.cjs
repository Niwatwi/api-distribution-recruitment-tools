const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const typescript = require("typescript");

const filename = path.resolve(__dirname, "../app/api/admin/users/password/route.ts");
const compiled = typescript.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: typescript.ModuleKind.CommonJS },
}).outputText;
const userId = "11111111-1111-4111-8111-111111111111";

function setup(role = "admin", updateError = null) {
  const calls = [];
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = module.paths;
  loaded.require = (name) =>
    name === "@/lib/server-user"
      ? {
          getActiveUserProfile: async () => ({
            ok: true,
            profile: { role },
            adminClient: {
              auth: {
                admin: {
                  async updateUserById(id, attributes) {
                    calls.push([id, attributes]);
                    return { error: updateError };
                  },
                },
              },
            },
          }),
        }
      : require(name);
  loaded._compile(compiled, filename);
  return { put: loaded.exports.PUT, calls };
}

function request(body) {
  return new Request("http://localhost/api/admin/users/password", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("admin can set a user's password without returning it", async () => {
  const { put, calls } = setup();
  const response = await put(request({ userId, password: "example-password" }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { updated: true });
  assert.deepEqual(calls, [[userId, { password: "example-password" }]]);
});

test("non-admins and invalid passwords cannot update credentials", async () => {
  const nonAdmin = setup("hr");
  assert.equal((await nonAdmin.put(request({ userId, password: "example-password" }))).status, 403);
  assert.deepEqual(nonAdmin.calls, []);
  for (const body of [
    { userId, password: "short" },
    { userId, password: "ก".repeat(25) },
    { userId: "invalid", password: "example-password" },
  ]) {
    const helper = setup();
    assert.equal((await helper.put(request(body))).status, 400);
    assert.deepEqual(helper.calls, []);
  }
});

test("auth password errors are surfaced", async () => {
  const { put } = setup("admin", { message: "Password rejected" });
  const response = await put(request({ userId, password: "example-password" }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error, "Password rejected");
});
