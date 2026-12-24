import { LearnLink } from "@zoonk/learn/learn-link";
import { ArrowUpIcon } from "lucide-react";

/** The box that opens a page of its own to type in. What's typed never goes in an address. */
export function BoxLink({
  href,
  label,
  placeholder,
}: Record<"href" | "label" | "placeholder", string>) {
  return (
    <LearnLink
      className="bg-card ring-border hover:ring-foreground/30 focus-visible:ring-ring/50 flex items-end gap-4 rounded-2xl p-5 text-lg shadow-sm ring-1 outline-none ring-inset focus-visible:ring-[3px]"
      href={href}
    >
      <span className="min-w-0 flex-1 py-1 text-pretty">
        <span className="font-semibold">{label}</span>{" "}
        <span className="text-muted-foreground">{placeholder}</span>
      </span>
      <span className="bg-foreground text-background flex size-9 shrink-0 items-center justify-center rounded-lg">
        <ArrowUpIcon aria-hidden="true" className="size-4" />
      </span>
    </LearnLink>
  );
}
