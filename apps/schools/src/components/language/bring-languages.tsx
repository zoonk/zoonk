"use client";
import { ClassDoubts, NoClassDoubt } from "@/components/setup/class-doubts";
import { GradeDoubts, PairDoubt, SharedNameDoubt } from "@/components/setup/grade-doubts";
import { RowDoubts } from "@/components/setup/row-doubts";
import { SamePersonDoubts } from "@/components/setup/same-person-doubts";
import { useImportChange } from "@/components/setup/use-import-change";
import { answerImportAction, saveImportAction, undoImportAction } from "@/lib/setup-actions";
import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { bringLanguagesAction } from "./bring-action";
import { LanguageField } from "./language-field";
import { type LanguageOptions } from "./language-options";

export function BringLanguages({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [pending, begin] = useTransition();
  const [error, setError] = useState("");

  function send(form: FormData) {
    begin(async () => {
      const { data } = await safeAsync(() => bringLanguagesAction(schoolId, form));

      if (data?.status === "ready") {
        router.push(`/classes/duolingo?list=${data.importId}`);
        return;
      }

      setError(
        data?.status === "big"
          ? t("Choose smaller files.")
          : t("Choose the class reports you downloaded from Duolingo."),
      );
    });
  }

  return (
    <form action={send} className="flex flex-col gap-5">
      <label className="flex flex-col gap-2">
        {t("Class reports")}
        <Input type="file" required multiple accept=".csv,.xls,.xlsx,.tsv" name="files" />
      </label>
      <label className="flex flex-col gap-2">
        {t("How many weeks do they cover?")}
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          placeholder={t("I’m not sure")}
          name="weeks"
        />
      </label>
      <p className="text-muted-foreground">{t("Nobody gets a message.")}</p>
      {error && <p role="alert">{error}</p>}
      <Button busy={pending} type="submit">
        {t("Check the classes")}
      </Button>
    </form>
  );
}

export function CheckLanguages({
  languages,
  schoolId,
  importId,
  seen,
}: {
  schoolId: string;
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
  const { doubts, duolingo = [] } = seen;
  const about = { importId, schoolId };

  function answer(id: string, answers: Partial<ListAnswers>) {
    begin(async () => {
      const { data } = await safeAsync(() => answerImportAction(about, answers));

      if (data?.status === "ready") {
        router.refresh();
      } else {
        failed();
      }
    });
  }

  function save(form: FormData) {
    const selected = Object.fromEntries(
      duolingo.map(({ name }, index) => [name, form.get(String(index))]),
    );

    const sent = { ...about, languages: selected };

    change(
      () => saveImportAction(sent),
      () => router.refresh(),
    );
  }

  const shared = { grades: seen.grades, languages: [userLanguage], onAnswer: answer };
  const count = String(duolingo.length);
  const [first] = duolingo;

  const language =
    first?.targetLanguage && duolingo.every((one) => one.targetLanguage === first.targetLanguage)
      ? getLanguageName({ targetLanguage: first.targetLanguage, userLanguage })
      : null;

  const blocked =
    doubts.classes.length +
      doubts.rows.length +
      doubts.grades.length +
      doubts.noClass +
      doubts.samePerson.length >
      0 ||
    doubts.pair ||
    doubts.sharedName;

  if (seen.state === "saved") {
    return (
      <div className="flex flex-col gap-4">
        <p>{t("Classes added")}</p>
        <Button onClick={() => router.push("/classes")}>{t("See classes")}</Button>
        {seen.undoUntil && (
          <Button
            busy={pending}
            variant="outline"
            onClick={() =>
              change(
                () => undoImportAction(about),
                () => router.replace("/classes/duolingo"),
              )
            }
          >
            {t("Undo")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">
        {language
          ? t("{count} {language} classes from Duolingo", { count, language })
          : t("{count} classes from Duolingo", { count })}
      </h2>
      <p className="text-muted-foreground">{t("Nobody gets a message.")}</p>
      <form className="flex flex-col gap-4" action={save}>
        {duolingo.map(({ name, targetLanguage }, index) => {
          const room = seen.classes.find((one) => one.name === name);

          return (
            <div key={name} className="bg-muted/60 grid gap-2 rounded-xl p-4">
              <h3 className="font-medium">{name}</h3>
              <p className="text-muted-foreground text-sm">{room?.names.join(", ")}</p>
              <LanguageField languages={languages} id={String(index)} initial={targetLanguage} />
            </div>
          );
        })}
        {!blocked && (
          <Button type="submit" busy={pending || answering}>
            {t("Add classes")}
          </Button>
        )}
      </form>
      {doubts.noClass > 0 && <NoClassDoubt {...shared} students={doubts.noClass} />}
      {doubts.pair && <PairDoubt {...shared} doubt={doubts.pair} />}
      {doubts.sharedName && <SharedNameDoubt name={doubts.sharedName.name} onAnswer={answer} />}
      <ClassDoubts {...shared} classes={doubts.classes} />
      <GradeDoubts {...shared} doubts={doubts.grades} />
      <RowDoubts doubts={doubts.rows} onAnswer={answer} />
      <SamePersonDoubts doubts={doubts.samePerson} onAnswer={answer} />
    </div>
  );
}
