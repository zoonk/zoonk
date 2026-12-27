import { CircleAlertIcon } from "lucide-react";

/** Something only the reader can move, with the mark every such thing has. */
export function Need({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex items-start gap-1.5 text-xs">
      <CircleAlertIcon aria-hidden="true" className="text-warning mt-px size-3.5 shrink-0" />
      {children}
    </span>
  );
}
