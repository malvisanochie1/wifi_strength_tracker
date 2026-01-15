"use client";

import { useState, useCallback } from "react";
import { NetworkMonitor } from "@/components/network-monitor";
import { Signal } from "lucide-react";

interface MonitorData {
  signal: number;
  networkInfo: {
    connectionType: string;
    bandwidth?: number;
    latency?: number;
    downlink?: number;
    rtt?: number;
  };
  historicalData: Array<{
    timestamp: number;
    signal: number;
  }>;
}

export default function Home() {
  const [monitorData, setMonitorData] = useState<MonitorData>({
    signal: 0,
    networkInfo: { connectionType: "unknown" },
    historicalData: [],
  });

  const handleDataUpdate = useCallback((data: MonitorData) => {
    setMonitorData(data);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      {/* CSS for pulse animation */}
      <style>{`
        @keyframes pulse-ring {
          0% {
            box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7);
          }
          70% {
            box-shadow: 0 0 0 10px rgba(59, 130, 246, 0);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(59, 130, 246, 0);
          }
        }
        .animate-pulse-ring {
          animation: pulse-ring 2s infinite;
        }
      `}</style>

      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
        {/* Header Section */}
        <div className="mb-8 lg:mb-12">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-3 bg-primary/10 rounded-xl">
                  <Signal className="w-6 h-6 text-primary" />
                </div>
                <div>
                  <h1 className="text-3xl lg:text-4xl font-bold text-foreground text-balance">
                    WiFi Signal Strength Monitor
                  </h1>
                </div>
              </div>
              <p className="text-lg text-muted-foreground text-balance">
                Real-time network signal tracking and comprehensive analytics
                dashboard
              </p>
            </div>

            {/* Status Badge */}
            <div className="shrink-0">
              <div
                className={`px-4 py-2 rounded-full font-medium text-sm flex items-center gap-2 transition-all duration-300 ${
                  monitorData.signal > 0
                    ? "bg-success/10 text-success border border-success/20"
                    : "bg-muted text-muted-foreground border border-muted"
                }`}
              >
                <div
                  className={`w-2 h-2 rounded-full ${
                    monitorData.signal > 0
                      ? "bg-success animate-pulse-ring"
                      : "bg-muted-foreground"
                  }`}
                />
                {monitorData.signal > 0 ? "Active" : "Offline"}
              </div>
            </div>
          </div>

          {/* Header Divider */}
          <div className="h-px bg-border" />
        </div>

        {/* Main Content: Use NetworkMonitor Component */}
        <div className="space-y-6">
          <NetworkMonitor onDataUpdate={handleDataUpdate} />

          {/* Footer */}
          <div className="mt-12 pt-8 border-t border-border">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
              <p>Professional WiFi Signal Monitoring Dashboard</p>
              <p>
                Real-time monitoring • Network analytics • Performance tracking
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
