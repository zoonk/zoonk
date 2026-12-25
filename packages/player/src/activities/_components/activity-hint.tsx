import { LineMarker } from "@zoonk/ui/components/line-marker";
import { Lightbulb } from "lucide-react";

export function ActivityHintRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-sm leading-snug">
      <LineMarker className="edge -ms-(--edge-start) me-(--edge-start)">
        <Lightbulb aria-hidden="true" className="text-viz-highlight size-4" />
      </LineMarker>
      <p className="min-w-0 wrap-anywhere">{children}</p>
    </div>
  );
}
