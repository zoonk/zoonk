import { ListRowDescription } from "@zoonk/learn/_components/list-group";
import { CircleAlertIcon } from "lucide-react";

/** A row's line on something only the reader can move, with the mark every such thing has. */
export function Need({ children }: { children: React.ReactNode }) {
  return (
    <ListRowDescription className="text-foreground flex items-start gap-1.5">
      <CircleAlertIcon aria-hidden="true" className="text-warning mt-px size-3.5 shrink-0" />
      {children}
    </ListRowDescription>
  );
}
