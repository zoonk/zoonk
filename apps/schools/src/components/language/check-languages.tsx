"use client";

import { getFirstQuestion } from "@/components/setup/first-question";
import { StepPage, type StepSchool } from "@/components/setup/step-page";
import { useImportChange } from "@/components/setup/use-import-change";
import { answerImportAction, saveImportAction } from "@/lib/setup-actions";
import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ClassCheckRow, useClassLine } from "./class-check-row";
import { ClassCheckSheet } from "./class-check-sheet";
import { type LanguageOptions } from "./language-options";
import { LearnsQuestion, ReadsQuestion } from "./language-questions";
import {
  type Duolingo,
  NO_LANGUAGE,
  type ReadClass,
  type Said,
  readLearned,
} from "./learned-language";
import { listReaders } from "./list-readers";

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
  const { change, pending } = useImportChange();
  const [answering, begin] = useTransition();
  const { doubts } = seen;
  const { classes, hasLanguages } = duolingo;
  const about = { importId, schoolId: school.id };
  const back = { href: "/classes/duolingo", label: t("Choose the reports") };

  const [said, setSaid] = useState<Partial<Record<string, Said>>>({});
  const [openKey, setOpenKey] = useState<string | null>(null);
  const toLine = useClassLine({ duolingo, grades: seen.grades, languages });

  const say = (key: string, more: Said) =>
    setSaid((before) => ({ ...before, [key]: { ...before[key], ...more } }));

  function answer(answers: Partial<ListAnswers>, onDone?: () => void) {
    begin(async () => {
      const { data } = await safeAsync(() => answerImportAction(about, answers));

      if (data?.status === "ready") {
        begin(() => {
          onDone?.();
          router.refresh();
        });
      } else {
        failed();
      }
    });
  }

  const asking = {
    back,
    busy: answering,
    grades: seen.grades,
    isForLanguage: hasLanguages,
    languages: [userLanguage],
    onAnswer: (answers: Partial<ListAnswers>) => answer(answers),
    school,
  };

  const question = getFirstQuestion({ asking, doubts });

  if (question) {
    return question;
  }

  const read = classes.map((one) => ({
    one,
    ...readLearned({ duolingo, languages, one, said: said[one.key] }),
  }));

  const unsaid = read.find(({ missing }) => missing);

  if (unsaid) {
    const { key, name } = unsaid.one;
    const props = { asking, languages, name, onSay: (more: Said) => say(key, more) };

    return unsaid.missing === "to" ? (
      <LearnsQuestion key={key} {...props} />
    ) : (
      <ReadsQuestion duolingo={duolingo} key={key} {...props} />
    );
  }

  const opened = read.find(({ one }) => one.key === openKey);
  const canLearn = ({ isLearning, mayLearn }: ReadClass) => hasLanguages && mayLearn && !isLearning;
  const canRegrade = ({ isHere }: ReadClass) => !isHere && seen.grades.length > 1;

  function save() {
    if (pending || answering) {
      return;
    }

    const sent = Object.fromEntries(read.map(({ learned, one }) => [one.key, learned]));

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
            <EnterButton busy={pending || answering} onClick={save}>
              {t("Add everyone")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
    >
      <ListGroup>
        {read.map(({ learned, one }) => (
          <ClassCheckRow
            key={one.key}
            line={toLine(one, learned)}
            one={one}
            onOpen={canLearn(one) || canRegrade(one) ? () => setOpenKey(one.key) : undefined}
          />
        ))}
      </ListGroup>
      {opened && (
        <ClassCheckSheet
          asking={asking}
          hasGrade={canRegrade(opened.one)}
          key={opened.one.key}
          languages={languages}
          onClose={() => setOpenKey(null)}
          onSave={({ gradeKeys, said: more }) => {
            const { gradeKeys: before, key } = opened.one;

            say(key, more);

            if (gradeKeys.join(" ") === before.join(" ")) {
              setOpenKey(null);
            } else {
              answer({ classes: { [key]: gradeKeys } }, () => setOpenKey(null));
            }
          }}
          one={opened.one}
          readers={listReaders({ languages, readers: duolingo.readers, target: duolingo.teaches })}
          reads={opened.learned?.reads}
          to={canLearn(opened.one) ? (opened.learned?.to ?? NO_LANGUAGE) : null}
        />
      )}
    </StepPage>
  );
}
