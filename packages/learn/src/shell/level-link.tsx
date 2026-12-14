import { Belt } from "@zoonk/ui/components/belt";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor, LEVELS_PER_COLOR } from "@zoonk/utils/belt-level";
import { useExtracted } from "next-intl";
import { type ComponentType, type ReactNode } from "react";

const BELT_MARK_CLASS = "w-[22px]";

/** Hidden from screen readers: the level link and the account row say it in words. */
export function BeltLevel({ color, level }: { color: BeltColor; level: string }) {
  return (
    <>
      <Belt className={BELT_MARK_CLASS} color={color} />
      <span aria-hidden="true">{level}</span>
    </>
  );
}

const LEVEL_BOX_CLASS = "text-compact -ms-2 h-9 shrink-0 items-center px-2 whitespace-nowrap";

/**
 * The level's room: as wide as the highest level, so the bar's end sits in one place for every
 * level and while the learner loads. The bar shows only under `lg`, where there's no room for the
 * word "Level"; its spoken name says it. The mark and its number (`children`) end where the room
 * does.
 */
function LevelRoom({ children }: { children?: ReactNode }) {
  return (
    <span className="grid tabular-nums *:col-start-1 *:row-start-1 *:flex *:items-center *:gap-1.5">
      <span aria-hidden="true" className="invisible">
        <span className={cn(BELT_MARK_CLASS, "shrink-0")} />
        {LEVELS_PER_COLOR}
      </span>

      {children && <span className="justify-self-end">{children}</span>}
    </span>
  );
}

/** Opens Statistics, whose first row is Level: under `lg` it's the stats' one door always in view. */
export function LearnLevelLink({
  belt,
  href,
  level,
  link: Link,
}: {
  belt: string;
  href: "/stats";
  level: { color: BeltColor; level: number };
  link: ComponentType<{
    children: ReactNode;
    className: string;
    href: "/stats";
    prefetch: true;
    title: string;
  }>;
}) {
  const t = useExtracted();
  const levelNumber = String(level.level);

  return (
    <Link
      className={cn(
        LEVEL_BOX_CLASS,
        "text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 hit-area relative flex rounded-lg transition-colors outline-none focus-visible:ring-[3px]",
      )}
      href={href}
      prefetch
      title={t("Statistics")}
    >
      <LevelRoom>
        <BeltLevel color={level.color} level={levelNumber} />
      </LevelRoom>
      <span className="sr-only">
        {t({
          description:
            "Accessible name of the chip that opens Statistics. belt is the translated belt name; level is the learner’s level number. Each locale controls their order and punctuation.",
          message: "{belt}, Level {level}",
          values: { belt, level: levelNumber },
        })}
        {`, ${t("Statistics")}`}
      </span>
    </Link>
  );
}

/** The level's room, kept while the learner loads so the bar's end doesn't move when it arrives. */
export function PendingLevel() {
  return (
    <span aria-hidden="true" className={cn(LEVEL_BOX_CLASS, "signed-in:flex hidden")}>
      <LevelRoom>
        <Skeleton as="span" className="h-3 w-10 rounded-sm" />
      </LevelRoom>
    </span>
  );
}
