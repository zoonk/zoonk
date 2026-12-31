"use client";

import { ZoonkShelves } from "@/components/courses/shelf/zoonk-shelves";
import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { MyCourses } from "@/components/given/my-courses";
import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import { CertificatesRow } from "@/components/required/certificates-row";
import { readWords } from "@/lib/read-words";
import { LAW_LESSON_MINUTES } from "@zoonk/core/requirements/course-hours";
import { AllowanceProvider } from "@zoonk/learn/_components/allowance-context";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { GoalEntry } from "@zoonk/learn/onboarding/entry/goal-entry";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { OnboardingFrame, OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, TODAY, toId } from "./team-day";
import { TeamPage } from "./team-frame";
import { useMainLaw } from "./team-local";
import { FINCH_HOME, MAYA, OMAR } from "./team-people";

const ignore = () => null;

export function ZoonkCourses() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage at="courses" person={MAYA} title={t("Courses")}>
      <ZoonkShelves
        canStart
        company={ADDRESS}
        has={{}}
        mayGive
        opensOn={null}
        today={new Date(TODAY)}
      />
    </TeamPage>
  );
}

export function GivenCourses() {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const law = useMainLaw();

  const open = [
    { isDone: true, lessons: 5, title: t("How we answer customers") },
    { isDone: false, lessons: 6, title: t("Our woods and fabrics") },
    { isDone: false, lessons: 3, title: t("Load a van so nothing moves") },
  ];

  return (
    <TeamPage at="courses" person={OMAR} title={t("Courses")}>
      <MyCourses
        company={ADDRESS}
        given={[
          {
            dueOn: new Date("2027-01-08"),
            givenId: toId(1),
            isDone: false,
            isExcused: false,
            isRequired: false,
            lessons: 4,
            minutes: 22,
            picture: null,
            title: t("Refunds after 30 days"),
            waitsFor: "practice",
          },
          {
            dueOn: new Date("2027-01-15"),
            givenId: toId(2),
            isDone: false,
            isExcused: false,
            isRequired: true,
            lessons: law.lessons.length,
            minutes: law.lessons.length * LAW_LESSON_MINUTES,
            picture: null,
            title: readWords(law.name, locale),
            waitsFor: "lessons",
          },
        ]}
        open={open.map((course, index) => ({
          ...course,
          dueOn: null,
          givenId: toId(index + open.length),
          isExcused: false,
          isRequired: false,
          minutes: 0,
          picture: null,
          waitsFor: null,
        }))}
        saved={[]}
        today={new Date(TODAY)}
      />
      <CertificatesRow company={ADDRESS} />
      <OwnZoonkRow />
    </TeamPage>
  );
}

const MATERIAL: ComponentProps<typeof GoalEntry>["material"] = {
  asksAccount: false,
  chips: null,
  notices: null,
  onDropFiles: ignore,
  onPaste: () => false,
  onUndo: () => false,
  paperclip: <Paperclip canAttach full={false} onAsk={ignore} onFiles={ignore} />,
};

function OwnStart() {
  return (
    <OnboardingPage backHref="#">
      <OnboardingFrame>
        <GoalEntry
          defaultGoal=""
          error={null}
          goal={useGoalFieldAction({ onSend: ignore })}
          material={MATERIAL}
          signUpHref="#"
        />
      </OnboardingFrame>
    </OnboardingPage>
  );
}

export function OwnCourses() {
  return (
    <DemoLearnProvider>
      <AllowanceProvider allowance={null} coveredBy={FINCH_HOME.name} refresh={ignore}>
        <LearnShell>
          <LearnShellContent>
            <LearnShellMain>
              <OwnStart />
            </LearnShellMain>
          </LearnShellContent>
        </LearnShell>
      </AllowanceProvider>
    </DemoLearnProvider>
  );
}
