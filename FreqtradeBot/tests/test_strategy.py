"""Tests for TrendRiderStrategy v3.0.0 — bidirectional 4h regime strategy."""

import sys
import types
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import MagicMock

import numpy as np
import pandas as pd
import pytest


def _make_freqtrade_stubs():
    ft = types.ModuleType("freqtrade")
    sys.modules.setdefault("freqtrade", ft)

    ft_strategy = types.ModuleType("freqtrade.strategy")

    class IStrategy:
        INTERFACE_VERSION = 3
        config: dict = {}
        dp = None

        def __init__(self, config: dict):
            self.config = config

    def merge_informative_pair(df, df_info, timeframe, info_tf, ffill=True):
        return df

    ft_strategy.IStrategy = IStrategy
    ft_strategy.merge_informative_pair = merge_informative_pair
    sys.modules.setdefault("freqtrade.strategy", ft_strategy)


_make_freqtrade_stubs()

STRATEGIES_DIR = str(Path(__file__).resolve().parent.parent / "user_data" / "strategies")
if STRATEGIES_DIR not in sys.path:
    sys.path.insert(0, STRATEGIES_DIR)

from TrendRiderStrategy import TrendRiderStrategy  # noqa: E402


def _make_ohlcv(n: int = 250) -> pd.DataFrame:
    rng = np.random.default_rng(42)
    close = 100.0 + np.cumsum(rng.normal(0, 0.8, n))
    high = close + np.abs(rng.normal(0, 0.5, n))
    low = close - np.abs(rng.normal(0, 0.5, n))
    open_ = close - rng.normal(0, 0.3, n)
    volume = np.abs(rng.normal(1000, 200, n)) + 200
    dates = pd.date_range("2026-01-01", periods=n, freq="4h", tz="UTC")
    return pd.DataFrame({
        "date": dates,
        "open": open_,
        "high": high,
        "low": low,
        "close": close,
        "volume": volume,
    })


def _make_strategy() -> TrendRiderStrategy:
    strat = TrendRiderStrategy({})
    strat.dp = None
    return strat


def _make_trade(open_rate: float = 100.0, is_short: bool = False, hours_ago: float = 10.0):
    t = MagicMock()
    t.open_rate = open_rate
    t.is_short = is_short
    t.leverage = 1.0
    t.open_date_utc = datetime(2026, 6, 1, 0, 0, tzinfo=timezone.utc)
    now = t.open_date_utc + timedelta(hours=hours_ago)
    return t, now


class TestStrategyConstants:
    def test_interface_version(self):
        strat = _make_strategy()
        assert strat.INTERFACE_VERSION == 3

    def test_timeframe_is_4h(self):
        strat = _make_strategy()
        assert strat.timeframe == "4h"

    def test_can_short_enabled(self):
        strat = _make_strategy()
        assert strat.can_short is True

    def test_stoploss_and_roi(self):
        strat = _make_strategy()
        assert strat.stoploss == -0.07
        assert strat.minimal_roi == {"0": 0.10}
        assert strat.trailing_stop is False

    def test_leverage_is_1x(self):
        strat = _make_strategy()
        assert strat.leverage_value == 1
        assert strat.leverage("ETH/USDT:USDT", datetime.now(timezone.utc), 3000.0, 1.0, 50.0, "bull_ema20_pullback", "long") == 1


class TestInformativePairs:
    def test_returns_btc_1d_when_no_dp(self):
        strat = _make_strategy()
        assert strat.informative_pairs() == [("BTC/USDT:USDT", "1d")]

    def test_includes_1d_for_whitelist_and_btc(self):
        strat = _make_strategy()
        strat.dp = MagicMock()
        strat.dp.current_whitelist.return_value = ["ETH/USDT:USDT", "SOL/USDT:USDT"]
        pairs = strat.informative_pairs()
        assert ("ETH/USDT:USDT", "1d") in pairs
        assert ("SOL/USDT:USDT", "1d") in pairs
        assert ("BTC/USDT:USDT", "1d") in pairs


class TestPopulateIndicators:
    def test_required_indicators_present(self):
        strat = _make_strategy()
        df = strat.populate_indicators(_make_ohlcv(), {"pair": "ETH/USDT:USDT"})
        for col in ("ema20", "ema50", "ema200", "rsi2", "rsi14", "adx14", "atr",
                    "close_1d", "ema200_1d", "btc_close_1d", "btc_sma200_1d"):
            assert col in df.columns, f"Missing {col}"

    def test_rsi2_bounds(self):
        strat = _make_strategy()
        df = strat.populate_indicators(_make_ohlcv(), {"pair": "ETH/USDT:USDT"})
        valid = df["rsi2"].dropna()
        assert (valid >= 0).all() and (valid <= 100).all()


