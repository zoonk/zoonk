import { GoalExampleLink, GoalForm } from "@/components/public/goal-form";
import { StartFreeNote } from "@/components/public/start-free-note";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { getExtracted } from "next-intl/server";

const HERO_FORM_ID = "goal";
const HERO_NOTE_ID = "goal-note";
const NO_CHOICES: readonly string[] = [];

/** The first screen's goal box, its note, and other goals that fill it at a press (`choices`). */
export async function HeroGoal({
  choices = NO_CHOICES,
  example,
  examples,
}: {
  choices?: readonly string[];
  example: string;
  /** Goals the box types one after another, where no choices sit beside it. */
  examples?: readonly string[];
}) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return (
    <div className="st-start">
      <GoalForm
        action={getPathname({ href: "/start", locale })}
        example={example}
        examples={examples}
        id={HERO_FORM_ID}
        noteId={HERO_NOTE_ID}
        promptOnly={choices.length > 0}
      />
      {choices.length > 0 && (
        <div aria-label={t("Examples")} className="st-choices" role="group">
          {choices.map((words) => (
            <GoalExampleLink
              className="st-choice"
              formId={HERO_FORM_ID}
              key={words}
              words={words}
            />
          ))}
        </div>
      )}
      <p className="st-note" id={HERO_NOTE_ID}>
        <StartFreeNote />
      </p>
    </div>
  );
}
