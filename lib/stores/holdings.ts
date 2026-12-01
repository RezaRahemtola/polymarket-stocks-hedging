import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface TickerInfo {
  price: number;
  image: string;
}

interface HoldingsStore {
  holdings: Record<string, number>; // { GOOGL: 100, AMZN: 50 }
  // Last seen price/image, to keep listing held tickers absent from the current scan
  tickerInfo: Record<string, TickerInfo>;
  setHolding: (ticker: string, shares: number) => void;
  setTickerInfo: (info: Record<string, TickerInfo>) => void;
}

export const useHoldingsStore = create<HoldingsStore>()(
  persist(
    (set) => ({
      holdings: {},
      tickerInfo: {},
      setHolding: (ticker, shares) =>
        set((state) => ({
          holdings: { ...state.holdings, [ticker]: shares },
        })),
      setTickerInfo: (info) =>
        set((state) => ({ tickerInfo: { ...state.tickerInfo, ...info } })),
    }),
    { name: "stock-holdings" },
  ),
);
