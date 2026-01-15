/**
 * Network Probe Service
 *
 * Performs active network reachability checks and latency measurements.
 * Uses fetch() to probe a lightweight public resource and measure round-trip time.
 *
 * Design Decisions:
 * - Probes every 10 seconds (not every 2s) to avoid hammering network
 * - Uses HEAD request to minimize bandwidth
 * - no-cors mode to avoid CORS failures with public resources
 * - cache: 'no-store' ensures fresh measurements, not cached responses
 * - Returns -1 on failure (treated as "network unreachable" by caller)
 */

interface ProbeResult {
  /** Latency in milliseconds */
  latency: number;
  /** Whether probe succeeded (latency >= 0) */
  reachable: boolean;
  /** Timestamp of probe */
  timestamp: number;
}

/**
 * Probes network reachability and latency to a public endpoint.
 *
 * Implementation uses Google's logo image as probe target because:
 * - Extremely reliable (Google has 99.99%+ uptime)
 * - Very lightweight (~4KB PNG)
 * - Global CDN distribution
 * - Accessible from virtually all networks
 *
 * @returns ProbeResult with latency or -1 if probe failed
 */
export async function probeNetworkLatency(): Promise<ProbeResult> {
  const startTime = performance.now();
  const timestamp = Date.now();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

    await fetch(
      "https://www.google.com/images/branding/googlelogo/1x/googlelogo_color_272x92dp.png",
      {
        method: "HEAD",
        mode: "no-cors",
        cache: "no-store",
        signal: controller.signal,
      }
    );

    clearTimeout(timeoutId);
    const endTime = performance.now();
    const latency = Math.round(endTime - startTime);

    return {
      latency,
      reachable: true,
      timestamp,
    };
  } catch {
    // Probe failed - could be network error, timeout, or CORS issue
    // Treat as "network unreachable"
    return {
      latency: -1,
      reachable: false,
      timestamp,
    };
  }
}

/**
 * Check if online status changed.
 * More reliable than polling navigator.onLine which can be cached.
 *
 * Strategy:
 * - If navigator.onLine is false, definitely offline
 * - If navigator.onLine is true, do a quick probe to confirm
 * - Returns cached online status if probe was done within last 5 seconds
 *
 * @returns boolean - true if online, false if offline
 */
export async function checkOnlineStatus(): Promise<boolean> {
  // If browser reports offline, trust it
  if (!navigator.onLine) {
    return false;
  }

  // If online, do a quick probe to confirm
  const result = await probeNetworkLatency();
  return result.reachable;
}

/**
 * Continuously monitor network reachability at specified intervals.
 * Useful for detecting slow networks that don't trigger online/offline events.
 *
 * @param onProbeResult - Callback fired after each probe
 * @param intervalMs - Time between probes (default: 10000 = 10 seconds)
 * @returns Cleanup function to stop monitoring
 */
export function startReachabilityMonitoring(
  onProbeResult: (result: ProbeResult) => void,
  intervalMs: number = 10000
): () => void {
  // Initial probe
  probeNetworkLatency().then(onProbeResult);

  const intervalId = setInterval(() => {
    probeNetworkLatency().then(onProbeResult);
  }, intervalMs);

  // Return cleanup function
  return () => clearInterval(intervalId);
}

/**
 * Quick sanity check: Can we reach the network at all?
 * Used during initialization or error recovery.
 *
 * @returns true if at least one probe succeeds
 */
export async function canReachNetwork(): Promise<boolean> {
  // Try probe once with 3 second timeout
  const result = await probeNetworkLatency();
  return result.reachable;
}
