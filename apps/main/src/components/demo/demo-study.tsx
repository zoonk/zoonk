"use client";

import { type StudyReminderView } from "@zoonk/core/reminders/study-reminder-contract";
import { MistakesNotebook } from "@zoonk/learn/mistakes/mistakes-notebook";
import { UnderstoodScreen } from "@zoonk/learn/onboarding/understood/understood-screen";
import { RemindersScreen } from "@zoonk/learn/reminders/reminders-screen";
import { type DemoNotebookStory, type DemoUnderstoodStory } from "./demo-study-story";

const unsaved = () => Promise.resolve(false);

/** When the reminder goes out and where: the learner's reminders screen. */
export function DemoReminders({ reminder }: { reminder: StudyReminderView }) {
  return (
    <div className="pt-2 pb-8" data-still-detail>
      <RemindersScreen reminder={reminder} save={unsaved} signUpHref="/start" />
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

/** The mistakes notebook on what the learner fixed. */
export function DemoNotebook({ notebook }: { notebook: DemoNotebookStory }) {
  return (
    <div className="px-4" data-still-detail="[data-slot=mistakes-tally]">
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
