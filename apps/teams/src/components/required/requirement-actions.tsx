import { readWords } from "@/lib/read-words";
import { getProofPath } from "@/lib/shown-proof";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { DownloadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Requirement } from "./part-words";
import { canGive, getGiveFrom } from "./requirement";
import { RequirementMenu } from "./requirement-menu";
import { canRemind, toReminder, useWhatsNext } from "./whats-next";

/** Beside a training's way back: its proof, and what's done with it less often. */
export function RequirementActions({
  company,
  required,
  runs,
}: {
  company: string;
  required: Requirement;
  runs: boolean;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { card, isClear } = useWhatsNext({ required, runs });
  const { id, isGiven, isOwnCourse, isReady, lawSchedule, title, today } = required;
  const hasReminder = !isClear && canRemind(required);

  if (!runs && !hasReminder) {
    return null;
  }

  return (
    <>
      {runs && required.recorded > 0 && (
        <LearnLink
          className={buttonVariants({ size: "bar", variant: "outline" })}
          href={getProofPath(company, { trainingIds: [id] })}
        >
          <DownloadIcon aria-hidden="true" data-icon="inline-start" />
          <span className="max-sm:sr-only">
            {t({
              description: "A button. Opens the proof that people took this training.",
              message: "Proof",
            })}
          </span>
        </LearnLink>
      )}
      <RequirementMenu
        company={company}
        course={{ id, isOwnCourse, title }}
        give={runs && isGiven && canGive(required) ? getGiveFrom(required) : undefined}
        hasLessons={runs && isReady && (isOwnCourse || required.ours?.course === "written")}
        hasReminder={hasReminder}
        picked={lawSchedule}
        reminder={toReminder({ company, required })}
        runs={runs}
        schedules={(runs && card?.schedules ? card.schedules : []).map((schedule) => ({
          id: schedule.id,
          words: readWords(schedule.words, locale),
        }))}
        today={today}
      />
    </>
  );
}
