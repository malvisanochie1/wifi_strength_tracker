/**
 * Signal Calculator Service
 *
 * Converts network performance metrics (downlink speed, latency, connection type)
 * into a 0-100 signal strength percentage using a weighted scoring algorithm.
 *
 * This module is the CORE of realistic signal estimation. It replaces the fake
 * random value generation with real mathematics that correlate measurable
 * network performance to perceived signal quality.
 *
 * The algorithm is based on established networking principles:
 * - Downlink speed is the strongest predictor of connection quality (40%)
 * - Latency (RTT) indicates network congestion and distance (35%)
 * - Connection type provides baseline quality context (25%)
 *
 * Scoring ranges:
 * 0-30%   : Critical/Very Poor (disconnection, extreme congestion)
 * 31-50%  : Weak/Poor (barely usable, expect frequent issues)
 * 51-70%  : Fair/Good (acceptable but not optimal)
 * 71-85%  : Good/Very Good (solid performance)
 * 86-100% : Excellent (optimal performance)
 */

interface NetworkMetrics {
  /** Effective downlink speed in Mbps (from Network Information API) */
  downlink: number;
  /** Round-trip time in milliseconds (from Network Information API) */
  rtt: number;
  /** Connection type (4g, 3g, 2g, slow-2g, unknown) */
  effectiveType: string;
  /** Optional: Measured latency from active probe (bypasses cached RTT) */
  probeLatency?: number;
}

interface SignalScoreBreakdown {
  /** Final calculated signal percentage (0-100) */
  overall: number;
  /** Downlink speed contribution (0-100 before weighting) */
  downlinkScore: number;
  /** RTT latency contribution (0-100 before weighting) */
  rttScore: number;
  /** Connection type bonus (added directly) */
  typeBonus: number;
  /** Raw probe latency score (0-100) if available */
  probeScore?: number;
}

/**
 * Calculate downlink speed score (0-100).
 *
 * Normalization:
 * - 0 Mbps = 0% (completely unusable)
 * - 10 Mbps = 100% (good for most purposes)
 * - 20+ Mbps = 100% (capped at maximum)
 *
 * Rationale: 10 Mbps is generally accepted as minimum for HD video streaming.
 * Anything below 1 Mbps is barely usable for web browsing.
 *
 * @param downlink - Speed in Mbps
 * @returns Score 0-100
 */
function calculateDownlinkScore(downlink: number): number {
  // Clamp to 0-100 range
  // Formula: (Mbps / 10) * 100
  return Math.min(100, Math.max(0, (downlink / 10) * 100));
}

/**
 * Calculate RTT (Round-Trip Time) score (0-100).
 *
 * Lower latency = higher score (inverted from raw RTT).
 *
 * Normalization:
 * - 0ms = 100% (LAN quality)
 * - 150ms = 50% (typical mobile 4G)
 * - 300ms = 0% (too slow, essentially disconnected)
 * - 300ms+ = 0% (capped at minimum)
 *
 * Rationale: RTT above 300ms is unusable for interactive applications.
 * 150ms is the threshold where latency becomes noticeably problematic.
 *
 * @param rtt - Latency in milliseconds
 * @returns Score 0-100
 */
function calculateRttScore(rtt: number): number {
  // Inverted formula: 100 - (RTT / 300) * 100
  return Math.max(0, Math.min(100, 100 - (rtt / 300) * 100));
}

/**
 * Calculate probe latency score (0-100).
 * Same as RTT score but for measured latency from active probe.
 *
 * @param latency - Measured latency in milliseconds
 * @returns Score 0-100, or undefined if latency < 0
 */
function calculateProbeScore(latency: number): number | undefined {
  if (latency < 0) return undefined; // Probe failed
  // Normalize to 0-500ms range (more permissive than RTT which assumes Network API value)
  return Math.max(0, Math.min(100, 100 - (latency / 500) * 100));
}

/**
 * Calculate connection type bonus.
 *
 * Different connection types have different baseline quality expectations.
 * We add points directly to the score to favor cellular/wifi over 2G.
 *
 * Bonuses:
 * - Ethernet: +25 (always best, no wireless interference)
 * - 4G: +20 (modern standard for mobile)
 * - WiFi: +15 (variable quality, subject to interference)
 * - 3G: +10 (legacy but functional)
 * - 2G: +5 (very basic)
 * - Slow-2G: 0 (essentially unusable)
 *
 * @param type - Connection type string
 * @returns Points to add (before applying weight)
 */
