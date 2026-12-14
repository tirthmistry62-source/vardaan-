import { api, clearSession, getSession } from "./api";

function makeToken(exp) {
  const encode = (value) =>
    window
      .btoa(JSON.stringify(value))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");

  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ exp })}.signature`;
}

describe("API session handling", () => {
  let originalAdapter;

  beforeEach(() => {
    clearSession();
    originalAdapter = api.defaults.adapter;
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
    clearSession();
  });

  test("clears an expired bearer token before protected routes render", () => {
    localStorage.setItem("vax_token", makeToken(1));
    localStorage.setItem("vax_role", "parent");
    localStorage.setItem("vax_user", JSON.stringify({ full_name: "QA" }));

    expect(getSession()).toBeNull();
    expect(localStorage.getItem("vax_token")).toBeNull();
    expect(localStorage.getItem("vax_role")).toBeNull();
  });

  test("does not attach a stale bearer token to the parent login request", async () => {
    localStorage.setItem("vax_token", "stale-token");
    localStorage.setItem("vax_role", "parent");
    let requestConfig;
    api.defaults.adapter = async (config) => {
      requestConfig = config;
      return {
        data: { ok: true },
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };

    await api.post("/parent/login", { aadhaar: "000000000000", password: "test" });

    expect(requestConfig.headers.Authorization).toBeUndefined();
  });

  test("attaches the current bearer token to a protected request", async () => {
    const token = makeToken(Math.floor(Date.now() / 1000) + 300);
    localStorage.setItem("vax_token", token);
    localStorage.setItem("vax_role", "parent");
    let requestConfig;
    api.defaults.adapter = async (config) => {
      requestConfig = config;
      return {
        data: [],
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      };
    };

    await api.get("/parent/children");

    expect(requestConfig.headers.Authorization).toBe(`Bearer ${token}`);
  });

  test("clears the saved session when a protected request returns 401", async () => {
    localStorage.setItem(
      "vax_token",
      makeToken(Math.floor(Date.now() / 1000) + 300)
    );
    localStorage.setItem("vax_role", "parent");
    window.history.replaceState({}, "", "/parent/login");
    api.defaults.adapter = async (config) => {
      const error = new Error("Unauthorized");
      error.config = config;
      error.response = { status: 401, data: {}, config, headers: {} };
      throw error;
    };

    await expect(api.get("/parent/children")).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(localStorage.getItem("vax_token")).toBeNull();
    expect(localStorage.getItem("vax_role")).toBeNull();
  });
});
