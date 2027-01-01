"use client";

import { ClassCircle } from "@/components/look/class-circle";
import { Door, Doors } from "@/components/look/doors";
import { firstQuestion } from "@/components/setup/people-found";
import { RowDoubts } from "@/components/setup/row-doubts";
import { SamePersonDoubts } from "@/components/setup/same-person-doubts";
import { StepBack } from "@/components/setup/step-back";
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
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { AddedLanguages } from "./added-languages";
import { LanguageField } from "./language-field";
import { type LanguageOptions } from "./language-options";

type Period = "month" | "week" | "year";

function ReportPeriod({
  pending,
  onBack,
  save,
  school,
}: {
  pending: boolean;
  onBack: () => void;
  save: (period?: Period) => void;
  school: StepSchool;
}) {
  const t = useExtracted();

  return (
    <StepPage
      wide
      school={school}
      start={<StepBack onBack={onBack} />}
      title={t("How much time do the reports cover?")}
      picture={null}
    >
      <Doors aria-busy={pending}>
        <Door kind="hours" title={t("One week")} open={{ onClick: () => save("week") }} />
        <Door kind="plan" title={t("A month")} open={{ onClick: () => save("month") }} />
        <Door kind="school" title={t("The whole year")} open={{ onClick: () => save("year") }} />
        <Door kind="unknown" title={t("I’m not sure")} open={{ onClick: () => save() }} />
      </Doors>
    </StepPage>
  );
}

export function CheckLanguages({
  languages,
  school,
  importId,
  seen,
}: {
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
  const [askPeriod, setAskPeriod] = useState(false);
  const { doubts, duolingo = [] } = seen;
  const about = { importId, schoolId: school.id };
  const back = { href: "/classes/duolingo", label: t("Choose the reports") };

  const [selected, setSelected] = useState(() =>
    Object.fromEntries(duolingo.map(({ name, targetLanguage }) => [name, targetLanguage ?? ""])),
  );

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

  function save(period?: Period) {
    if (pending) {
      return;
    }

    const sent = { ...about, languages: selected, period };

    change(
      () => saveImportAction(sent),
      () => router.refresh(),
    );
  }

  if (seen.state === "saved") {
    return <AddedLanguages seen={seen} about={about} school={school} />;
  }

  if (askPeriod) {
    return (
      <ReportPeriod
        pending={pending}
        onBack={() => setAskPeriod(false)}
        save={save}
        school={school}
      />
    );
  }

  const shared = { grades: seen.grades, languages: [userLanguage], onAnswer: answer };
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

  const blocked =
    doubts.rows.length > 0 ||
    doubts.samePerson.length > 0 ||
    duolingo.some(({ name }) => !selected[name]);

  const needsPeriod = duolingo.some(
    ({ suggestions, minutes }) =>
      suggestions && Object.values(suggestions).some((goal) => goal !== minutes),
  );

  return (
    <StepPage
      title={t("Does this look right?")}
      picture="wall"
      back={back}
      school={school}
      bar={
        <BottomBar>
          <BottomBarActions>
            <EnterButton
              disabled={blocked || answering}
              busy={pending || answering}
              onClick={() => (needsPeriod ? setAskPeriod(true) : save())}
            >
              {t("Add everyone")}
            </EnterButton>
          </BottomBarActions>
        </BottomBar>
      }
    >
      <ListGroup>
        {duolingo.map(({ name }) => {
          const room = seen.classes.find((one) => one.name === name);

          return (
            <ListRow key={name} className="flex-wrap items-center gap-3 py-3">
              <ClassCircle isNamed name={name} />
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                <ListRowDescription>
                  {t("{count, plural, one {# student} other {# students}}", {
                    count: room?.students ?? 0,
                  })}
                </ListRowDescription>
              </ListRowContent>
              <LanguageField
                room={name}
                initial={selected[name] ?? null}
                languages={languages}
                onChange={(code) => setSelected({ ...selected, [name]: code })}
              />
            </ListRow>
          );
        })}
      </ListGroup>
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
