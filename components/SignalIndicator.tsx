/**
 * Signal Indicator Component
 * Visual representation of network signal strength
 */

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  getSignalLevel,
  getSignalDescription,
  getSignalColorClass,
} from "@/lib/signal-utils";
import { Signal } from "lucide-react";

interface SignalIndicatorProps {
  strength: number; // 0-100
  label?: string;
  showDescription?: boolean;
  showProgress?: boolean;
}

export function SignalIndicator({
  strength,
  label = "Signal Strength",
  showDescription = true,
  showProgress = true,
}: SignalIndicatorProps) {
  const level = getSignalLevel(strength);
  const description = getSignalDescription(strength);
  const colorClass = getSignalColorClass(strength);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Signal className={`w-4 h-4 ${colorClass}`} />
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-baseline gap-2">
          <span className={`text-3xl font-bold ${colorClass}`}>
            {strength}%
          </span>
          <span className="text-xs text-muted-foreground uppercase tracking-wide">
            {level}
          </span>
        </div>

        {showProgress && <Progress value={strength} className="h-2" />}

        {showDescription && (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </CardContent>
    </Card>
  );
}

export default SignalIndicator;
