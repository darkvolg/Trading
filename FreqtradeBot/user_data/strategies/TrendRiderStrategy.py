"""
TrendRider v3.0.0 — Bidirectional 4h Regime Strategy (Bull Pullback Long + Bear RSI2 Fade Short)

Why v3.0.0 replaced v2.17.0:
- The v2.x 1h long-only family (trend_pullback, ema_crossover, ema50_bounce,
  macd_reversal, bb_bounce) had negative expectancy on the 3-year Bybit futures
  backtest (2024-2026, 11 pairs): -$37.81 (-7.56%), PF 0.93, MaxDD 14.96%.
  Live dry-run on Senko (Apr-Dec 2026, 535 trades) confirmed it: -$12.68 (-2.54%), PF 0.93.
- v3.0.0 moves to 4h with two regime-separated, low-parameter legs (1x leverage):
  1. LONG  `bull_ema20_pullback`: pair > 1d EMA200 & BTC > 1d SMA200,
     4h EMA20 > EMA50, ADX(14) > 20, bullish pullback candle reclaiming EMA20.
     Exit: 4h close < EMA50, ROI 10%, hard SL -7%, or 120h time exit.
  2. SHORT `bear_rsi2_fade`: pair < 1d EMA200 & pair < 4h EMA200,
     extreme dead-cat bounce exhaustion RSI(2) > 95.
     Exit: 4h close < EMA20 (mean reversion), ROI 10%, hard SL -7%, or 72h time exit.

3-year Freqtrade backtest (2024-2026, 11 pairs, $500 wallet, $25 stake, max 8 open, 1x):
- FULL (2024-2026): 1018 trades, +$60.39 (+12.08%), WR 59.1%, PF 1.13, Sharpe +0.88, MaxDD 8.73%
- 2024 (bull):       313 trades, +$22.69 ( +4.54%), WR 49.5%, PF 1.13, Sharpe +0.91, MaxDD 8.74%
- 2025 (chop):       379 trades, +$12.12 ( +2.42%), WR 59.4%, PF 1.07, Sharpe +0.53, MaxDD 8.76%
- 2026 (bear/live):  327 trades, +$28.19 ( +5.64%), WR 66.7%, PF 1.23, Sharpe +1.40, MaxDD 6.20%
(All 3 annual windows profitable; XRP/SUI excluded from backtest due to missing Bybit leverage tiers.)
"""

from datetime import datetime
import logging

import talib.abstract as ta
from freqtrade.strategy import IStrategy, merge_informative_pair
from pandas import DataFrame

logger = logging.getLogger(__name__)


