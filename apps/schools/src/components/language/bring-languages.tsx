"use client";

import { getKindPicture } from "@/components/look/kind-stickers";
import { QuestionPage } from "@/components/look/question-page";
import { PlaceBack } from "@zoonk/learn/shell/place-back";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { bringLanguagesAction } from "./bring-action";

function ReportSteps() {
  const t = useExtracted();

  return (
    <details className="mx-auto max-w-sm text-sm">
      <summary className="text-muted-foreground hover:text-foreground cursor-pointer py-3 text-center">
        {t("How do I get them?")}
      </summary>
      <ol className="flex list-decimal flex-col gap-3 ps-6 pt-2">
        <li>{t("Open a class in Duolingo for Schools and go to Students.")}</li>
        <li>{t("Choose a date range and press Export Activity.")}</li>
        <li>{t("Repeat for each class. Choose all the reports here at once.")}</li>
      </ol>
    </details>
  );
}

export function BringLanguages({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [pending, begin] = useTransition();
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);

  function send(files: FileList | null) {
    if (!files?.length || pending) {
      return;
    }

    const form = new FormData();

    for (const file of files) {
      form.append("files", file);
    }

    setError("");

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
    <div
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        send(event.dataTransfer.files);
      }}
    >
      <QuestionPage
        top={<PlaceBack href="/classes" label={t("Classes")} />}
        picture={getKindPicture("worksheet")}
        title={t("Bring your classes from Duolingo")}
        line={t("Each class has a report you can download.")}
      >
        <div className="flex flex-col items-center gap-2">
          <Input
            ref={picker}
            multiple
            className="hidden"
            type="file"
            accept=".csv,.xls,.xlsx,.tsv"
            aria-label={t("Class reports")}
            onChange={(event) => {
              send(event.target.files);
              event.target.value = "";
            }}
          />
          <Button busy={pending} onClick={() => picker.current?.click()}>
            {t("Choose the reports")}
          </Button>
          {error && <p role="alert">{error}</p>}
          <ReportSteps />
        </div>
      </QuestionPage>
    </div>
  );
}
