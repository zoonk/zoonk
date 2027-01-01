"use client";

import { StepPage, type StepSchool } from "@/components/setup/step-page";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { bringLanguagesAction } from "./bring-action";

function ReportSteps({ isForSomeone = false }: { isForSomeone?: boolean }) {
  const t = useExtracted();

  return (
    <QuietDisclosure label={t("How do I get them?")}>
      <ol className="flex list-decimal flex-col gap-3 ps-5">
        <li>{t("Open a class in Duolingo for Schools and go to Students.")}</li>
        <li>{t("Choose a date range and press Export Activity.")}</li>
        <li>
          {isForSomeone
            ? t("Repeat for each class.")
            : t("Repeat for each class. Choose all the reports here at once.")}
        </li>
      </ol>
    </QuietDisclosure>
  );
}

/** For a teacher who has the files and may not bring classes: whom to hand them to. */
export function AskToBring({ names, school }: { names: readonly string[]; school: StepSchool }) {
  const t = useExtracted();
  const who = new Intl.ListFormat(useAppLocale(), { type: "disjunction" }).format(names);

  return (
    <StepPage
      back={{ href: "/classes", label: t("Classes") }}
      line={
        names.length > 0
          ? t({
              description:
                "Under “Bring your classes from Duolingo”, for a teacher who can't add classes. {names} is one to three colleagues who can, such as “Rita Alves or Dana Cole”.",
              message: "Ask {names} to bring them here. Give them each class’s report.",
              values: { names: who },
            })
          : t("Ask whoever runs your school to bring them here. Give them each class’s report.")
      }
      picture="worksheet"
      school={school}
      title={t("Bring your classes from Duolingo")}
    >
      <div className="flex flex-col items-center">
        <ReportSteps isForSomeone />
      </div>
    </StepPage>
  );
}

export function BringLanguages({ school }: { school: StepSchool & { id: string } }) {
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
      const { data } = await safeAsync(() => bringLanguagesAction(school.id, form));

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
      <StepPage
        back={{ href: "/classes", label: t("Classes") }}
        bar={
          <BottomBar>
            <BottomBarActions>
              <EnterButton busy={pending} onClick={() => picker.current?.click()}>
                {t("Choose the reports")}
              </EnterButton>
            </BottomBarActions>
          </BottomBar>
        }
        line={t("Each class has a report you can download.")}
        picture="worksheet"
        school={school}
        title={t("Bring your classes from Duolingo")}
      >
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
        <div className="flex flex-col items-center gap-2">
          {error && <p role="alert">{error}</p>}
          <ReportSteps />
        </div>
      </StepPage>
    </div>
  );
}
