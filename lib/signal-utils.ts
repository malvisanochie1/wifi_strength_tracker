/**
 * Signal Strength Utilities
 * Helper functions for network signal monitoring and analytics
 */

export type SignalLevel = "critical" | "weak" | "moderate" | "strong";

/**
 * Determines signal level based on percentage
 * @param percentage - Signal strength percentage (0-100)
 * @returns Signal level classification
 */
export function getSignalLevel(percentage: number): SignalLevel {
  if (percentage >= 85) return "strong";
  if (percentage >= 50) return "moderate";
  if (percentage >= 25) return "weak";
  return "critical";
}

/**
 * Gets human-readable signal description
 * @param percentage - Signal strength percentage
 * @returns Descriptive text
 */
export function getSignalDescription(percentage: number): string {
  const level = getSignalLevel(percentage);
  const descriptions: Record<SignalLevel, string> = {
    strong: "Strong connection - Excellent signal quality",
    moderate: "Moderate connection - Acceptable signal quality",
    weak: "Weak connection - Poor signal quality",
    critical: "Critical connection - Connection unstable",
  };
  return descriptions[level];
}

/**
 * Gets color class for signal visualization
 * @param percentage - Signal strength percentage
 * @returns Tailwind CSS color class
 */
export function getSignalColorClass(percentage: number): string {
  const level = getSignalLevel(percentage);
  const colors: Record<SignalLevel, string> = {
    strong: "text-success",
    moderate: "text-warning",
    weak: "text-orange-600 dark:text-orange-400",
    critical: "text-danger",
  };
  return colors[level];
}

/**
 * Gets background color class for signal visualization
 * @param percentage - Signal strength percentage
 * @returns Tailwind CSS background color class
 */
export function getSignalBgColorClass(percentage: number): string {
  const level = getSignalLevel(percentage);
  const colors: Record<SignalLevel, string> = {
    strong: "bg-success",
    moderate: "bg-warning",
    weak: "bg-orange-600 dark:bg-orange-400",
    critical: "bg-danger",
  };
  return colors[level];
}

/**
 * Formats latency value with unit
 * @param latency - Latency in milliseconds
 * @returns Formatted latency string
 */
export function formatLatency(latency: number): string {
  if (latency < 1000) return `${latency}ms`;
  return `${(latency / 1000).toFixed(2)}s`;
}

/**
 * Calculates signal bars count for visual display
 * @param percentage - Signal strength percentage
 * @param maxBars - Maximum number of bars to display (default: 4)
 * @returns Number of filled bars
 */
export function getSignalBars(percentage: number, maxBars: number = 4): number {
  return Math.ceil((percentage / 100) * maxBars);
}
