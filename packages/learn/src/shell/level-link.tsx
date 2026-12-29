import { Belt } from "@zoonk/ui/components/belt";
import { cn } from "@zoonk/ui/lib/utils";
import { type BeltColor } from "@zoonk/utils/belt-level";
import { useExtracted } from "next-intl";
import { type ComponentType, type ReactNode } from "react";
import { BELT_MARK_CLASS, LEVEL_BOX_CLASS, LevelRoom } from "./pending-level";

/** Hidden from screen readers: the level link and the account row say it in words. */
export function BeltLevel({ color, level }: { color: BeltColor; level: string }) {
  return (
    <>
      <Belt className={BELT_MARK_CLASS} color={color} />
      <span aria-hidden="true">{level}</span>
    </>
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
  href: string;
  level: { color: BeltColor; level: number };
  link: ComponentType<{
    children: ReactNode;
    className: string;
    href: string;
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
