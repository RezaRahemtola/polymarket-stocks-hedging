import { beforeEach, describe, expect, it, vi } from "vitest";

const clob = vi.hoisted(() => ({ getBalanceAllowance: vi.fn() }));

vi.mock("@polymarket/clob-client-v2", () => ({
  ClobClient: class {
    getBalanceAllowance = clob.getBalanceAllowance;

    async deriveApiKey() {
      return { key: "k", secret: "s", passphrase: "p" };
    }
  },
  AssetType: { COLLATERAL: "COLLATERAL" },
  Chain: { POLYGON: 137 },
}));

vi.mock("ethers", () => ({ Wallet: class {} }));

import { GET } from "../app/api/balances/route";
import { getBalance } from "./trade-client";

describe("getBalance", () => {
  beforeEach(() => {
    clob.getBalanceAllowance.mockReset();
  });

  it("converts the 6-decimal amount", async () => {
    clob.getBalanceAllowance.mockResolvedValue({ balance: "12500000" });
    expect(await getBalance()).toBe(12.5);
  });

  it("keeps a real zero", async () => {
    clob.getBalanceAllowance.mockResolvedValue({ balance: "0" });
    expect(await getBalance()).toBe(0);
  });

  it("throws when the SDK returns an error object", async () => {
    clob.getBalanceAllowance.mockResolvedValue({ error: "x", status: 503 });
    await expect(getBalance()).rejects.toThrow("No balance");
  });
});

describe("GET /api/balances", () => {
  beforeEach(() => {
    clob.getBalanceAllowance.mockReset();
  });

  it("answers 200 with a real zero", async () => {
    clob.getBalanceAllowance.mockResolvedValue({ balance: "0" });
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ usdc: 0 });
  });

  it("answers 502 with an error body when the balance can't be read", async () => {
    clob.getBalanceAllowance.mockRejectedValue(new Error("network down"));
    const res = await GET();
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "Failed to fetch balance" });
  });
});
