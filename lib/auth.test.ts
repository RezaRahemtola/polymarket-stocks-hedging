import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DAY_MS = 24 * 60 * 60 * 1000;

const mocks = vi.hoisted(() => ({
  cookie: undefined as string | undefined,
  executeTrade: vi.fn(),
  executeSell: vi.fn(),
  getOpenOrders: vi.fn(),
  cancelOpenOrder: vi.fn(),
  addRejection: vi.fn(),
  runScanner: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "trade_auth" && mocks.cookie !== undefined
        ? { name, value: mocks.cookie }
        : undefined,
  }),
}));
vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@/lib/trade-client", () => ({
  executeTrade: mocks.executeTrade,
  executeSell: mocks.executeSell,
  getOpenOrders: mocks.getOpenOrders,
  cancelOpenOrder: mocks.cancelOpenOrder,
}));
vi.mock("@/lib/persistence", () => ({
  saveTrade: vi.fn(),
  saveOpportunities: vi.fn(),
  addRejection: mocks.addRejection,
}));
vi.mock("@/lib/scanner", () => ({ runScanner: mocks.runScanner }));
vi.mock("@/lib/config", () => ({
  getConfig: () => ({ rejections: { softRejectHours: 24 } }),
}));

import {
  DELETE as cancelOrder,
  GET as listOrders,
} from "@/app/api/orders/route";
import { GET as authStatus, POST as login } from "@/app/api/auth/route";
import { POST as approve } from "@/app/api/approve/route";
import { POST as reject } from "@/app/api/reject/route";
import { POST as scan } from "@/app/api/scan/route";
import { POST as sell } from "@/app/api/sell/route";

const json = (body: unknown, ip = "192.0.2.1") =>
  new Request("http://localhost/", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });

async function loginCookie(ip?: string): Promise<string> {
  const res = await login(json({ password: "correct" }, ip));
  expect(res.status).toBe(200);
  const value = /trade_auth=([^;]+)/.exec(res.headers.get("set-cookie") ?? "");
  return decodeURIComponent(value![1]);
}

const isLoggedIn = async () =>
  (await (await authStatus()).json()).authenticated;

beforeEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  mocks.cookie = undefined;
  mocks.executeTrade.mockResolvedValue({ success: false });
  mocks.executeSell.mockResolvedValue({ success: true });
  mocks.getOpenOrders.mockResolvedValue([]);
  mocks.cancelOpenOrder.mockResolvedValue(true);
  mocks.runScanner.mockResolvedValue([]);
  vi.stubEnv("TRADE_PASSWORD", "correct");
  vi.stubEnv("AUTH_SECRET", "test-secret");
});

describe("session cookie", () => {
  it("accepts the cookie issued at login", async () => {
    mocks.cookie = await loginCookie();
    expect(await isLoggedIn()).toBe(true);
  });

  it("rejects a missing cookie", async () => {
    expect(await isLoggedIn()).toBe(false);
  });

  it.each(["authenticated", "", ".", "9999999999999.", "9999999999999.é"])(
    "rejects the hand-made value %j",
    async (value) => {
      mocks.cookie = value;
      expect(await isLoggedIn()).toBe(false);
    },
  );

  it("rejects a cookie whose expiry was changed", async () => {
    const [expiresAt, signature] = (await loginCookie()).split(".");
    mocks.cookie = `${Number(expiresAt) + DAY_MS}.${signature}`;
    expect(await isLoggedIn()).toBe(false);
  });

  it("rejects cookies signed with another secret", async () => {
    mocks.cookie = await loginCookie();
    vi.stubEnv("AUTH_SECRET", "rotated-secret");
    expect(await isLoggedIn()).toBe(false);
  });

  it("expires after 30 days on the server", async () => {
    vi.useFakeTimers();
    mocks.cookie = await loginCookie();
    vi.advanceTimersByTime(30 * DAY_MS - 1000);
    expect(await isLoggedIn()).toBe(true);
    vi.advanceTimersByTime(2000);
    expect(await isLoggedIn()).toBe(false);
  });

  it("asks the browser to keep the cookie 30 days", async () => {
    const res = await login(json({ password: "correct" }));
    const header = res.headers.get("set-cookie");
    expect(header).toContain("Max-Age=2592000");
    expect(header).toContain("HttpOnly");
  });
});

describe("without AUTH_SECRET", () => {
  beforeEach(() => vi.stubEnv("AUTH_SECRET", ""));

  it("refuses login", async () => {
    const res = await login(json({ password: "correct" }));
    expect(res.status).toBe(500);
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("rejects cookies signed with an empty secret", async () => {
    const expiresAt = String(Date.now() + DAY_MS);
    const signature = createHmac("sha256", "").update(expiresAt).digest("hex");
    mocks.cookie = `${expiresAt}.${signature}`;
    expect(await isLoggedIn()).toBe(false);
  });
});

describe("login", () => {
  it.each(["wrong", "", undefined, 1, ["correct"]])(
    "rejects the password %j",
    async (password) => {
      const res = await login(json({ password }, "192.0.2.2"));
      expect(res.status).toBe(401);
      expect(res.headers.get("set-cookie")).toBeNull();
    },
  );

  it("blocks an address after 10 parallel failures, even with the right password", async () => {
    const ip = "192.0.2.3";
    const results = await Promise.all(
      Array.from({ length: 12 }, () => login(json({ password: "wrong" }, ip))),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(10);
    expect(statuses.filter((s) => s === 429)).toHaveLength(2);
    expect((await login(json({ password: "correct" }, ip))).status).toBe(429);
    await loginCookie("192.0.2.4");
  });

  it("cannot be unblocked by prepending forwarded addresses", async () => {
    for (let i = 0; i < 10; i++) {
      await login(json({ password: "wrong" }, `203.0.113.${i}, 192.0.2.5`));
    }
    const res = await login(json({ password: "wrong" }, "1.1.1.1, 192.0.2.5"));
    expect(res.status).toBe(429);
  });

  it("unblocks after 15 minutes", async () => {
    vi.useFakeTimers();
    const ip = "192.0.2.6";
    for (let i = 0; i < 11; i++) await login(json({ password: "wrong" }, ip));
    vi.advanceTimersByTime(15 * 60 * 1000 + 1);
    await loginCookie(ip);
  });
});

describe("operator routes", () => {
  const routes = [
    {
      name: "approve",
      call: () =>
        approve(json({ noTokenId: "1", maxPrice: 0.5, maxAmount: 1 })),
      effect: mocks.executeTrade,
    },
    {
      name: "sell",
      call: () => sell(json({ tokenId: "1", mode: "market", shares: 1 })),
      effect: mocks.executeSell,
    },
    { name: "list orders", call: listOrders, effect: mocks.getOpenOrders },
    {
      name: "cancel order",
      call: () => cancelOrder(json({ orderId: "1" })),
      effect: mocks.cancelOpenOrder,
    },
    {
      name: "reject",
      call: () => reject(json({ marketId: "1", strikePrice: 1, type: "hard" })),
      effect: mocks.addRejection,
    },
    {
      name: "scan",
      call: scan,
      effect: mocks.runScanner,
    },
  ];

  it.each(routes)("$name refuses a forged cookie", async ({ call, effect }) => {
    mocks.cookie = "authenticated";
    expect((await call()).status).toBe(401);
    expect(effect).not.toHaveBeenCalled();
  });

  it.each(routes)("$name works when logged in", async ({ call, effect }) => {
    mocks.cookie = await loginCookie();
    expect((await call()).status).toBe(200);
    expect(effect).toHaveBeenCalledOnce();
  });
});
