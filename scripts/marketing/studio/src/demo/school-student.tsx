"use client";

import { SchoolProviders } from "@/components/app/school-providers";
import { BuddyCheer } from "@/components/buddy/school-buddy";
import { PictureStep } from "@/components/enter/picture-step";
import { Talk } from "@/components/safety/talk";
import { OwnStudentProvider } from "@/components/student-app/own-student";
import { StudentDay } from "@/components/student-app/student-day";
import { WorkEnd } from "@/components/work/work-end";
import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { toPicture } from "./lesson-picture";
import { SchoolApp, SchoolRoot } from "./school-app";
import { CLASS_NAME, TODAY, toId, useCast, useSchoolPlace } from "./school-data";

const BUDDY = { kind: "noodle", name: null } as const;
const ME = { age: 11, buddy: BUDDY, name: "", personId: toId(1) };
const NUMBER = 7;

/** Pictures a child remembers. The grid is the app's, and nothing shows what they've tapped. */
export function PicturePassword() {
  return (
    <SchoolProviders>
      <PictureStep
        className={CLASS_NAME}
        isEntering={false}
        isWrong={false}
        number={NUMBER}
        onBack={() => null}
        onTapped={() => null}
        onTry={() => null}
      />
    </SchoolProviders>
  );
}

const LESSON_MINUTES = 12;

export function StudentScreen({
  day,
  language: speaking = null,
}: Pick<ComponentProps<typeof StudentDay>, "day"> & {
  /** What's now, when it's a language. */
  language?: React.ReactNode;
}) {
  const t = useExtracted("schoolDemo");
  const { language } = useSchoolPlace();
  const { student } = useCast();

  return (
    <SchoolApp at="/today" who="student">
      <SchoolRoot
        hidesTitleOnPhone
        who="student"
        person={{ buddy: BUDDY, name: student }}
        title={t("Today")}
      >
        <StudentDay
          day={day}
          events={[]}
          hasLessons
          language={speaking}
          languages={[language]}
          me={ME}
          today={TODAY}
        />
      </SchoolRoot>
    </SchoolApp>
  );
}

/** One thing to do now, then what's due. */
export function StudentToday() {
  const t = useExtracted("schoolDemo");
  const { place } = useSchoolPlace();

  const toItem = (
    item: Partial<DayItem> & Pick<DayItem, "dueOn" | "kind" | "title"> & { of: string },
  ): DayItem => {
    const subject = place.subjects.find(({ key }) => key === item.of) ?? place.subjects[0];

    return {
      hasWords: false,
      isAgain: false,
      isMissed: false,
      isOpen: true,
      isStarted: false,
      key: item.title,
      minutes: null,
      opens: { assignmentId: toId(1) },
      opensOn: null,
      picture: null,
      subject: { id: toId(1), key: subject?.key ?? "", language: null, name: subject?.name ?? {} },
      ...item,
    };
  };

  return (
    <StudentScreen
      day={{
        catchUp: null,
        due: [
          toItem({
            dueOn: "2027-03-12",
            kind: "file",
            of: "science",
            title: t("A plant in the dark"),
          }),
          toItem({
            dueOn: "2027-03-12",
            kind: "practice",
            of: "math",
            title: t("Ten questions on ratios"),
          }),
          toItem({
            dueOn: "2027-03-15",
            hasWords: true,
            kind: "writing",
            of:
              place.subjects.find(({ key }) => ["english", "language", "portuguese"].includes(key))
                ?.key ?? "",
            title: t("My street, in 150 words"),
          }),
        ],
        isInClass: true,
        next: [],
        replies: [],
        speaking: [],
        tests: [
          toItem({
            dueOn: "2027-03-18",
            isOpen: false,
            kind: "test",
            of: "math",
            title: t("Ratios test"),
          }),
        ],
        top: toItem({
          dueOn: null,
          kind: "lesson",
          minutes: LESSON_MINUTES,
          of: "math",
          picture: toPicture("paint-roller"),
          title: t("Paint that matches"),
        }),
      }}
    />
  );
}

const SO_FAR = 0.7;
const RIGHT = 5;

/** A lesson's end, and how far it took the class with what it does together this week. */
export function ClassGoal() {
  const t = useExtracted("schoolDemo");
  const { student } = useCast();

  return (
    <SchoolProviders>
      <OwnStudentProvider student={{ ...ME, name: student }}>
        <div className="flex min-h-dvh flex-col">
          <WorkEnd
            cheer={<BuddyCheer />}
            finished={{ right: RIGHT, waiting: 0, wrong: 1 }}
            goal={{ share: SO_FAR }}
            title={t("Paint that matches")}
          />
          <TaskActionBar>
            <TaskActions>
              <EnterButton onClick={() => null}>{t("Done")}</EnterButton>
            </TaskActions>
          </TaskActionBar>
        </div>
      </OwnStudentProvider>
    </SchoolProviders>
  );
}

/** One adult, one button, no reason asked. Under it, the free line of the reader's own country. */
export function NeedToTalk() {
  const t = useExtracted("schoolDemo");
  const { place } = useSchoolPlace();
  const { helper } = useCast();

  const adult = {
    initials: helper.initials,
    name: helper.full,
    place: t("Room 12"),
    shortName: helper.short,
  };

  return (
    <SchoolProviders>
      <Talk
        first={{
          asked: null,
          helper: adult,
          helpers: [{ ...adult, personId: toId(2) }],
          isAnybodyThere: true,
          lines: place.help ?? [],
        }}
        student={ME}
      />
    </SchoolProviders>
  );
}
