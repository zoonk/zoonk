"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { MyCourses } from "@/components/given/my-courses";
import { OwnZoonkRow } from "@/components/given/own-zoonk-row";
import {
  SHELF_GRID_CLASS,
  SHELF_NAME_CLASS,
  SHELF_TILE_CLASS,
} from "@/components/library/shelf-tile";
import { CertificatesRow } from "@/components/required/certificates-row";
import { CourseArt, useShelves } from "@/components/shelves";
import { readWords } from "@/lib/read-words";
import { LAW_LESSON_MINUTES } from "@zoonk/core/requirements/course-hours";
import { AllowanceProvider } from "@zoonk/learn/_components/allowance-context";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { GoalEntry } from "@zoonk/learn/onboarding/entry/goal-entry";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { Paperclip } from "@zoonk/learn/onboarding/entry/paperclip";
import { OnboardingFrame, OnboardingPage } from "@zoonk/learn/onboarding/onboarding-frame";
import { LearnShell, LearnShellContent, LearnShellMain } from "@zoonk/learn/shell/learn-shell";
import { SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ComponentProps } from "react";
import { ADDRESS, TODAY, TeamChildPage, TeamPage, toId } from "./team-frame";
import { useMainLaw } from "./team-local";
import { FINCH_HOME, MAYA, OMAR } from "./team-people";

const ignore = () => null;

export function ZoonkCourses() {
  const t = useExtracted("teamDemo");

  return (
    <TeamChildPage at="courses" back={t("Courses")} person={MAYA} title={t("Zoonk’s courses")}>
      <span className="border-input text-muted-foreground flex h-14 items-center gap-3 rounded-2xl border px-4 text-base">
        <SearchIcon aria-hidden="true" className="size-5 shrink-0" />
        {t("Any subject…")}
      </span>
      {/* copied-on-purpose: these courses aren’t written yet, so none of them is a link. */}
      {useShelves().map(({ courses, name }) => (
        <PageSection key={name}>
          <PageSectionTitle>{name}</PageSectionTitle>
          <div className={SHELF_GRID_CLASS}>
            {courses.map((course) => (
              <span className={SHELF_TILE_CLASS} key={course.name}>
                <span className={SHELF_NAME_CLASS}>{course.name}</span>
                <CourseArt art={course.art} />
              </span>
            ))}
          </div>
        </PageSection>
      ))}
    </TeamChildPage>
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
            minutes: 17,
            title: t("Refunds after 30 days"),
            waitsFor: "lessons",
          },
          {
            dueOn: new Date("2027-01-15"),
            givenId: toId(2),
            isDone: false,
            isExcused: false,
            isRequired: true,
            lessons: law.lessons.length,
            minutes: law.lessons.length * LAW_LESSON_MINUTES,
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
          hasAccount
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
