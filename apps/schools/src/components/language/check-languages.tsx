"use client";

import { ClassCircle } from "@/components/look/class-circle";
import { ClassGrade } from "@/components/setup/class-doubts";
import { firstQuestion } from "@/components/setup/people-found";
import { RowDoubts } from "@/components/setup/row-doubts";
import { SamePersonDoubts } from "@/components/setup/same-person-doubts";
import { StepPage, type StepSchool } from "@/components/setup/step-page";
import { useImportChange } from "@/components/setup/use-import-change";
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
} from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { safeAsync } from "@zoonk/utils/error";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { AddedLanguages } from "./added-languages";
import { LanguageField, NO_LANGUAGE, ReaderField } from "./language-field";
import { type LanguageOptions } from "./language-options";
import { listReaders } from "./list-readers";

type Duolingo = NonNullable<SeenImport["duolingo"]>;
type ReadClass = Duolingo["classes"][number];
type Code = LanguageOptions[number]["code"];
/** By class, what was changed from the report: what it learns, and what its students read at home. */
type Picked = { reads: Record<string, string>; to: Record<string, string> };

/** Under the class's name on a phone and beside it on a computer: two lists, and a third or a line across both. */
const ANSWERS_CLASS =
  "grid w-full grid-cols-2 gap-2 empty:hidden sm:w-80 *:data-[slot=native-select-wrapper]:w-full [&>:nth-child(n+3)]:col-span-2";

/** What a class learns with what's picked for it: null without a language, and undefined while it isn't said. */
function readPicked({
  duolingo: { hasLanguages, teaches },
  languages,
  one: { isLearning, key, language, mayLearn },
  picked: { reads, to },
}: {
  duolingo: Duolingo;
  languages: LanguageOptions;
  one: ReadClass;
  picked: Picked;
}): { reads?: SupportedLocale; to: Code } | null | undefined {
  const chosen = to[key] ?? language ?? "";

  if (!hasLanguages || !mayLearn || isLearning || chosen === NO_LANGUAGE) {
    return null;
  }

  const target = languages.find(({ code }) => code === chosen)?.code;
  const said = reads[key] ?? "";
  const reader = isValidLocale(said) && said !== target ? said : undefined;

  if (!target || (target === teaches && !reader)) {
    return undefined;
  }

  return target === teaches ? { reads: reader, to: target } : { to: target };
}

function ClassLanguage({
  duolingo: { readers, teaches },
  languages,
  one: { isLearning, key, language, mayLearn, name },
  onPick,
  picked: { to },
}: {
  duolingo: Duolingo;
  languages: LanguageOptions;
  one: ReadClass;
  onPick: (what: "reads" | "to", code: string) => void;
  picked: Picked;
}) {
  const t = useExtracted();

  if (!mayLearn) {
    return (
      <p className="text-muted-foreground col-span-2 text-sm">
        {t("Comes without a language. Language lessons are for 11 and older.")}
      </p>
    );
  }

  if (isLearning) {
    return null;
  }

  return (
    <>
      <LanguageField
        initial={language}
        languages={languages}
        onChange={(code) => onPick("to", code)}
        room={name}
      />
      {(to[key] ?? language) === teaches && (
        <ReaderField
          onChange={(code) => onPick("reads", code)}
          readers={listReaders({ languages, readers, target: teaches })}
          room={name}
        />
      )}
    </>
  );
}

function useCountLine() {
  const t = useExtracted();

  return ({ isHere, newStudents, students }: ReadClass) => {
    if (isHere && newStudents === 0) {
      return t({
        description: "Under a class of a list, when the school has it with all of these students.",
        message: "Already here",
      });
    }

    return isHere
      ? t("{count, plural, one {# new student} other {# new students}}", { count: newStudents })
      : t("{count, plural, one {# student} other {# students}}", { count: students });
  };
}

