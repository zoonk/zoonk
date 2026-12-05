import { cn } from "@zoonk/ui/lib/utils";

/**
 * What a board's check has to say in words, for Explain's panel: the board itself only draws the
 * right state, so nothing on the screen moves to make room for a sentence.
 */
export function ExplainLines({
  children,
  label,
  ordered = false,
}: {
  children: React.ReactNode;
  label?: string;
  ordered?: boolean;
}) {
  const List = ordered ? "ol" : "ul";

  return (
    <div className="flex flex-col gap-2" data-slot="activity-explain">
      {label && <p className="text-muted-foreground text-sm font-medium">{label}</p>}
      <List className="flex flex-col gap-2.5">{children}</List>
    </div>
  );
}

export function ExplainLine({
  children,
  className,
  lead,
  note,
}: {
  children: React.ReactNode;
  className?: string;
  /** A number or a mark that names the line, drawn before it. */
  lead?: React.ReactNode;
  note?: React.ReactNode;
}) {
  return (
    <li className={cn("flex gap-2.5 text-sm leading-snug", className)}>
      {lead}

      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="font-medium">{children}</div>
        {note && <div className="text-muted-foreground">{note}</div>}
      </div>
    </li>
  );
}
