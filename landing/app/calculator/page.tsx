import type { Metadata } from "next";
import { PositionCalculator } from "@/components/sections/PositionCalculator";

export const metadata: Metadata = {
  title: "Crypto Futures Position Size & Risk Calculator (Free 2026) | TrendRider",
  description:
    "Free crypto futures position size calculator for Bybit, Binance, and OKX. Compute exact order size, isolated margin, round-trip fees, risk-reward ratio, and liquidation price.",
  alternates: {
    canonical: "https://trendrider.net/calculator",
  },
};

export default function CalculatorPage() {
  return (
    <main className="min-h-screen bg-[#0a0a0f] text-slate-100">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: "TrendRider Crypto Futures Position Size Calculator",
            url: "https://trendrider.net/calculator",
            applicationCategory: "FinanceApplication",
            operatingSystem: "Any",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          }),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "FAQPage",
            mainEntity: [
              {
                "@type": "Question",
                name: "How do I calculate position size for crypto futures?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Divide your dollar risk (Account Balance x Risk %) by the sum of your stop-loss distance (%) and round-trip trading fees (%). This guarantees your total loss at stop-loss stays at your chosen risk limit.",
                },
              },
              {
                "@type": "Question",
                name: "What are Bybit perpetual futures fees?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Standard non-VIP Bybit USDT perpetual fees are 0.055% for taker orders and 0.02% for maker orders per side. Round-trip taker fees are 0.11% of notional position size.",
                },
              },
              {
                "@type": "Question",
                name: "How much should I risk per trade?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Most systematic crypto traders risk 0.5% to 2% of total equity per trade. Lower risk keeps losing streaks survivable and prevents emotional decisions.",
                },
              },
              {
                "@type": "Question",
                name: "Does higher leverage increase my risk at the stop-loss?",
                acceptedAnswer: {
                  "@type": "Answer",
                  text: "Leverage reduces required margin, not the dollar loss if your position size is calculated from your stop-loss. However, very high leverage moves your liquidation price closer and can liquidate you before the stop-loss fills on sharp wicks.",
                },
              },
            ],
          }),
        }}
      />

      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <header className="mb-8">
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <a href="/" className="text-slate-400 hover:text-white transition-colors">
              &larr; trendrider.net
            </a>
            <div className="flex items-center gap-4">
              <a href="/live" className="text-cyan-400 hover:text-cyan-300">
                Live Bot
              </a>
              <a href="/blog" className="text-slate-400 hover:text-white">
                Blog
              </a>
            </div>
          </div>

          <h1 className="mt-5 text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Crypto Futures Position Size Calculator
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-slate-400">
            Calculate exact USDT position size, required margin, Bybit round-trip fees, net profit at
            take-profit, and approximate isolated-margin liquidation price in seconds.
          </p>
        </header>

        <PositionCalculator />

        <section className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
            <h2 className="text-lg font-semibold text-white">Formula Used</h2>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Unlike basic calculators that ignore fees, we include both entry and exit fees so your
              real loss when the stop-loss hits matches your planned risk:
            </p>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-cyan-300">
{`Risk ($) = Balance * (Risk % / 100)
Position (USDT) = Risk ($) / (SL Distance % + Round-Trip Fee %)
Margin (USDT) = Position (USDT) / Leverage`}
            </pre>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
            <h2 className="text-lg font-semibold text-white">Related Risk Guides</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li>
                <a
                  href="/blog/position-sizing-and-risk-per-trade"
                  className="text-cyan-400 hover:text-cyan-300"
                >
                  Position Sizing and Risk per Trade Guide &rarr;
                </a>
              </li>
              <li>
                <a
                  href="/blog/stop-loss-strategies-crypto-trading-2026"
                  className="text-cyan-400 hover:text-cyan-300"
                >
                  Stop-Loss Strategies for Crypto Trading (2026) &rarr;
                </a>
              </li>
              <li>
                <a
                  href="/blog/crypto-trading-bot-profitability-real-numbers-2026"
                  className="text-cyan-400 hover:text-cyan-300"
                >
                  Crypto Trading Bot Profitability: Real Numbers &rarr;
                </a>
              </li>
            </ul>
          </div>
        </section>
      </div>
    </main>
  );
}
