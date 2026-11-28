import { cn } from "@zoonk/ui/lib/utils";
import { CircleX } from "lucide-react";

/**
 * Why a run stopped or didn't happen, after the ⊗ mark. `error` is the learner's program (its
 * error, its loop, its length); `neutral` is ours (the connection, our servers), so it isn't drawn
 * as their mistake. Words are ours; only the program's or compiler's own text goes in `RunText`.
 */
export function RunFailure({
  children,
  role,
  tone,
}: {
  children: React.ReactNode;
  role?: "alert" | "status";
  tone: "error" | "neutral";
}) {
  return (
    <p
      className={cn(
        "flex gap-2 text-sm leading-snug",
        tone === "error" ? "text-destructive-text" : "text-muted-foreground",
      )}
      role={role}
    >
      <CircleX aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 wrap-break-word">{children}</span>
    </p>
  );
}

/** Text the program or its compiler wrote, in the code's font. */
export function RunText({ children }: { children: React.ReactNode }) {
  return (
    <code className="font-mono" translate="no">
      {children}
    </code>
  );
}
