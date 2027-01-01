import { LearnLink } from "@zoonk/learn/learn-link";
import { useExtracted } from "next-intl";
import { ClassCircle } from "../look/class-circle";
import { CountMark } from "../look/count-mark";

const SIZE = 52;

/** A school's classes as circles, to look at one at a time. */
export function CircleRow({
  classes,
  pickedId,
}: {
  classes: readonly {
    /** What there's to do there, with the words a screen reader says it in. */
    count?: { label: string; value: number };
    href: string;
    id: string;
    name: string;
  }[];
  pickedId: string;
}) {
  const t = useExtracted();

  return (
    <nav
      aria-label={t({
        description: "The groups of students a school teaches.",
        message: "Classes",
      })}
      className="-mx-(--page-gutter) scrollbar-none overflow-x-auto px-(--page-gutter) py-1"
    >
      <ul className="flex w-max gap-3 lg:w-auto lg:flex-wrap">
        {classes.map(({ count, href, id, name }) => (
          <li className="relative" key={id}>
            <LearnLink
              aria-current={id === pickedId ? "page" : undefined}
              className="focus-visible:ring-ring/50 press block rounded-full outline-none focus-visible:ring-[3px]"
              href={href}
            >
              <ClassCircle name={name} size={SIZE} state={id === pickedId ? "picked" : "plain"} />
              {count && count.value > 0 && (
                <CountMark
                  className="ring-background absolute -inset-e-1 -top-1 ring-2"
                  count={count.value}
                  label={count.label}
                />
              )}
            </LearnLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