class TrendRiderStrategy(IStrategy):
    INTERFACE_VERSION = 3

    # --- ROI & Risk ---
    minimal_roi = {
        "0": 0.10,
    }
    stoploss = -0.07
    use_custom_stoploss = False
    trailing_stop = False

    # --- General ---
    timeframe = "4h"
    startup_candle_count = 210
    process_only_new_candles = True
    can_short = True
    use_exit_signal = True
    exit_profit_only = False
    position_adjustment_enable = False

    # --- Protections ---
    protections = [
        {
            "method": "CooldownPeriod",
            "stop_duration_candles": 2,
        },
        {
            "method": "MaxDrawdown",
            "lookback_period_candles": 120,
            "max_allowed_drawdown": 0.12,
            "stop_duration_candles": 18,
            "trade_limit": 5,
        },
    ]

    # --- Leverage: 1x (conservative, no liquidation spiral) ---
    leverage_value = 1

    def leverage(self, pair: str, current_time, current_rate: float,
                 proposed_leverage: float, max_leverage: float, entry_tag: str,
                 side: str, **kwargs) -> float:
        return 1

    def informative_pairs(self):
        pairs = self.dp.current_whitelist() if self.dp else []
        informative = [(pair, "1d") for pair in pairs]
        informative.append(("BTC/USDT:USDT", "1d"))
        return informative

    def populate_indicators(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        dataframe["ema20"] = ta.EMA(dataframe, timeperiod=20)
        dataframe["ema50"] = ta.EMA(dataframe, timeperiod=50)
        dataframe["ema200"] = ta.EMA(dataframe, timeperiod=200)
        dataframe["rsi2"] = ta.RSI(dataframe, timeperiod=2)
        dataframe["rsi14"] = ta.RSI(dataframe, timeperiod=14)
        dataframe["adx14"] = ta.ADX(dataframe, timeperiod=14)
        dataframe["atr"] = ta.ATR(dataframe, timeperiod=14)

        if self.dp:
            df_1d = self.dp.get_pair_dataframe(pair=metadata["pair"], timeframe="1d")
            if len(df_1d) > 0:
                df_1d["ema200"] = ta.EMA(df_1d, timeperiod=200)
                dataframe = merge_informative_pair(
                    dataframe,
                    df_1d[["date", "close", "ema200"]],
                    self.timeframe,
                    "1d",
                    ffill=True,
                )
            else:
                logger.warning(f"1d dataframe empty for {metadata['pair']} — macro filter inactive")
                dataframe["close_1d"] = dataframe["close"]
                dataframe["ema200_1d"] = dataframe["ema200"]

            df_btc = self.dp.get_pair_dataframe(pair="BTC/USDT:USDT", timeframe="1d")
            if len(df_btc) > 0:
                df_btc["btc_sma200"] = ta.SMA(df_btc, timeperiod=200)
                df_btc["btc_close"] = df_btc["close"]
                dataframe = merge_informative_pair(
                    dataframe,
                    df_btc[["date", "btc_close", "btc_sma200"]],
                    self.timeframe,
                    "1d",
                    ffill=True,
                )
            else:
                logger.warning("BTC/USDT:USDT 1d dataframe empty — bull macro gate inactive")
                dataframe["btc_close_1d"] = 0
                dataframe["btc_sma200_1d"] = 0
        else:
            dataframe["close_1d"] = dataframe["close"]
            dataframe["ema200_1d"] = dataframe["ema200"]
            dataframe["btc_close_1d"] = 1
            dataframe["btc_sma200_1d"] = 0

        for col, default in [
            ("close_1d", dataframe["close"]),
            ("ema200_1d", dataframe["ema200"]),
            ("btc_close_1d", 0),
            ("btc_sma200_1d", 0),
        ]:
            if col not in dataframe.columns:
                dataframe[col] = default

        return dataframe

    def populate_entry_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        # LONG: Bull-macro pullback to rising EMA20
        long_cond = (
            (dataframe["close_1d"] > dataframe["ema200_1d"])
            & (dataframe["btc_close_1d"] > dataframe["btc_sma200_1d"])
            & (dataframe["low"] <= dataframe["ema20"] * 1.005)
            & (dataframe["close"] > dataframe["ema20"])
            & (dataframe["close"] > dataframe["open"])
            & (dataframe["ema20"] > dataframe["ema50"])
            & (dataframe["adx14"] > 20)
            & (dataframe["volume"] > 0)
        )
        dataframe.loc[long_cond, ["enter_long", "enter_tag"]] = (1, "bull_ema20_pullback")

        # SHORT: Extreme dead-cat bounce fade (RSI(2) > 95) in macro + 4h bear regime
        short_cond = (
            (dataframe["rsi2"] > 95)
            & (dataframe["close"] < dataframe["ema200"])
            & (dataframe["close_1d"] < dataframe["ema200_1d"])
            & (dataframe["volume"] > 0)
        )
        dataframe.loc[short_cond, ["enter_short", "enter_tag"]] = (1, "bear_rsi2_fade")

        return dataframe

    def populate_exit_trend(self, dataframe: DataFrame, metadata: dict) -> DataFrame:
        long_exit = dataframe["close"] < dataframe["ema50"]
        short_exit = dataframe["close"] < dataframe["ema20"]
        dataframe.loc[long_exit, "exit_long"] = 1
        dataframe.loc[short_exit, "exit_short"] = 1
        # Freqtrade shares a single exit_tag column; label by dominant regime when both fire.
        dataframe.loc[short_exit, "exit_tag"] = "reverted_ema20"
        dataframe.loc[long_exit & (dataframe["ema20"] > dataframe["ema50"]), "exit_tag"] = "below_ema50"
        dataframe.loc[long_exit & ~short_exit, "exit_tag"] = "below_ema50"

        return dataframe

    def custom_exit(self, pair: str, trade, current_time: datetime,
                    current_rate: float, current_profit: float, **kwargs):
        hours = (current_time - trade.open_date_utc).total_seconds() / 3600
        if trade.is_short and hours >= 72:
            return "time_exit_short_72h"
        if (not trade.is_short) and hours >= 120:
            return "time_exit_long_120h"
        return None

    def confirm_trade_entry(self, pair: str, order_type: str, amount: float, rate: float,
                            time_in_force: str, current_time: datetime, entry_tag: str | None,
                            side: str, **kwargs) -> bool:
        is_short = side == "short"
        sl_price = rate * (1 - self.stoploss) if is_short else rate * (1 + self.stoploss)
        tp_price = rate * 0.90 if is_short else rate * 1.10

        reasons = {
            "bull_ema20_pullback": "Bull macro (1d > EMA200 & BTC > SMA200), 4h pullback reclaiming EMA20",
            "bear_rsi2_fade": "Bear regime (1d & 4h < EMA200), extreme bounce RSI(2) > 95 mean-reversion short",
        }
        reason = reasons.get(entry_tag, entry_tag or "Signal")

        if self.dp:
            try:
                dataframe, _ = self.dp.get_analyzed_dataframe(pair, self.timeframe)
                last = dataframe.iloc[-1] if len(dataframe) > 0 else {}
            except Exception:
                last = {}
            rsi2 = last.get("rsi2", 0)
            adx14 = last.get("adx14", 0)
            msg = (
                f"*TRENDRIDER v3.0 SIGNAL*\n"
                f"{'=' * 28}\n"
                f"*{pair}* | *{side.upper()}* | {self.leverage_value}x\n"
                f"{'=' * 28}\n\n"
                f"*Entry:* `{rate:.4f}` USDT\n"
                f"*Stop Loss:* `{sl_price:.4f}` ({self.stoploss * 100:+.1f}%)\n"
                f"*ROI Target:* `{tp_price:.4f}` (+10.0%)\n"
                f"*Indicators:* RSI(2): {rsi2:.1f} | ADX(14): {adx14:.1f}\n\n"
                f"*Why:* {reason}\n"
                f"{'=' * 28}\n"
                f"_TrendRider v3.0_"
            )
            try:
                self.dp.send_msg(msg, always_send=True)
            except Exception as exc:
                logger.warning(f"Failed to send entry Telegram msg: {exc}")

        return True

    def confirm_trade_exit(self, pair: str, trade, order_type: str, amount: float,
                           rate: float, time_in_force: str, exit_reason: str,
                           current_time: datetime, **kwargs) -> bool:
        direction = -1 if trade.is_short else 1
        profit_pct = direction * ((rate - trade.open_rate) / trade.open_rate) * 100 * trade.leverage
        duration_hours = (current_time - trade.open_date_utc).total_seconds() / 3600
        dur_str = f"{duration_hours:.1f}h" if duration_hours < 24 else f"{duration_hours / 24:.1f}d"
        result_line = f"+{profit_pct:.2f}%" if profit_pct > 0 else f"{profit_pct:.2f}%"

        if self.dp:
            msg = (
                f"*TRADE CLOSED* {'WIN' if profit_pct > 0 else 'LOSS'}\n"
                f"{'=' * 25}\n"
                f"*{pair}* | {'SHORT' if trade.is_short else 'LONG'} | {trade.leverage}x\n"
                f"{'=' * 25}\n\n"
                f"*Entry:* `{trade.open_rate:.4f}`\n"
                f"*Exit:* `{rate:.4f}`\n"
                f"*Result:* *{result_line}*\n"
                f"*Duration:* {dur_str}\n"
                f"*Reason:* {exit_reason}\n"
                f"{'=' * 25}\n"
                f"_TrendRider v3.0_"
            )
            try:
                self.dp.send_msg(msg, always_send=True)
            except Exception as exc:
                logger.warning(f"Failed to send exit Telegram msg: {exc}")

        return True
