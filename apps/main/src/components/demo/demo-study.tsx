"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { MistakesNotebook } from "@zoonk/learn/mistakes/mistakes-notebook";
import { UnderstoodScreen } from "@zoonk/learn/onboarding/understood/understood-screen";
import { RemindersScreen } from "@zoonk/learn/reminders/reminders-screen";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { type DemoNotebookStory, type DemoUnderstoodStory } from "./demo-study-story";

const unsaved = () => Promise.resolve(false);

/**
 * When the reminder goes out and where: the learner's reminders screen, on the viewer's own clock,
 * so it names no other time zone.
 */
export function DemoReminders({ reminder }: { reminder: StudyReminderView }) {
  const timeZone = useBrowserValue(getLocalTimeZone, () => reminder.timeZone);

  return (
    <div className="pt-2 pb-8" data-still-detail>
      <RemindersScreen reminder={{ ...reminder, timeZone }} save={unsaved} signUpHref="/start" />
    </div>
  );
}

/** The goal Zoonk read from an attached file, before the plan is built. */
export function DemoUnderstood({ understood }: { understood: DemoUnderstoodStory }) {
  return (
    <div className="pt-2" data-still-detail>
      <UnderstoodScreen
        draft={{
          callsRequirePlus: false,
          goals: [understood.understood],
          lockedGoals: [],
          timeZone: "UTC",
        }}
        error={null}
        goal={understood.goal}
        hasAccount={false}
        isCreating={false}
        material={{
          materialMissing: false,
          sources: [
            {
              id: "00000000-0000-4000-8000-0000000003a1",
              readStatus: "readable",
              title: understood.file,
            },
          ],
        }}
        onConfirm={() => null}
        onRevise={unsaved}
        onRewrite={() => null}
        signUpHref="/start"
      />
    </div>
  );
}

/**
 * The mistakes notebook on what the learner fixed, in a page's column with the frame's gutter, as
 * the app's frame holds it.
 */
export function DemoNotebook({ notebook }: { notebook: DemoNotebookStory }) {
  return (
    <div
      className="mx-auto w-full max-w-4xl px-4 sm:px-5"
      data-still-detail="[data-slot=mistakes-tally]"
    >
      <MistakesNotebook
        filters={{ nextOffset: null, status: "fixed" }}
        hrefs={{ lesson: "#", notebook: "#", pattern: "#", practice: "#" }}
        notebook={notebook}
        openLesson={unsaved}
        pattern={null}
      />
    </div>
  );
}
