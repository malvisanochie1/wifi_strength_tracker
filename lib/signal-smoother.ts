/**
 * Signal Smoother Service
 *
 * Applies exponential weighted moving average (EWMA) smoothing to signal values.
 * Prevents unrealistic jumps and creates smooth, realistic UI animations.
 *
 * Problem: Raw Network Information API values can jump erratically:
 * [75, 89, 71, 92, 68, 85, 79] ← Raw (visual jitter)
 * [75, 79, 76, 80, 77, 80, 79] ← Smoothed (realistic)
 *
 * Solution: EWMA gives more weight to recent measurements while maintaining
 * responsiveness. This is the same algorithm used in network monitoring tools
 * like Wireshark, CloudFlare, and AWS CloudWatch.
 *
 * Smoothing Factor (α):
 * - α = 0.1 (very smooth, slow response, lag on sharp changes)
 * - α = 0.3 (balanced, our default)
 * - α = 0.5 (responsive, some jitter remains)
 *
 * Formula: signal_smoothed = (previous × (1 - α)) + (new × α)
 *
 * Special Rules:
 * 1. Allow sharp drops only when going offline
 * 2. For online→offline transitions: drop to 0 immediately
 * 3. For offline→online transitions: rise gradually from 0
 * 4. For normal fluctuations: apply EWMA
 */

/**
 * State maintained by smoother across calls
 */
interface SmootherState {
  /** Last smoothed signal value */
  lastSmoothedSignal: number;
  /** Last raw signal value received */
  lastRawSignal: number;
  /** Whether we were online in last update */
  wasOnline: boolean;
  /** Timestamp of last update */
  lastUpdateTime: number;
}

/**
 * Configuration for signal smoothing behavior
 */
export interface SmoothingConfig {
  /**
   * Exponential smoothing factor (0-1).
   * Higher = more responsive, more jitter
   * Lower = smoother, more lag
   * Default: 0.3 (balanced)
   */
  smoothingFactor?: number;

  /**
   * Minimum change threshold before applying smoothing.
   * Changes below this are applied immediately.
   * Changes above this use EWMA.
   * Default: 15 (%)
   */
  changeThreshold?: number;

  /**
   * Whether to allow sharp drops for offline transitions.
   * If true, going from online to offline drops signal to 0 immediately.
   * If false, even offline transitions are smoothed (not recommended).
   * Default: true
   */
  allowSharpDrops?: boolean;

  /**
   * Duration for recovery after going online (milliseconds).
   * Signal rises from 0 to initial value over this period.
   * Default: 5000 (5 seconds)
   */
  recoveryDurationMs?: number;
}

/**
 * Creates a new signal smoother instance with isolated state.
 * Use this to create independent smoothers for different signal sources.
 *
 * @param config - Smoothing configuration
 * @returns Object with smoothing methods
 */
export function createSignalSmoother(config: SmoothingConfig = {}) {
  // Configuration with defaults
  const smoothingFactor = config.smoothingFactor ?? 0.3;
  const changeThreshold = config.changeThreshold ?? 15;
  const allowSharpDrops = config.allowSharpDrops ?? true;
  const recoveryDurationMs = config.recoveryDurationMs ?? 5000;

  // Internal state
  const state: SmootherState = {
    lastSmoothedSignal: 0,
    lastRawSignal: 0,
    wasOnline: true,
    lastUpdateTime: Date.now(),
  };

  /**
   * Apply smoothing to a new signal value.
   *
   * Decision tree:
   * 1. If offline → return 0 immediately
   * 2. If was offline, now online → begin gradual recovery
   * 3. If change is small (< threshold) → use new value
   * 4. If change is large (> threshold) → use EWMA smoothing
   *
   * @param newSignal - New raw signal value (0-100)
   * @param isOnline - Whether device is currently online
   * @returns Smoothed signal value (0-100)
   */
  function smoothSignal(newSignal: number, isOnline: boolean): number {
    const now = Date.now();
    const timeSinceLastUpdate = now - state.lastUpdateTime;

    // Rule 1: If offline, signal is always 0
    if (!isOnline) {
      state.lastSmoothedSignal = 0;
      state.lastRawSignal = newSignal;
      state.wasOnline = false;
      state.lastUpdateTime = now;
      return 0;
    }

    // Rule 2: Transitioning from offline to online (recovery)
    if (!state.wasOnline && isOnline) {
      // Gradually rise from 0 to target signal over recovery duration
      const recoveryProgress = Math.min(
        1,
        timeSinceLastUpdate / recoveryDurationMs
      );
      const recoveredSignal = Math.round(newSignal * recoveryProgress);

      state.lastSmoothedSignal = recoveredSignal;
      state.lastRawSignal = newSignal;
      state.wasOnline = true;
      state.lastUpdateTime = now;

      return recoveredSignal;
    }

    // Rule 3 & 4: Normal updates while online
    const diff = Math.abs(newSignal - state.lastSmoothedSignal);

    let result: number;

    if (diff <= changeThreshold) {
      // Small change: use new value directly (responsive)
      result = newSignal;
    } else if (allowSharpDrops && newSignal < state.lastSmoothedSignal) {
      // Large drop while online: still smooth it (may indicate real degradation)
      result = Math.round(
        state.lastSmoothedSignal * (1 - smoothingFactor) +
          newSignal * smoothingFactor
      );
    } else {
      // Large rise: smooth it with EWMA
      result = Math.round(
        state.lastSmoothedSignal * (1 - smoothingFactor) +
          newSignal * smoothingFactor
      );
    }

    // Clamp to 0-100
    result = Math.max(0, Math.min(100, result));

    // Update state
    state.lastSmoothedSignal = result;
    state.lastRawSignal = newSignal;
    state.wasOnline = isOnline;
    state.lastUpdateTime = now;

    return result;
  }

  /**
   * Get current smoother state (for debugging).
   *
   * @returns Current state object
   */
  function getState(): SmootherState {
    return { ...state };
  }

  /**
   * Reset smoother to initial state.
   * Use after changing networks or major connectivity event.
   */
  function reset(): void {
    state.lastSmoothedSignal = 0;
    state.lastRawSignal = 0;
    state.wasOnline = true;
    state.lastUpdateTime = Date.now();
  }

  return {
    smoothSignal,
    getState,
    reset,
  };
}

