import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { ClassCircle } from "./class-circle";

/** As wide as two lines of a long subject, and each name starts under its circle so the first is on the page's edge. */
const ITEM_CLASS =
  "focus-visible:ring-ring/50 press flex w-22 flex-col items-start gap-1.5 rounded-xl py-1 text-start text-xs leading-4 outline-none select-none focus-visible:ring-[3px]";

/** The subjects of a class as circles, one of which the page is about. */
export function SubjectRow({
  add,
  current,
  label,
  subjects,
}: {
  /** For whoever may give the class one more. */
  add?: { href: string; label: string };
  current: string | null;
  /** Names the row for a screen reader. */
  label: string;
  subjects: readonly { href: string; id: string; name: string; picture: React.ReactNode }[];
}) {
  return (
    <nav aria-label={label} data-slot="subject-row">
      <ul className="flex flex-wrap gap-x-1.5 gap-y-2">
        {subjects.map(({ href, id, name, picture }) => (
          <li key={id}>
            <LearnLink
              aria-current={id === current ? "page" : undefined}
              className={ITEM_CLASS}
              href={href}
            >
              <ClassCircle isNamed name={name} state={id === current ? "chosen" : "plain"}>
                {picture}
              </ClassCircle>
              <span
                className={cn(
                  "long-words line-clamp-3 max-w-full wrap-anywhere",
                  id === current ? "font-semibold" : "text-muted-foreground",
                )}
              >
                {name}
              </span>
            </LearnLink>
          </li>
        ))}
        {add && (
          <li>
            <LearnLink aria-label={add.label} className={ITEM_CLASS} href={add.href}>
              <span className="border-input text-muted-foreground grid size-13 place-items-center rounded-full border border-dashed">
                <PlusIcon aria-hidden="true" className="size-5" />
              </span>
            </LearnLink>
          </li>
        )}
      </ul>
    </nav>
  );
}
