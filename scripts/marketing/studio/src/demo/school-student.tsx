"use client";

import { SchoolProviders } from "@/components/app/school-providers";
import { PictureStep } from "@/components/enter/picture-step";
import { Talk } from "@/components/safety/talk";
import { StudentDay } from "@/components/student-app/student-day";
import { type DayItem } from "@zoonk/core/schools/student/day-contract";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { useExtracted } from "next-intl";
import { SchoolApp, SchoolRoot } from "./school-app";
import { CLASS_NAME, TODAY, toId, useCast, useSchoolPlace } from "./school-data";

const BUDDY = { kind: "noodle", name: null } as const;
const ME = { buddy: BUDDY, personId: toId(1) };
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

/** One thing to do now, then what's due. */
export function StudentToday() {
  const t = useExtracted("schoolDemo");
  const { language, place } = useSchoolPlace();
  const { student } = useCast();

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
      subject: { id: toId(1), key: subject?.key ?? "", name: subject?.name ?? {} },
      ...item,
    };
  };

  return (
    <SchoolApp at="/today" who="student">
      <SchoolRoot person={{ buddy: BUDDY, name: student }} title={t("Today")}>
        <StudentDay
          hasLessons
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
                  place.subjects.find(({ key }) =>
                    ["english", "language", "portuguese"].includes(key),
                  )?.key ?? "",
                title: t("My street, in 150 words"),
              }),
            ],
            isInClass: true,
            next: [],
            replies: [],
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
              title: t("Paint that matches"),
            }),
          }}
          events={[]}
          goal={null}
          languages={[language]}
          me={ME}
          today={TODAY}
        />
      </SchoolRoot>
    </SchoolApp>
  );
}

const SO_FAR = 0.7;

/** Everything done, and how far the class is with what it does together this week. */
export function ClassGoal() {
  const t = useExtracted("schoolDemo");
  const { language } = useSchoolPlace();
  const { student } = useCast();

  return (
    <SchoolApp at="/today" who="student">
      <SchoolRoot person={{ buddy: BUDDY, name: student }} title={t("Today")}>
        <StudentDay
          hasLessons
          day={{
            catchUp: null,
            due: [],
            isInClass: false,
            next: [],
            replies: [],
            tests: [],
            top: null,
          }}
          events={[]}
          goal={{ share: SO_FAR }}
          languages={[language]}
          me={ME}
          today={TODAY}
        />
      </SchoolRoot>
    </SchoolApp>
  );
}

/** One adult, one button, no reason asked. Under it, the free line of the reader's own country. */
export function NeedToTalk() {
  const t = useExtracted("schoolDemo");
  const { place } = useSchoolPlace();
  const { helper } = useCast();

  return (
    <SchoolApp at="/talk" who="student">
      <PlaceChildPage
        back={{ href: "#", label: t("Today") }}
        measure="column"
        title={t("Need to talk?")}
      >
        <Talk
          first={{
            asked: null,
            helper: {
              initials: helper.initials,
              name: helper.full,
              place: t("Room 12"),
              shortName: helper.short,
            },
            lines: place.help ?? [],
          }}
        />
      </PlaceChildPage>
    </SchoolApp>
  );
}
