"use client";

/**
 * Signal Strength Chart Component
 * Displays historical signal strength data using Recharts
 */

import React from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface DataPoint {
  timestamp: number;
  signal: number;
}

interface SignalStrengthChartProps {
  data: DataPoint[];
  maxDataPoints?: number;
  height?: number;
}

/**
 * Format timestamp to MM:SS or HH:MM format
 */
function formatTimeLabel(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const seconds = date.getSeconds().toString().padStart(2, "0");

  // Show seconds if monitoring for less than 1 hour, otherwise show hours:minutes
  const now = Date.now();
  const diffMs = now - timestamp;
  const diffHours = diffMs / (1000 * 60 * 60);

  if (diffHours < 1) {
    return `${minutes}:${seconds}`;
  }
  return `${hours}:${minutes}`;
}

/**
 * Custom tooltip component
 */
function CustomTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{
    value: number;
    payload: DataPoint;
    color?: string;
  }>;
}) {
  if (active && payload && payload.length) {
    const { signal, timestamp } = payload[0].payload;
    const date = new Date(timestamp);
    const timeString = date.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    return (
      <div className="bg-background border border-border rounded-lg p-3 shadow-lg">
        <p className="font-semibold text-foreground">{signal}%</p>
        <p className="text-xs text-muted-foreground">{timeString}</p>
      </div>
    );
  }
  return null;
}

/**
 * Signal Strength Chart Component
 * Displays historical signal strength data with smooth animations and gradient fill
 */
export function SignalStrengthChart({
  data,
  maxDataPoints = 60,
  height = 400,
}: SignalStrengthChartProps) {
  // Format data for chart
  const chartData = data.map((point) => ({
    ...point,
    timeLabel: formatTimeLabel(point.timestamp),
  }));

  // Only show every nth point as label to avoid crowding
  const labelStep = Math.max(1, Math.ceil(chartData.length / 12));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">Signal Strength Over Time</CardTitle>
        <p className="text-xs text-muted-foreground mt-1">
          Displaying last {Math.min(data.length, maxDataPoints)} data points
        </p>
      </CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <div className="w-full h-96 flex items-center justify-center bg-muted/30 rounded-lg border border-border">
            <p className="text-muted-foreground">No data available yet</p>
          </div>
        ) : (
          <svg style={{ position: "absolute", width: 0, height: 0 }}>
            <defs>
              <linearGradient
                id="signalGradient"
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop
                  offset="5%"
                  stopColor="hsl(var(--primary))"
                  stopOpacity="0.3"
                />
                <stop
                  offset="95%"
                  stopColor="hsl(var(--primary))"
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>
          </svg>
        )}
        {data.length > 0 && (
          <ResponsiveContainer width="100%" height={height}>
            <LineChart
              data={chartData}
              margin={{ top: 5, right: 30, left: 0, bottom: 5 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="hsl(var(--border))"
                vertical={false}
              />
              <XAxis
                dataKey="timeLabel"
                stroke="hsl(var(--muted-foreground))"
                style={{ fontSize: "12px" }}
                tick={(props: Record<string, unknown>) => {
                  const { x, y, payload, index } = props as Record<
                    string,
                    unknown
                  > & {
                    x: number;
                    y: number;
                    payload: Record<string, unknown>;
                    index: number;
                  };
                  if (index % labelStep !== 0) {
                    return null;
                  }
                  return (
                    <text
                      x={x}
                      y={y + 15}
                      textAnchor="middle"
                      fill="hsl(var(--muted-foreground))"
                      className="text-xs"
                    >
                      {String((payload as Record<string, unknown>).value)}
                    </text>
                  );
                }}
                height={40}
              />
              <YAxis
                domain={[0, 100]}
                stroke="hsl(var(--muted-foreground))"
                style={{ fontSize: "12px" }}
                label={{
                  value: "Signal Strength (%)",
                  angle: -90,
                  position: "insideLeft",
                  offset: 10,
                  style: {
                    fill: "hsl(var(--muted-foreground))",
                    fontSize: "12px",
                  },
                }}
              />
              <Tooltip
                content={<CustomTooltip />}
                cursor={{ stroke: "hsl(var(--border))" }}
              />
              <Line
                type="monotone"
                dataKey="signal"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={false}
                isAnimationActive={true}
                animationDuration={300}
                fill="url(#signalGradient)"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
