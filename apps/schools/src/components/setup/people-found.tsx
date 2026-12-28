"use client";

import { answerImportAction, saveImportAction } from "@/lib/setup-actions";
import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted, useFormatter } from "next-intl";
import { useState, useTransition } from "react";
import { ClassDoubts, NoClassDoubt } from "./class-doubts";
import { EmailDoubt, GradeDoubts, PairDoubt, SharedNameDoubt } from "./grade-doubts";
import { RowDoubts } from "./row-doubts";
import { SamePersonDoubts } from "./same-person-doubts";
import { StepPage, type StepSchool } from "./step-page";
import { useImportChange } from "./use-import-change";

function Counts({ counts }: Pick<SeenImport, "counts">) {
  const t = useExtracted();
  const format = useFormatter();

  const shown = [
    {
      count: counts.students,
      name: t("{count, plural, one {student} other {students}}", { count: counts.students }),
    },
    {
      count: counts.classes,
      name: t("{count, plural, one {class} other {classes}}", { count: counts.classes }),
    },
    { count: counts.staff, name: t("staff") },
    {
      count: counts.families,
      name: t("{count, plural, one {parent} other {parents}}", { count: counts.families }),
    },
  ].filter(({ count }) => count > 0);

  return (
    <div className="grid grid-cols-2 gap-6 sm:flex sm:gap-12">
      {shown.map(({ count, name }) => (
        <span className="flex flex-col gap-1" key={name}>
          <BigQuantity>{format.number(count)}</BigQuantity>
          <span className="text-muted-foreground text-sm">{name}</span>
        </span>
      ))}
    </div>
  );
}

/** Each class with who's in it, so a list read wrong is seen before it's saved. */
function Classes({ classes }: Pick<SeenImport, "classes">) {
  return (
    <ListGroup className="empty:hidden">
      {classes.map(({ key, name, names, students }) => (
        <ListRow className="items-center" key={key}>
          <ListRowContent className="py-2.5">
            <ListRowTitle>{name}</ListRowTitle>
            <ListRowDescription className="truncate">{names.join(", ")}</ListRowDescription>
          </ListRowContent>
          <ListRowTrailing>{students}</ListRowTrailing>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** What stays behind, for someone who expected to see it. */
function LeftBehind({
  alone,
  keepsRecords,
  left,
  leftOut,
  unreadPhones,
}: SeenImport & { alone: boolean }) {
  const t = useExtracted();

  const lines = [
    !keepsRecords &&
      !alone &&
      t(
        "First names and classes for now. Bring the same list again once your school is confirmed, and the rest fills in.",
      ),
    left > 0 &&
      t("{count, plural, one {# person who left} other {# people who left}}", { count: left }),
    leftOut.length > 0 && t("Columns we didn’t need: {columns}", { columns: leftOut.join(", ") }),
    unreadPhones.length > 0 &&
      t("Phones we couldn’t read: {phones}", { phones: unreadPhones.join(", ") }),
  ].filter((line) => line !== false);

  return (
    lines.length > 0 && (
      <ul className="text-muted-foreground flex flex-col gap-1.5 text-sm">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    )
  );
}

export function PeopleFound({
  alone,
  importId,
  languages,
  school,
  schoolId,
  seen,
}: {
  /** A teacher with no school behind them, which nobody confirms. */
  alone: boolean;
  importId: string;
  languages: readonly string[];
  school: StepSchool;
  schoolId: string;
  seen: SeenImport;
}) {
  const t = useExtracted();
  const router = useRouter();
  const onFailed = useChangeSaveFailed();
  /** Answered ones leave at once, and come back when the answer didn't save. */
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set());
  const [, startAnswering] = useTransition();
  const { change, pending: isSaving } = useImportChange();
  const { doubts } = seen;

  function answer(id: string, answers: Partial<ListAnswers>) {
    setAnswered((before) => new Set([...before, id]));

    const forget = () => setAnswered((before) => new Set([...before].filter((one) => one !== id)));

    startAnswering(async () => {
      const { data } = await safeAsync(() => answerImportAction({ importId, schoolId }, answers));

      if (data?.status !== "ready") {
        forget();
        onFailed();
        return;
      }

      // Together with the page that no longer asks, so the question never flashes back.
      startAnswering(() => {
        router.refresh();
        forget();
      });
    });
  }

  const save = () =>
    change(
      () => saveImportAction({ importId, schoolId }),
      () => router.push("/today"),
    );

  const shared = { grades: seen.grades, languages, onAnswer: answer };
  const classes = doubts.classes.filter(({ key }) => !answered.has(key));
  const grades = doubts.grades.filter(({ key }) => !answered.has(`grades ${key}`));

  const isWaiting =
    doubts.pair !== null ||
    doubts.sharedName !== null ||
    doubts.emails !== null ||
    doubts.noClass > 0 ||
    doubts.classes.length + doubts.grades.length > 0;

  return (
    <StepPage
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton busy={isSaving} disabled={isWaiting} onClick={save}>
              {t("Add everyone")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
      school={school}
      title={t("We read your list")}
    >
      <Counts counts={seen.counts} />
      {!isWaiting && <Classes classes={seen.classes} />}
      {doubts.noClass > 0 && !answered.has("rest") && (
        <NoClassDoubt {...shared} students={doubts.noClass} />
      )}
      {doubts.pair && !answered.has("pair") && <PairDoubt {...shared} doubt={doubts.pair} />}
      {doubts.sharedName && !answered.has("name") && (
        <SharedNameDoubt name={doubts.sharedName.name} onAnswer={answer} />
      )}
      {doubts.emails && !answered.has("emails") && (
        <EmailDoubt email={doubts.emails} onAnswer={answer} />
      )}
      <ClassDoubts {...shared} classes={classes} />
      <GradeDoubts {...shared} doubts={grades} />
      <SamePersonDoubts
        doubts={doubts.samePerson.filter(({ id }) => !answered.has(id))}
        onAnswer={answer}
      />
      <RowDoubts doubts={doubts.rows.filter(({ id }) => !answered.has(id))} onAnswer={answer} />
      <LeftBehind alone={alone} {...seen} />
    </StepPage>
  );
}