class TestPopulateEntryTrend:
    def _base_df(self, n: int = 10) -> pd.DataFrame:
        return pd.DataFrame({
            "open": [100.0] * n,
            "high": [102.0] * n,
            "low": [99.0] * n,
            "close": [101.0] * n,
            "volume": [1000.0] * n,
            "ema20": [100.0] * n,
            "ema50": [98.0] * n,
            "ema200": [90.0] * n,
            "rsi2": [50.0] * n,
            "adx14": [25.0] * n,
            "close_1d": [105.0] * n,
            "ema200_1d": [95.0] * n,
            "btc_close_1d": [90000.0] * n,
            "btc_sma200_1d": [80000.0] * n,
        })

    def test_bull_long_fires_when_conditions_met(self):
        strat = _make_strategy()
        df = self._base_df()
        out = strat.populate_entry_trend(df, {"pair": "ETH/USDT:USDT"})
        assert (out["enter_long"] == 1).all()
        assert (out["enter_tag"] == "bull_ema20_pullback").all()

    def test_bull_long_blocked_when_btc_below_sma200(self):
        strat = _make_strategy()
        df = self._base_df()
        df["btc_close_1d"] = 70000.0
        out = strat.populate_entry_trend(df, {"pair": "ETH/USDT:USDT"})
        assert "enter_long" not in out.columns or (out["enter_long"].fillna(0) == 0).all()

    def test_bear_short_fires_on_extreme_rsi2_in_bear(self):
        strat = _make_strategy()
        df = self._base_df()
        df["close"] = 85.0
        df["ema200"] = 95.0
        df["close_1d"] = 85.0
        df["ema200_1d"] = 100.0
        df["rsi2"] = 97.0
        out = strat.populate_entry_trend(df, {"pair": "ETH/USDT:USDT"})
        assert (out["enter_short"] == 1).all()
        assert (out["enter_tag"] == "bear_rsi2_fade").all()

    def test_bear_short_blocked_in_1d_bull(self):
        strat = _make_strategy()
        df = self._base_df()
        df["close"] = 85.0
        df["ema200"] = 95.0
        df["close_1d"] = 105.0
        df["ema200_1d"] = 100.0
        df["rsi2"] = 97.0
        out = strat.populate_entry_trend(df, {"pair": "ETH/USDT:USDT"})
        assert "enter_short" not in out.columns or (out["enter_short"].fillna(0) == 0).all()

    def test_bear_short_blocked_below_rsi95(self):
        strat = _make_strategy()
        df = self._base_df()
        df["close"] = 85.0
        df["ema200"] = 95.0
        df["close_1d"] = 85.0
        df["ema200_1d"] = 100.0
        df["rsi2"] = 92.0
        out = strat.populate_entry_trend(df, {"pair": "ETH/USDT:USDT"})
        assert "enter_short" not in out.columns or (out["enter_short"].fillna(0) == 0).all()


class TestPopulateExitTrend:
    def test_long_exit_below_ema50(self):
        strat = _make_strategy()
        df = pd.DataFrame({"close": [95.0, 105.0], "ema50": [100.0, 100.0], "ema20": [102.0, 102.0]})
        out = strat.populate_exit_trend(df, {"pair": "ETH/USDT:USDT"})
        assert out.loc[0, "exit_long"] == 1
        assert out.loc[0, "exit_tag"] == "below_ema50"
        assert pd.isna(out.loc[1, "exit_long"]) or out.loc[1, "exit_long"] == 0

    def test_short_exit_below_ema20(self):
        strat = _make_strategy()
        df = pd.DataFrame({"close": [95.0, 105.0], "ema50": [90.0, 90.0], "ema20": [100.0, 100.0]})
        out = strat.populate_exit_trend(df, {"pair": "ETH/USDT:USDT"})
        assert out.loc[0, "exit_short"] == 1
        assert out.loc[0, "exit_tag"] == "reverted_ema20"
        assert pd.isna(out.loc[1, "exit_short"]) or out.loc[1, "exit_short"] == 0


class TestCustomExit:
    def test_short_time_exit_at_72h(self):
        strat = _make_strategy()
        t, now = _make_trade(is_short=True, hours_ago=72.0)
        assert strat.custom_exit("ETH/USDT:USDT", t, now, 100.0, -0.01) == "time_exit_short_72h"

    def test_short_no_exit_before_72h(self):
        strat = _make_strategy()
        t, now = _make_trade(is_short=True, hours_ago=48.0)
        assert strat.custom_exit("ETH/USDT:USDT", t, now, 100.0, -0.01) is None

    def test_long_time_exit_at_120h(self):
        strat = _make_strategy()
        t, now = _make_trade(is_short=False, hours_ago=120.0)
        assert strat.custom_exit("ETH/USDT:USDT", t, now, 100.0, 0.01) == "time_exit_long_120h"

    def test_long_no_exit_at_96h(self):
        strat = _make_strategy()
        t, now = _make_trade(is_short=False, hours_ago=96.0)
        assert strat.custom_exit("ETH/USDT:USDT", t, now, 100.0, 0.01) is None


class TestConfirmCallbacks:
    def test_confirm_entry_long_and_short_send_msg(self):
        strat = _make_strategy()
        strat.dp = MagicMock()
        strat.dp.get_analyzed_dataframe.return_value = (
            pd.DataFrame({"rsi2": [96.0], "adx14": [24.0]}),
            datetime.now(timezone.utc),
        )
        assert strat.confirm_trade_entry(
            "ETH/USDT:USDT", "limit", 0.01, 2500.0, "GTC",
            datetime.now(timezone.utc), "bear_rsi2_fade", "short",
        ) is True
        assert strat.dp.send_msg.called
        msg = strat.dp.send_msg.call_args[0][0]
        assert "SHORT" in msg
        assert "2675.0000" in msg  # +7% stop for short

    def test_confirm_exit_short_profit_sign(self):
        strat = _make_strategy()
        strat.dp = MagicMock()
        t, now = _make_trade(open_rate=100.0, is_short=True, hours_ago=12.0)
        assert strat.confirm_trade_exit(
            "ETH/USDT:USDT", t, "limit", 1.0, 95.0, "GTC", "reverted_ema20", now,
        ) is True
        msg = strat.dp.send_msg.call_args[0][0]
        assert "WIN" in msg
        assert "+5.00%" in msg
