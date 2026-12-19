import { getAppLocale } from "@/i18n/locale";
import { getPathname } from "@/i18n/navigation";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { Buddy, type BuddyExpression } from "@zoonk/ui/components/buddy";
import { getExtracted } from "next-intl/server";
import { GoalForm } from "./goal-form";
import { StartFreeNote } from "./start-free-note";

const CLOSING_FORM_ID = "goal-again";
const CLOSING_NOTE_ID = "goal-again-note";

/**
 * The question again at a page's end, on the ink band: the goal box stays white there, so it is the
 * brightest thing on the last screen, with Zu standing on it in the page's mood and a new learner's
 * white belt.
 */
export async function SiteClosing({
  example,
  examples,
  mood = "happy",
  question,
}: {
  example: string;
  /** Goals the box types one after another, where no list of examples sits beside it. */
  examples?: readonly string[];
  mood?: BuddyExpression;
  question?: string;
}) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return (
    <section aria-labelledby="closing-title" className="st-close st-wrap">
      <h2 className="st-display st-trim" id="closing-title">
        {question ?? t("What’s your goal?")}
      </h2>
      <div className="st-close-bar">
        <Buddy
          aria-hidden="true"
          beltColor="white"
          className="st-zu"
          energy={100}
          expression={mood}
          fit="ink"
          kind={DEFAULT_BUDDY.kind}
        />
        <GoalForm
          action={getPathname({ href: "/start", locale })}
          example={example}
          examples={examples}
          promptOnly={!examples}
          id={CLOSING_FORM_ID}
          noteId={CLOSING_NOTE_ID}
        />
      </div>
      <p className="st-note" id={CLOSING_NOTE_ID}>
        <StartFreeNote />
      </p>
    </section>
  );
}
