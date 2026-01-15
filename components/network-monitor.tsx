"use client";

/**
 * Network Monitor Component
 *
 * Production-grade real-time WiFi signal tracking with realistic behavior.
 *
 * Features:
 * - Real network metrics (no fake random values)
 * - Exponential smoothing for realistic UI animations
 * - Proper offline handling (immediate drop, gradual recovery)
 * - Historical data collection (60-point window)
 * - Event-driven updates + polling fallback
 *
 * Technology Stack:
 * - Network Information API: Provides downlink, RTT, connection type
 * - Active probing: Fetch-based latency measurement every 10 seconds
 * - Smoothing: Exponential weighted moving average (EWMA)
 * - Online/Offline events: Immediate detection of connectivity loss
 */

import { useEffect, useState, useRef, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SignalIndicator } from "./SignalIndicator";
import { SignalStrengthChart } from "./signal-strength-chart";
import { Pause, Play, Trash2, Wifi, TrendingUp } from "lucide-react";
import { calculateSignalStrength } from "@/lib/signal-calculator";
import { createSignalSmoother } from "@/lib/signal-smoother";
import { probeNetworkLatency } from "@/lib/network-probe";

interface DataPoint {
  timestamp: number;
  signal: number;
}

interface NetworkInfo {
  connectionType: string;
  bandwidth?: number;
  latency?: number;
  downlink?: number;
  rtt?: number;
}

interface NetworkInformation {
  effectiveType?: "4g" | "3g" | "2g" | "slow-2g";
  downlink?: number;
  rtt?: number;
  bandwidth?: number;
  addEventListener?: (event: string, callback: () => void) => void;
  removeEventListener?: (event: string, callback: () => void) => void;
}

interface NetworkMonitorProps {
  onDataUpdate?: (data: {
    signal: number;
    networkInfo: NetworkInfo;
    historicalData: DataPoint[];
  }) => void;
}

