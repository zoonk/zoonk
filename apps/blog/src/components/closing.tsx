import { START } from "@/lib/site-links";
import { Buddy } from "@zoonk/ui/components/buddy";
import { SiteBar, SiteBarField, SiteBarSubmit } from "@zoonk/ui/components/site-bar";

const GOAL_ID = "goal";
const NOTE_ID = "goal-note";

const CLOSING = {
  accent: "your goal?",
  example: "understand quantum physics",
  note: "Start free, no account needed.",
  title: "What’s",
  want: "I want to",
};

function GoalForm() {
  return (
    <SiteBar action={START.href}>
      <SiteBarField
        aria-describedby={NOTE_ID}
        id={GOAL_ID}
        label={CLOSING.want}
        name="goal"
        placeholder={CLOSING.example}
        required
      />
      <SiteBarSubmit>{START.label}</SiteBarSubmit>
    </SiteBar>
  );
}

/**
 * Every page's way in: the main site's last question, and its goal box as a plain form that opens
 * onboarding with the words typed here.
 */
export function Closing() {
  return (
    <section aria-labelledby="closing-title" className="st-field" data-tone="blue">
      <div className="st-wrap st-close">
        <h2 className="st-headline" data-size="wide" id="closing-title">
          {CLOSING.title} <em>{CLOSING.accent}</em>
        </h2>
        <div className="st-close-bar">
          <Buddy
            aria-hidden="true"
            beltColor="white"
            className="st-zu"
            energy={100}
            expression="happy"
            fit="ink"
            kind="zu"
          />
          <GoalForm />
        </div>
        <p className="st-note" id={NOTE_ID}>
          {CLOSING.note}
        </p>
      </div>
    </section>
  );
}
