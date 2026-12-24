"use client";

import { AttendanceScreen } from "@/components/attendance/attendance-screen";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { CheckIcon, ClipboardListIcon, ScanLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "./brand-frame";
import { SchoolApp } from "./school-app";
import {
  CLASS,
  CLASS_ID,
  CLASS_NAME,
  TEACHER,
  TODAY,
  toId,
  toShownName,
  useSchoolPlace,
} from "./school-data";
import { AnswerBars, PageHead, PrintButton, Row, SchoolPage, SkillBar } from "./school-frame";

const STUDENT = "Farah Aziz";

const AWAY = new Set(["Ben Carter", "Rosa Duarte"]);
const LATE = "Omar Khan";
const TOLD = "Rosa Duarte";

/** Everyone starts as here; a tap marks who isn't. */
export function Attendance() {
  const t = useExtracted("schoolDemo");
  const { language, place } = useSchoolPlace();
  const { codes } = place.attendance;
  const keyOf = (meaning: string) => codes.find((code) => code.meaning === meaning)?.key ?? null;

  const slot = { classSubjectId: null, isTaken: false, slot: 1, starts: null, subjectName: null };

  return (
    <SchoolApp at="/today">
      <AttendanceScreen
        back={{ href: "#", label: t("Today") }}
        onDone={() => null}
        roll={{
          canChange: true,
          classId: CLASS_ID,
          className: CLASS_NAME,
          codes: codes.flatMap(({ meaning, ...code }) =>
            meaning === "not-expected" ? [] : [{ ...code, meaning }],
          ),
          day: TODAY,
          every: "day",
          hasCards: language !== "en",
          isOpen: true,
          languages: [language],
          revision: 0,
          schoolId: toId(1),
          seenBy: toId(2),
          slot,
          slots: [slot],
          students: CLASS.map((full, index) => ({
            alerts: [],
            code:
              (AWAY.has(full) && keyOf("unexcused")) || (full === LATE && keyOf("late")) || null,
            enrollmentId: toId(index + 100),
            found: null,
            name: toShownName(full),
            number: index + 1,
            personId: toId(index + 200),
            told: full === TOLD ? { words: null } : null,
          })),
          takenBy: null,
          today: TODAY,
          yearStarts: TODAY,
        }}
      />
    </SchoolApp>
  );
}

/** What to teach again, first. */
export function TestResults() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage
      action={<EnterButton className="w-full">{t("Teach it again")}</EnterButton>}
      current="classes"
      person={TEACHER}
    >
      <PageHead back="6A" end={<PrintButton />}>
        {t("Ratios test")}
      </PageHead>
      <PageSection className="gap-4">
        <PageSectionTitle>{t("Most missed")}</PageSectionTitle>
        <div className="bg-muted/60 flex flex-col gap-5 rounded-2xl p-5">
          <p className="text-lg leading-7 font-medium">
            {t("18 of 24 students walk to school. What percent is that?")}
          </p>
          <AnswerBars
            answers={[
              { count: 9, label: "75%", right: true },
              { count: 11, label: "18%" },
              { count: 3, label: "42%" },
              { count: 1, label: "24%" },
            ]}
            onCard
          />
        </div>
      </PageSection>
      <PageSection className="gap-4">
        <PageSectionTitle>{t("By skill")}</PageSectionTitle>
        <SkillBar name={t("Tables of equal ratios")} share={0.88} />
        <SkillBar name={t("Percent of a number")} share={0.46} />
        <SkillBar name={t("Prices and speeds")} share={0.74} />
      </PageSection>
    </SchoolPage>
  );
}

/** A comment written from the term's record, which it shows. */
export function ReportComment() {
  const t = useExtracted("schoolDemo");

  return (
    <SchoolPage
      action={<EnterButton className="w-full">{t("Looks right")}</EnterButton>}
      current="classes"
      person={TEACHER}
    >
      <PageHead back="6A">{t("Term 2 reports")}</PageHead>
      <div className="flex flex-col gap-5">
        <span className="flex items-center gap-3.5">
          <Face className="size-11 text-sm" name={STUDENT} />
          <span className="text-lg font-semibold tracking-[-0.02em]">{STUDENT}</span>
        </span>
        <p className="ring-border rounded-2xl p-5 text-base leading-7 ring-1 ring-inset">
          {t({
            description:
              "In a drawn screen: a teacher's comment on a student's report. Farah is a girl's name.",
            message:
              "Farah works out ratios quickly and explains her steps out loud, which helps her table. In January she stopped mixing up “per” and “percent”. Next term we’ll practice percent problems with more than one step.",
          })}
        </p>
      </div>
      <PageSection>
        <PageSectionTitle>{t("From the term")}</PageSectionTitle>
        <ListGroup>
          <Row end="90%" icon={ScanLineIcon}>
            {t("Ratios test")}
          </Row>
          <Row
            end={t({
              description: "How many pieces of homework were handed in, of all given.",
              message: "{done} of {all}",
              values: { all: "8", done: "7" },
            })}
            icon={ClipboardListIcon}
          >
            {t("Homework")}
          </Row>
          <Row icon={CheckIcon}>{t("“Per” and “percent”, sorted out")}</Row>
        </ListGroup>
      </PageSection>
    </SchoolPage>
  );
}
