"use client";

import { usePathname } from "next/navigation";
import { bybitRef } from "@/lib/constants";

const POPULAR_GUIDES = [
  {
    href: "/blog/freqtrade-vs-hummingbot-vs-ccxt-2026",
    title: "Freqtrade vs Hummingbot vs CCXT (2026)",
    tag: "Frameworks",
  },
  {
    href: "/blog/freqtrade-setup-tutorial-beginners-2026",
    title: "Freqtrade Setup Tutorial for Beginners",
    tag: "Tutorial",
  },
  {
    href: "/blog/crypto-trading-bot-profitability-real-numbers-2026",
    title: "Crypto Trading Bot Profitability: Real Numbers",
    tag: "Results",
  },
  {
    href: "/blog/position-sizing-and-risk-per-trade",
    title: "Position Sizing and Risk per Trade",
    tag: "Risk",
  },
  {
    href: "/blog/stop-loss-strategies-crypto-trading-2026",
    title: "Stop-Loss Strategies for Crypto Trading",
    tag: "Risk",
  },
  {
    href: "/blog/how-to-backtest-crypto-trading-strategy-2026",
    title: "How to Backtest a Crypto Strategy Properly",
    tag: "Backtesting",
  },
  {
    href: "/blog/how-to-avoid-overfitting-crypto-trading",
    title: "How to Avoid Overfitting in Crypto Bots",
    tag: "Quant",
  },
  {
    href: "/blog/best-crypto-trading-strategies-2026",
    title: "Best Crypto Trading Strategies in 2026",
    tag: "Strategies",
  },
];

export function BlogFooterCta() {
  const pathname = usePathname() || "";
  const normalized = pathname.replace(/\/+$/, "");

  // Only render on individual article pages, not the /blog index
  if (normalized === "" || normalized === "/blog") {
    return null;
  }

  const related = POPULAR_GUIDES.filter((g) => g.href !== normalized).slice(0, 6);

  return (
    <section className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
      {/* Bybit affiliate + live bot card */}
      <div className="rounded-xl border border-[#F7A600]/30 bg-gradient-to-br from-[#F7A600]/10 via-slate-900/90 to-slate-950 p-6 sm:p-7">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#F7A600]">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            <path d="M14.4 6.2v8.48h-1.79V6.2zM4.92 17.8V9.32h3.6c1.87 0 2.9 1.05 2.9 2.4 0 .87-.41 1.49-.94 1.83.74.34 1.27.97 1.27 2.05 0 1.49-1.05 2.2-2.92 2.2zm1.79-7.04v1.86h1.65c.74 0 1.27-.34 1.27-.94s-.53-.92-1.27-.92zm0 5.6h1.79c.94 0 1.47-.34 1.47-.97s-.53-.95-1.47-.95H6.71zm9.71-7.04h1.79v6.86h3.79v1.62h-5.58z" />
          </svg>
          <span>Live on Bybit USDT Perpetuals</span>
        </div>
        <h2 className="mt-2 text-xl sm:text-2xl font-bold text-white">
          See These Strategies Running Live — No Cherry-Picking
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          TrendRider v3.0 runs 24/7 on Bybit USDT-perp futures (4h bidirectional regime strategy, 1x
          leverage, paper-trading first). Check every win and loss on the public dashboard, size your
          own trades with our free calculator, or open a Bybit account with testnet access.
        </p>

        <div className="mt-5 flex flex-wrap gap-3">
          <a
            href={bybitRef("blog_article_cta")}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="inline-flex items-center justify-center rounded-lg bg-[#F7A600] px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-[#ffbe3b] transition-colors"
          >
            Trade on Bybit (Partner Link) &rarr;
          </a>
          <a
            href="/live"
            className="inline-flex items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-sm font-medium text-cyan-300 hover:bg-cyan-500/20 transition-colors"
          >
            Live Bot Dashboard
          </a>
          <a
            href="/calculator"
            className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
          >
            Position Size Calculator
          </a>
        </div>

        <p className="mt-3 text-[11px] text-slate-500">
          Partner link disclosure: if you sign up on Bybit via this link, we may earn a small referral
          commission at no extra cost to you. Not financial advice — crypto futures carry risk of loss.
        </p>
      </div>

      {/* Internal links for SEO and reader retention */}
      <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/50 p-6">
        <div className="flex items-center justify-between gap-2 mb-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Popular Crypto Trading Guides
          </h3>
          <a href="/blog" className="text-xs text-cyan-400 hover:text-cyan-300">
            All guides &rarr;
          </a>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {related.map((guide) => (
            <a
              key={guide.href}
              href={guide.href}
              className="group rounded-lg border border-slate-800/80 bg-slate-950/70 px-4 py-3 hover:border-cyan-500/40 transition-colors"
            >
              <span className="text-[11px] uppercase tracking-wider text-cyan-400/80">
                {guide.tag}
              </span>
              <div className="mt-0.5 text-sm font-medium text-slate-200 group-hover:text-white">
                {guide.title}
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}
