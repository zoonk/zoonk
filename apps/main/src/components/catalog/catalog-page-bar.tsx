import { NoAccountNote } from "@/components/public/no-account-note";
import { VisitorBarLinks } from "@/components/public/visitor-bar-links";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { cn } from "@zoonk/ui/lib/utils";

export function CatalogPageBar({
  back,
  options,
  title,
}: {
  back: { href: string; label: string };
  options?: React.ReactNode;
  title?: string;
}) {
  return (
    <LearnPageBar back={back} title={title}>
      <NoAccountNote>
        <VisitorBarLinks
          className={cn("max-sm:*:not-last:hidden lg:hidden", options && "*:last:me-0")}
        />
      </NoAccountNote>

      {options}
    </LearnPageBar>
  );
}