export function CheckLanguages({
  duolingo,
  languages,
  school,
  importId,
  seen,
}: {
  duolingo: Duolingo;
  school: StepSchool & { id: string };
  importId: string;
  seen: SeenImport;
  languages: LanguageOptions;
}) {
  const t = useExtracted();
  const userLanguage = useAppLocale();
  const router = useRouter();
  const failed = useChangeSaveFailed();
  const toCount = useCountLine();
  const { change, pending } = useImportChange();
  const [answering, begin] = useTransition();
  const { doubts } = seen;
  const { classes, hasLanguages } = duolingo;
  const about = { importId, schoolId: school.id };
  const back = { href: "/classes/duolingo", label: t("Choose the reports") };

  const [picked, setPicked] = useState<Picked>({ reads: {}, to: {} });

  function answer(_id: string, answers: Partial<ListAnswers>) {
    begin(async () => {
      const { data } = await safeAsync(() => answerImportAction(about, answers));

      if (data?.status === "ready") {
        begin(() => router.refresh());
      } else {
        failed();
      }
    });
  }

  if (seen.state === "saved") {
    return <AddedLanguages seen={seen} about={about} school={school} />;
  }

  const shared = {
    grades: seen.grades,
    isForLanguage: hasLanguages,
    languages: [userLanguage],
    onAnswer: answer,
  };

  const question = firstQuestion({ doubts, shared });

  if (question) {
    return (
      <StepPage back={back} picture="writing" school={school} title={t("Check your list")}>
        <fieldset disabled={answering} aria-busy={answering} className="min-w-0">
          {question}
        </fieldset>
      </StepPage>
    );
  }

  const learned = classes.map((one) => ({
    key: one.key,
    language: readPicked({ duolingo, languages, one, picked }),
  }));

  const blocked =
    doubts.rows.length > 0 ||
    doubts.samePerson.length > 0 ||
    learned.some(({ language }) => language === undefined);

  function save() {
    if (pending) {
      return;
    }

    const sent = Object.fromEntries(learned.map(({ key, language }) => [key, language ?? null]));

    change(
      () => saveImportAction({ ...about, languages: sent }),
      () => router.refresh(),
    );
  }

  return (
    <StepPage
      title={t("Does this look right?")}
      picture="wall"
      back={back}
      school={school}
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton disabled={blocked || answering} busy={pending || answering} onClick={save}>
              {t("Add everyone")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
    >
      <fieldset disabled={answering} aria-busy={answering} className="min-w-0">
        <ListGroup>
          {classes.map((one) => (
            <ListRow key={one.key} className="flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <ClassCircle isNamed name={one.name} />
              <ListRowContent className="min-w-32">
                <ListRowTitle>{one.name}</ListRowTitle>
                <ListRowDescription>{toCount(one)}</ListRowDescription>
              </ListRowContent>
              <div className={ANSWERS_CLASS}>
                {!one.isHere && seen.grades.length > 1 && (
                  <ClassGrade
                    {...shared}
                    classKey={one.key}
                    // A small class follows the grade of the one it's from.
                    key={one.gradeKeys.join(" ")}
                    name={one.name}
                    saved={one.gradeKeys}
                  />
                )}
                {hasLanguages && (
                  <ClassLanguage
                    duolingo={duolingo}
                    languages={languages}
                    one={one}
                    onPick={(what, code) =>
                      setPicked((before) => ({
                        ...before,
                        [what]: { ...before[what], [one.key]: code },
                      }))
                    }
                    picked={picked}
                  />
                )}
              </div>
            </ListRow>
          ))}
        </ListGroup>
      </fieldset>
      <fieldset
        disabled={answering}
        aria-busy={answering}
        className="flex min-w-0 flex-col gap-5 empty:hidden"
      >
        <RowDoubts doubts={doubts.rows} onAnswer={answer} />
        <SamePersonDoubts doubts={doubts.samePerson} onAnswer={answer} />
      </fieldset>
      <p className="text-muted-foreground text-center">{t("Nobody gets a message.")}</p>
    </StepPage>
  );
}