export function NetworkMonitor({ onDataUpdate }: NetworkMonitorProps) {
  // ===== STATE =====
  const [signalStrength, setSignalStrength] = useState(75);
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo>({
    connectionType: "unknown",
  });
  const [historicalData, setHistoricalData] = useState<DataPoint[]>([]);
  const [isMonitoring, setIsMonitoring] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [isOnline, setIsOnline] = useState(true);

  // ===== REFS =====
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const connectionRef = useRef<NetworkInformation | null>(null);
  const lastProbeRef = useRef<number>(0); // Track last probe to avoid hammering
  const lastParentUpdateRef = useRef<{
    signal: number;
    historicalDataLength: number;
  } | null>(null);
  const smootherRef = useRef(
    createSignalSmoother({
      smoothingFactor: 0.3, // Balanced: responsive but smooth
      changeThreshold: 15, // Allow 15% jumps without smoothing
      allowSharpDrops: true,
      recoveryDurationMs: 5000, // Rise from 0 to target over 5 seconds
    })
  );

  /**
   * Main network data update logic.
   *
   * Execution flow:
   * 1. Check online status (if offline, signal = 0)
   * 2. Get Network Information API metrics
   * 3. Every 10s: Perform active probe for latency verification
   * 4. Calculate signal score using weighted algorithm
   * 5. Apply EWMA smoothing
   * 6. Update state and historical data
   */
  const updateNetworkData = useCallback(async () => {
    try {
      // Step 1: Check online status
      if (!navigator.onLine) {
        setIsOnline(false);
        setSignalStrength(0);
        return;
      }

      setIsOnline(true);

      // Step 2: Get Network Information API
      const connection =
        (
          navigator as Navigator & {
            connection?: NetworkInformation;
            mozConnection?: NetworkInformation;
            webkitConnection?: NetworkInformation;
          }
        ).connection ||
        (
          navigator as Navigator & {
            connection?: NetworkInformation;
            mozConnection?: NetworkInformation;
            webkitConnection?: NetworkInformation;
          }
        ).mozConnection ||
        (
          navigator as Navigator & {
            connection?: NetworkInformation;
            mozConnection?: NetworkInformation;
            webkitConnection?: NetworkInformation;
          }
        ).webkitConnection;

      if (connection) {
        connectionRef.current = connection;

        const downlink = connection.downlink || 0;
        const rtt = connection.rtt || 50;
        const effectiveType = connection.effectiveType || "unknown";

        // Step 3: Every 10 seconds, do an active probe
        let probeLatency = -1;
        const now = Date.now();
        if (now - lastProbeRef.current > 10000) {
          const probeResult = await probeNetworkLatency();
          probeLatency = probeResult.latency;
          lastProbeRef.current = now;
        }

        // Step 4: Calculate raw signal score
        const result = calculateSignalStrength({
          downlink,
          rtt,
          effectiveType,
          probeLatency: probeLatency >= 0 ? probeLatency : undefined,
        });
        const rawSignal = result.signal;

        // Step 5: Apply smoothing
        const smoothedSignal = smootherRef.current.smoothSignal(
          rawSignal,
          navigator.onLine
        );

        // Update state
        setSignalStrength(smoothedSignal);

        const newNetworkInfo: NetworkInfo = {
          connectionType: effectiveType,
          downlink,
          rtt,
          bandwidth: connection.bandwidth,
          latency: rtt,
        };

        setNetworkInfo(newNetworkInfo);
        setLastUpdated(new Date());

        // Step 6: Add to historical data
        setHistoricalData((prev) => {
          const newData: DataPoint[] = [
            ...prev,
            {
              timestamp: Date.now(),
              signal: smoothedSignal,
            },
          ];
          // Keep last 60 data points (2 minutes at 2-second intervals)
          return newData.slice(-60);
        });
      }
    } catch (error) {
      console.error("Error updating network data:", error);
    }
  }, []);

  /**
   * Clear historical data
   */
  const clearHistoricalData = () => {
    setHistoricalData([]);
  };

  /**
   * Handle online event: Network recovered
   * Re-run data update to get fresh metrics.
   * Smoothing will gradually rise from current value.
   */
  const handleOnline = useCallback(() => {
    setIsOnline(true);
    // Reset smoother's offline state to trigger recovery behavior
    smootherRef.current.reset();
    if (isMonitoring) {
      updateNetworkData();
    }
  }, [isMonitoring, updateNetworkData]);

  /**
   * Handle offline event: Network lost
   * Signal drops immediately to 0.
   * Historical chart shows sharp cliff.
   */
  const handleOffline = useCallback(() => {
    setIsOnline(false);
    setSignalStrength(0);
    setHistoricalData((prev) => {
      // Add data point showing 0 signal
      return [
        ...prev,
        {
          timestamp: Date.now(),
          signal: 0,
        },
      ].slice(-60);
    });
  }, []);

  /**
   * Handle connection type change event
   * Fires when Network API detects downlink/rtt/effectiveType change
   */
  const handleConnectionChange = useCallback(() => {
    if (isMonitoring) {
      updateNetworkData();
    }
  }, [isMonitoring, updateNetworkData]);

  /**
   * Initialize monitoring on mount and handle event listeners
   */
  useEffect(() => {
    // Add event listeners
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    const connection =
      (
        navigator as Navigator & {
          connection?: NetworkInformation;
          mozConnection?: NetworkInformation;
          webkitConnection?: NetworkInformation;
        }
      ).connection ||
      (
        navigator as Navigator & {
          connection?: NetworkInformation;
          mozConnection?: NetworkInformation;
          webkitConnection?: NetworkInformation;
        }
      ).mozConnection ||
      (
        navigator as Navigator & {
          connection?: NetworkInformation;
          mozConnection?: NetworkInformation;
          webkitConnection?: NetworkInformation;
        }
      ).webkitConnection;

    if (connection) {
      connection.addEventListener?.("change", handleConnectionChange);
    }

    return () => {
      // Cleanup
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }

      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);

      if (connection) {
        connection.removeEventListener?.("change", handleConnectionChange);
      }
    };
  }, [handleOnline, handleOffline, handleConnectionChange]);

  /**
   * Update parent component with current data
   * Only updates if signal or data length actually changed (prevents infinite loops)
   */
  useEffect(() => {
    // Check if anything meaningful changed
    const shouldUpdate =
      !lastParentUpdateRef.current ||
      lastParentUpdateRef.current.signal !== signalStrength ||
      lastParentUpdateRef.current.historicalDataLength !==
        historicalData.length;

    if (shouldUpdate && onDataUpdate) {
      lastParentUpdateRef.current = {
        signal: signalStrength,
        historicalDataLength: historicalData.length,
      };

      // Use setTimeout to batch updates and prevent synchronous state updates
      const timer = setTimeout(() => {
        onDataUpdate({
          signal: signalStrength,
          networkInfo,
          historicalData,
        });
      }, 0);

      return () => clearTimeout(timer);
    }
  }, [signalStrength, networkInfo, historicalData, onDataUpdate]);

  /**
   * Handle monitoring state changes
   */
  useEffect(() => {
    if (isMonitoring && !intervalRef.current) {
      // Set up interval for polling - no immediate sync setState
      intervalRef.current = setInterval(updateNetworkData, 2000);
      // Call updateNetworkData async to avoid cascading renders
      queueMicrotask(() => updateNetworkData());
    } else if (!isMonitoring && intervalRef.current) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }
  }, [isMonitoring, updateNetworkData]);

  const formatTime = (date: Date | null) => {
    if (!date) return "Never";
    return date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const formatConnectionType = (type: string) => {
    const typeMap: Record<string, string> = {
      "4g": "4G LTE",
      "3g": "3G",
      "2g": "2G",
      slow: "Slow 2G",
      wifi: "WiFi",
      ethernet: "Ethernet",
      unknown: "Unknown",
    };
    return typeMap[type.toLowerCase()] || type;
  };

  return (
    <div className="space-y-4 w-full">
      {/* Main Monitor Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div className="flex items-center gap-2">
            <CardTitle className="flex items-center gap-2">
              <Wifi className="w-5 h-5" />
              Network Monitor
            </CardTitle>
            <span
              className={`px-2 py-1 rounded-full text-xs font-semibold ${
                isOnline
                  ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100"
                  : "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100"
              }`}
            >
              {isOnline ? "Online" : "Offline"}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={isMonitoring ? "default" : "outline"}
              onClick={() => setIsMonitoring(!isMonitoring)}
              className="gap-2"
            >
              {isMonitoring ? (
                <>
                  <Pause className="w-4 h-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  Resume
                </>
              )}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Status and Timestamp */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-muted-foreground mb-1">Status</p>
              <p className="font-semibold">
                {isMonitoring ? (
                  <span className="flex items-center gap-2 text-green-600 dark:text-green-400">
                    <span className="inline-block w-2 h-2 bg-green-600 dark:bg-green-400 rounded-full animate-pulse" />
                    Monitoring...
                  </span>
                ) : (
                  <span className="text-muted-foreground">Paused</span>
                )}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground mb-1">Last Updated</p>
              <p className="font-semibold">{formatTime(lastUpdated)}</p>
            </div>
          </div>

          {/* Signal Strength Display */}
          <div>
            <SignalIndicator
              strength={signalStrength}
              label="Current Signal Strength"
              showDescription={true}
              showProgress={true}
            />
          </div>

          {/* Network Information */}
          <Card className="bg-muted/50 border-none">
            <CardContent className="pt-6">
              <h4 className="font-semibold mb-4 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                Network Information
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground mb-1">Connection Type</p>
                  <p className="font-semibold">
                    {formatConnectionType(networkInfo.connectionType)}
                  </p>
                </div>
                {networkInfo.downlink !== undefined && (
                  <div>
                    <p className="text-muted-foreground mb-1">Downlink Speed</p>
                    <p className="font-semibold">
                      {networkInfo.downlink.toFixed(2)} Mbps
                    </p>
                  </div>
                )}
                {networkInfo.rtt !== undefined && (
                  <div>
                    <p className="text-muted-foreground mb-1">Latency (RTT)</p>
                    <p className="font-semibold">{networkInfo.rtt} ms</p>
                  </div>
                )}
                {networkInfo.bandwidth !== undefined && (
                  <div>
                    <p className="text-muted-foreground mb-1">
                      Effective Bandwidth
                    </p>
                    <p className="font-semibold">
                      {networkInfo.bandwidth.toFixed(2)} Mbps
                    </p>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Signal Strength Chart */}
          <SignalStrengthChart
            data={historicalData}
            maxDataPoints={60}
            height={400}
          />

          {/* Historical Data Stats */}
          <Card className="bg-muted/50 border-none">
            <CardContent className="pt-6">
              <h4 className="font-semibold mb-4">Historical Data</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm mb-4">
                <div>
                  <p className="text-muted-foreground mb-1">Data Points</p>
                  <p className="font-semibold">{historicalData.length} / 60</p>
                </div>
                {historicalData.length > 0 && (
                  <>
                    <div>
                      <p className="text-muted-foreground mb-1">
                        Highest Signal
                      </p>
                      <p className="font-semibold">
                        {Math.max(...historicalData.map((d) => d.signal))}%
                      </p>
                    </div>
                    <div>
                      <p className="text-muted-foreground mb-1">
                        Average Signal
                      </p>
                      <p className="font-semibold">
                        {Math.round(
                          historicalData.reduce((sum, d) => sum + d.signal, 0) /
                            historicalData.length
                        )}
                        %
                      </p>
                    </div>
                  </>
                )}
              </div>

              {historicalData.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={clearHistoricalData}
                  className="w-full gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  Clear Historical Data
                </Button>
              )}
            </CardContent>
          </Card>
        </CardContent>
      </Card>
    </div>
  );
}