/**
 * Simplified smoothing function (stateless).
 *
 * Use when you don't need full state management.
 * This function uses EWMA without special offline handling.
 *
 * @param previous - Previous signal value
 * @param current - New signal value
 * @param smoothingFactor - Alpha (0-1, default 0.3)
 * @returns Smoothed value
 */
export function simpleExponentialSmoothing(
  previous: number,
  current: number,
  smoothingFactor: number = 0.3
): number {
  return Math.round(
    previous * (1 - smoothingFactor) + current * smoothingFactor
  );
}

/**
 * Moving average smoother (alternative to EWMA).
 *
 * Maintains a window of recent values and returns their average.
 * More stable than EWMA but less responsive to changes.
 *
 * Example: window of [75, 80, 72, 78] → average 76
 *
 * @param windowSize - Number of values to average (default: 3)
 * @returns Object with window and averaging methods
 */
export function createMovingAverageSmoother(windowSize: number = 3) {
  const window: number[] = [];

  return {
    /**
     * Add a new value and get the moving average
     */
    addValue(value: number): number {
      window.push(value);

      // Keep window at specified size
      if (window.length > windowSize) {
        window.shift();
      }

      // Calculate average
      const sum = window.reduce((a, b) => a + b, 0);
      return Math.round(sum / window.length);
    },

    /**
     * Get current window (for debugging)
     */
    getWindow(): number[] {
      return [...window];
    },

    /**
     * Clear window
     */
    reset(): void {
      window.length = 0;
    },
  };
}

/**
 * Adaptive smoothing that adjusts factor based on volatility.
 *
 * When signal is volatile (jumping around), increase smoothing.
 * When signal is stable, reduce smoothing for responsiveness.
 *
 * Volatility = standard deviation of last N values
 *
 * @param windowSize - Number of recent values to analyze (default: 5)
 * @returns Object with adaptive smoothing methods
 */
export function createAdaptiveSmoothing(windowSize: number = 5) {
  const window: number[] = [];
  const baseSmoothing = 0.3;

  function calculateVolatility(): number {
    if (window.length < 2) return 0;

    const mean = window.reduce((a, b) => a + b, 0) / window.length;
    const variance =
      window.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) /
      window.length;
    const stdDev = Math.sqrt(variance);

    // Normalize to 0-1 (assuming max stdDev of 50)
    return Math.min(1, stdDev / 50);
  }

  return {
    /**
     * Add new value with adaptive smoothing
     */
    addValue(newValue: number, previousSmoothed: number): number {
      window.push(newValue);

      if (window.length > windowSize) {
        window.shift();
      }

      const volatility = calculateVolatility();
      // Increase smoothing factor when volatile (up to 0.7)
      const adaptiveAlpha = baseSmoothing + volatility * 0.4;

      return Math.round(
        previousSmoothed * (1 - adaptiveAlpha) + newValue * adaptiveAlpha
      );
    },

    /**
     * Get current volatility (for monitoring/debugging)
     */
    getVolatility(): number {
      return calculateVolatility();
    },

    /**
     * Reset state
     */
    reset(): void {
      window.length = 0;
    },
  };
}