function calculateTypeBonus(type: string): number {
  const typeMap: Record<string, number> = {
    "4g": 20,
    "3g": 10,
    "2g": 5,
    "slow-2g": 0,
    wifi: 15,
    ethernet: 25,
    unknown: 0,
  };

  return typeMap[type.toLowerCase()] || 0;
}

/**
 * Main signal calculation function.
 *
 * Converts network metrics into a single 0-100 signal percentage.
 *
 * Algorithm:
 * 1. Calculate individual scores for downlink, RTT, and type bonus
 * 2. Apply weights: downlink(40%) + rtt(35%) + type(25%)
 * 3. Optional: Include probe latency score if available
 * 4. Clamp final result to 0-100 range
 *
 * Weight justification:
 * - Downlink (40%): Most direct indicator of usable bandwidth
 * - RTT (35%): Indicates network health and congestion
 * - Type (25%): Provides context but less important than metrics
 *
 * @param metrics - Network metrics object
 * @returns Signal percentage (0-100) and breakdown of components
 */
export function calculateSignalStrength(metrics: NetworkMetrics): {
  signal: number;
  breakdown: SignalScoreBreakdown;
} {
  const downlinkScore = calculateDownlinkScore(metrics.downlink);
  const rttScore = calculateRttScore(metrics.rtt);
  const typeBonus = calculateTypeBonus(metrics.effectiveType);

  let score = 0;

  // Weight 1: Downlink (40%)
  // Most direct correlation: faster speed = better signal
  score += downlinkScore * 0.4;

  // Weight 2: RTT (35%)
  // Lower latency = less congestion = better quality
  score += rttScore * 0.35;

  // Weight 3: Type bonus (25%)
  // Connection type context
  score += typeBonus * 0.25;

  // Optional: Probe latency (only if available and probe succeeded)
  let probeScore: number | undefined;
  if (metrics.probeLatency !== undefined && metrics.probeLatency >= 0) {
    probeScore = calculateProbeScore(metrics.probeLatency);
    // Replace RTT score with probe score if it's more pessimistic
    if (probeScore !== undefined) {
      if (probeScore < rttScore) {
        score -= rttScore * 0.35;
        score += probeScore * 0.35;
      }
    }
  }

  // Clamp to 0-100 range
  const finalSignal = Math.round(Math.max(0, Math.min(100, score)));

  return {
    signal: finalSignal,
    breakdown: {
      overall: finalSignal,
      downlinkScore,
      rttScore,
      typeBonus,
      probeScore,
    },
  };
}

/**
 * Get human-readable interpretation of signal strength.
 * Maps percentage ranges to quality descriptors.
 *
 * @param signal - Signal percentage (0-100)
 * @returns Descriptive string
 */
export function getSignalDescription(signal: number): string {
  if (signal >= 86) return "Excellent";
  if (signal >= 71) return "Good";
  if (signal >= 51) return "Fair";
  if (signal >= 31) return "Weak";
  return "Critical";
}

/**
 * Simulate a signal strength reduction due to network degradation.
 * Useful for testing without actually degrading your network.
 *
 * @param baseSignal - Original signal percentage
 * @param degradationPercent - How much to reduce (0-100)
 * @returns Degraded signal percentage
 */
export function simulateNetworkDegradation(
  baseSignal: number,
  degradationPercent: number
): number {
  const reduction = (baseSignal * degradationPercent) / 100;
  return Math.max(0, baseSignal - reduction);
}

/**
 * Simulate network recovery from degradation.
 * Gradually increases signal toward target.
 *
 * @param currentSignal - Current signal percentage
 * @param targetSignal - Target signal percentage
 * @param recoverySpeed - Speed of recovery (0-1, higher = faster)
 * @returns Improved signal percentage
 */
export function simulateNetworkRecovery(
  currentSignal: number,
  targetSignal: number,
  recoverySpeed: number = 0.2
): number {
  const diff = targetSignal - currentSignal;
  return Math.round(currentSignal + diff * recoverySpeed);
}

// Export for testing and debugging
export {
  calculateDownlinkScore,
  calculateRttScore,
  calculateProbeScore,
  calculateTypeBonus,
};
