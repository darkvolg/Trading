"use client";

import { useMemo, useState } from "react";
import { bybitRef } from "@/lib/constants";

type Side = "long" | "short";
type FeePreset = "taker" | "maker" | "custom";

function num(v: string): number {
  const n = parseFloat(v.replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

function fmtUsd(v: number): string {
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function PositionCalculator() {
  const [side, setSide] = useState<Side>("long");
  const [balance, setBalance] = useState("500");
  const [riskPct, setRiskPct] = useState("1.5");
  const [entry, setEntry] = useState("3000");
  const [stopLoss, setStopLoss] = useState("2850");
  const [takeProfit, setTakeProfit] = useState("3300");
  const [leverage, setLeverage] = useState("1");
  const [feePreset, setFeePreset] = useState<FeePreset>("taker");
  const [customFee, setCustomFee] = useState("0.055");

  const feeRatePct = feePreset === "taker" ? 0.055 : feePreset === "maker" ? 0.02 : Math.max(0, num(customFee));

  const calc = useMemo(() => {
    const bal = num(balance);
    const rPct = num(riskPct);
    const en = num(entry);
    const sl = num(stopLoss);
    const tp = num(takeProfit);
    const lev = Math.max(1, Math.min(100, num(leverage) || 1));

    if (bal <= 0 || rPct <= 0 || en <= 0 || sl <= 0) {
      return { error: "Enter positive values for balance, risk %, entry, and stop-loss." };
    }

    const validStop = side === "long" ? sl < en : sl > en;
    if (!validStop) {
      return {
        error:
          side === "long"
            ? "For a LONG trade, stop-loss must be below entry price."
            : "For a SHORT trade, stop-loss must be above entry price.",
      };
    }

    const riskAmount = bal * (rPct / 100);
    const stopDistPct = Math.abs(en - sl) / en;
    const feeRt = (feeRatePct * 2) / 100; // open + close

    // Include round-trip fees in effective risk per unit notional so actual loss at SL ≈ riskAmount
    const positionUsd = riskAmount / (stopDistPct + feeRt);
    const units = positionUsd / en;
    const marginUsd = positionUsd / lev;
    const feesUsd = positionUsd * feeRt;
    const actualLossAtSl = positionUsd * stopDistPct + feesUsd;

    const validTp = tp > 0 && (side === "long" ? tp > en : tp < en);
    const tpDistPct = validTp ? Math.abs(tp - en) / en : 0;
    const netProfitAtTp = validTp ? positionUsd * tpDistPct - feesUsd : null;
    const rrRatio = validTp && actualLossAtSl > 0 && netProfitAtTp !== null ? netProfitAtTp / actualLossAtSl : null;

    // Approximate isolated-margin liquidation price (0.5% maintenance margin buffer)
    const mmr = 0.005;
    const liqPrice =
      side === "long" ? en * (1 - 1 / lev + mmr) : en * (1 + 1 / lev - mmr);

    const marginExceedsBalance = marginUsd > bal;
    const isSafe = rPct <= 2 && lev <= 3 && !marginExceedsBalance;
    const isCaution = !isSafe && rPct <= 5 && lev <= 10 && !marginExceedsBalance;

    return {
      error: null as string | null,
      positionUsd,
      units,
      marginUsd,
      stopDistPct: stopDistPct * 100,
      feesUsd,
      actualLossAtSl,
      netProfitAtTp,
      rrRatio,
      liqPrice: Math.max(0, liqPrice),
      marginExceedsBalance,
      riskLevel: isSafe ? "safe" : isCaution ? "caution" : "high",
      lev,
      rPct,
      bal,
    };
  }, [balance, riskPct, entry, stopLoss, takeProfit, leverage, feeRatePct, side]);

  const inputCls =
    "mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-sm text-white focus:border-cyan-400 focus:outline-none";

  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Inputs */}
        <div className="lg:col-span-3 rounded-xl border border-slate-800 bg-slate-900/70 p-5 sm:p-6 space-y-5">
          {/* Direction toggle */}
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-950 p-1 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setSide("long");
                if (num(stopLoss) >= num(entry) && num(entry) > 0) {
                  setStopLoss((num(entry) * 0.95).toFixed(2));
                  setTakeProfit((num(entry) * 1.1).toFixed(2));
                }
              }}
              className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                side === "long"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              LONG
            </button>
            <button
              type="button"
              onClick={() => {
                setSide("short");
                if (num(stopLoss) <= num(entry) && num(entry) > 0) {
                  setStopLoss((num(entry) * 1.05).toFixed(2));
                  setTakeProfit((num(entry) * 0.9).toFixed(2));
                }
              }}
              className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                side === "short"
                  ? "bg-red-500/20 text-red-300 border border-red-500/40"
                  : "text-slate-400 hover:text-slate-200 border border-transparent"
              }`}
            >
              SHORT
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Account Balance (USDT)
              </span>
              <input
                type="number"
                min="1"
                step="any"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Risk per Trade (%)
              </span>
              <input
                type="number"
                min="0.1"
                max="100"
                step="0.1"
                value={riskPct}
                onChange={(e) => setRiskPct(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Entry Price
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={entry}
                onChange={(e) => setEntry(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Stop-Loss Price
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                className={inputCls}
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Take-Profit (opt.)
              </span>
              <input
                type="number"
                min="0"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                className={inputCls}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Leverage
                </span>
                <span className="font-mono text-xs text-cyan-300">{leverage}x</span>
              </div>
              <input
                type="range"
                min="1"
                max="20"
                step="1"
                value={leverage}
                onChange={(e) => setLeverage(e.target.value)}
                className="mt-3 w-full accent-cyan-400 cursor-pointer"
              />
              <div className="mt-1 flex justify-between text-[10px] font-mono text-slate-500">
                <span>1x</span>
                <span>5x</span>
                <span>10x</span>
                <span>20x</span>
              </div>
            </label>

            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Exchange Fee (per side)
              </span>
              <div className="mt-1 flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setFeePreset("taker")}
                  className={`flex-1 rounded-md border px-2 py-2 text-[11px] font-medium cursor-pointer transition-colors ${
                    feePreset === "taker"
                      ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
                      : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Taker 0.055%
                </button>
                <button
                  type="button"
                  onClick={() => setFeePreset("maker")}
                  className={`flex-1 rounded-md border px-2 py-2 text-[11px] font-medium cursor-pointer transition-colors ${
                    feePreset === "maker"
                      ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
                      : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Maker 0.02%
                </button>
                <button
                  type="button"
                  onClick={() => setFeePreset("custom")}
                  className={`flex-1 rounded-md border px-2 py-2 text-[11px] font-medium cursor-pointer transition-colors ${
                    feePreset === "custom"
                      ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-300"
                      : "border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Custom
                </button>
              </div>
              {feePreset === "custom" && (
                <input
                  type="number"
                  min="0"
                  max="2"
                  step="0.005"
                  value={customFee}
                  onChange={(e) => setCustomFee(e.target.value)}
                  className={inputCls}
                  placeholder="0.055"
                />
              )}
            </div>
          </div>
        </div>

        {/* Results */}
        <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-slate-900 p-5 sm:p-6 flex flex-col justify-between">
          {calc.error ? (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              {calc.error}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs uppercase tracking-wider text-slate-400">
                  Recommended Position
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    calc.riskLevel === "safe"
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                      : calc.riskLevel === "caution"
                      ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                      : "bg-red-500/15 text-red-300 border border-red-500/30"
                  }`}
                >
                  {calc.riskLevel === "safe"
                    ? "Safe Risk"
                    : calc.riskLevel === "caution"
                    ? "Moderate Risk"
                    : "High Risk"}
                </span>
              </div>

              <div>
                <div className="font-mono text-3xl font-bold text-white">
                  {fmtUsd(calc.positionUsd!)}
                </div>
                <div className="mt-0.5 font-mono text-xs text-slate-400">
                  {calc.units!.toLocaleString("en-US", { maximumFractionDigits: 6 })} units · SL distance{" "}
                  {calc.stopDistPct!.toFixed(2)}%
                </div>
              </div>

              {calc.marginExceedsBalance && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                  Required margin ({fmtUsd(calc.marginUsd!)}) exceeds your account balance. Widen your stop-loss,
                  lower risk %, or raise leverage carefully.
                </div>
              )}

              <dl className="divide-y divide-slate-800 text-sm">
                <div className="flex justify-between py-2">
                  <dt className="text-slate-400">Required Margin ({calc.lev}x)</dt>
                  <dd className="font-mono text-slate-100">{fmtUsd(calc.marginUsd!)}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-400">Max Loss at SL (incl. fees)</dt>
                  <dd className="font-mono text-red-400">
                    -{fmtUsd(calc.actualLossAtSl!)} ({calc.rPct!.toFixed(1)}%)
                  </dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-400">Est. Round-Trip Fees</dt>
                  <dd className="font-mono text-slate-200">{fmtUsd(calc.feesUsd!)}</dd>
                </div>
                <div className="flex justify-between py-2">
                  <dt className="text-slate-400">Est. Liquidation Price</dt>
                  <dd className="font-mono text-amber-300">
                    {calc.liqPrice!.toLocaleString("en-US", { maximumFractionDigits: 4 })}
                  </dd>
                </div>
                {calc.netProfitAtTp != null && calc.rrRatio != null && (
                  <>
                    <div className="flex justify-between py-2">
                      <dt className="text-slate-400">Net Profit at TP</dt>
                      <dd className="font-mono text-emerald-400">+{fmtUsd(calc.netProfitAtTp)}</dd>
                    </div>
                    <div className="flex justify-between py-2">
                      <dt className="text-slate-400">Risk : Reward</dt>
                      <dd className="font-mono text-cyan-300">1 : {calc.rrRatio.toFixed(2)}</dd>
                    </div>
                  </>
                )}
              </dl>
            </div>
          )}

          <p className="mt-4 text-[11px] text-slate-500">
            Assumes Bybit USDT perpetual linear contract and isolated margin. Liquidation estimate is
            approximate (0.5% MMR buffer) — always verify on the exchange before ordering.
          </p>
        </div>
      </div>

      {/* Bybit CTA */}
      <div className="rounded-xl border border-[#F7A600]/30 bg-gradient-to-br from-[#F7A600]/10 via-slate-900 to-slate-950 p-6">
        <h2 className="text-lg font-bold text-white">Ready to Test Your Risk Plan on Bybit?</h2>
        <p className="mt-1.5 text-sm text-slate-300">
          Our open-source TrendRider v3.0 bot runs on Bybit USDT perpetuals at 1x leverage with strict $25
          position sizing. Open an account (with free testnet support) or inspect every live trade first.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href={bybitRef("calculator_cta")}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="inline-flex items-center rounded-lg bg-[#F7A600] px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-[#ffbe3b] transition-colors"
          >
            Open Bybit Account (Partner Link) &rarr;
          </a>
          <a
            href="/live"
            className="inline-flex items-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-300 hover:bg-cyan-500/20 transition-colors"
          >
            View Live Bot Stats
          </a>
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Partner link disclosure: we may earn a small referral commission at no extra cost to you.
        </p>
      </div>
    </div>
  );
}
