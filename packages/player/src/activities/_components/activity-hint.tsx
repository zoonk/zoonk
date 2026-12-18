import { Lightbulb } from "lucide-react";

export function ActivityHintRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5 text-sm leading-snug">
      <Lightbulb aria-hidden="true" className="text-viz-highlight mt-0.5 size-4 shrink-0" />
      <p className="min-w-0 wrap-anywhere">{children}</p>
    </div>
  );
}
