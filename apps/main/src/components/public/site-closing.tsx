import { Field, Headline, em } from "@/components/marketing/poster-field";
import { type Tone } from "@/lib/public/tones";
import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { Buddy, type BuddyExpression } from "@zoonk/ui/components/buddy";
import { getExtracted } from "next-intl/server";
import { type ReactNode } from "react";
import { GoalForm } from "./goal-form";
import { StartFreeNote } from "./start-free-note";

const CLOSING_FORM_ID = "goal-again";
const CLOSING_NOTE_ID = "goal-again-note";

/**
 * The question again at a page's end, on a field of its own, with Zu standing on the box in the
 * page's mood and a new learner's white belt. `title` is the page's own last line, its second half
 * in `<em>`; without one it asks for the goal.
 */
export async function SiteClosing({
  example,
  examples,
  mood = "happy",
  title,
  tone = "blue",
}: {
  example: string;
  /** Goals the box types one after another, where no list of examples sits beside it. */
  examples?: readonly string[];
  mood?: BuddyExpression;
  title?: ReactNode;
  tone?: Tone;
}) {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return (
    <Field aria-labelledby="closing-title" tone={tone}>
      <div className="st-wrap st-close" data-slot="poster-words">
        <Headline id="closing-title" size="wide">
          {title ??
            t.rich({
              description:
                "A public page's last question, over the box where a visitor types their goal. <em> marks the part on its own line.",
              message: "What’s <em>your goal?</em>",
              values: { em },
            })}
        </Headline>
        <div className="st-close-bar">
          <Buddy
            aria-hidden="true"
            beltColor="white"
            className="st-zu"
            energy={null}
            expression={mood}
            fit="ink"
            kind={DEFAULT_BUDDY.kind}
          />
          <GoalForm
            action={getPathname({ href: "/start", locale })}
            example={example}
            examples={examples}
            id={CLOSING_FORM_ID}
            noteId={CLOSING_NOTE_ID}
          />
        </div>
        <p className="st-note" id={CLOSING_NOTE_ID}>
          <StartFreeNote />
        </p>
      </div>
    </Field>
  );
}
