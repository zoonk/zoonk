import { LearnLink } from "@zoonk/learn/learn-link";
import { HorizontalScroll } from "@zoonk/ui/components/horizontal-scroll";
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
      className="py-1"
    >
      <HorizontalScroll
        className="[--scroll-inset:var(--page-gutter)]"
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <ul className="flex w-max gap-3 px-(--scroll-inset) lg:w-auto lg:flex-wrap">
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
      </HorizontalScroll>
    </nav>
  );
}
