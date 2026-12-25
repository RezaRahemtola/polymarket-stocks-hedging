import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ axiosGet: vi.fn(), getBalance: vi.fn() }));

vi.mock("axios", () => ({ default: { get: mocks.axiosGet } }));
vi.mock("@/lib/trade-client", () => ({ getBalance: mocks.getBalance }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("@/lib/config", () => ({
  getConfig: () => ({ api: { funderAddress: "0x0" } }),
}));

import { GET } from "@/app/api/portfolio/route";

const portfolio = async () => (await GET()).json();

describe("GET /api/portfolio", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.getBalance.mockResolvedValue(12.5);
    mocks.axiosGet.mockImplementation(async (_url, { params }) => ({
      data: { data: params.status === "OPEN" ? [{ current_value: 3 }] : [] },
    }));
  });

  it("returns balance and positions", async () => {
    expect(await portfolio()).toMatchObject({
      balance: 12.5,
      positionsValue: 3,
      positionCount: 1,
      positions: [{ value: 3 }],
    });
  });

  it("keeps real zeros", async () => {
    mocks.getBalance.mockResolvedValue(0);
    mocks.axiosGet.mockResolvedValue({ data: { data: [] } });
    expect(await portfolio()).toEqual({
      balance: 0,
      positionsValue: 0,
      positionCount: 0,
      positions: [],
    });
  });

  it("returns a null balance when it can't be read, with the positions", async () => {
    mocks.getBalance.mockRejectedValue(new Error("down"));
    expect(await portfolio()).toMatchObject({
      balance: null,
      positionsValue: 3,
      positionCount: 1,
    });
  });

  it.each([
    ["the request fails", () => Promise.reject(new Error("down"))],
    ["the response has no list", () => Promise.resolve({ data: {} })],
  ])("returns null positions when %s, with the balance", async (_, get) => {
    mocks.axiosGet.mockImplementation(get);
    expect(await portfolio()).toEqual({
      balance: 12.5,
      positionsValue: null,
      positionCount: null,
      positions: null,
    });
  });
});
