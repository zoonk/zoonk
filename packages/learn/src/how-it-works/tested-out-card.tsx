import { BadgeCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { LessonsCard } from "./lessons-card";

const NO_NAMES: readonly string[] = [];
const KNOWN_LESSONS = 3;

/** A chapter's lessons done by its test, and the one the plan goes on from. */
export function TestedOutCard() {
  const t = useExtracted();

  return (
    <div className="pt-3.5">
      <p className="text-success-text flex items-center gap-2 px-6 leading-snug font-semibold">
        <BadgeCheckIcon className="size-5" />
        {t({
          description: "Over a few lessons checked off: the learner proved they know them already.",
          message: "You passed the test",
        })}
      </p>
      <LessonsCard here={KNOWN_LESSONS} lessons={NO_NAMES} />
    </div>
  );
}
