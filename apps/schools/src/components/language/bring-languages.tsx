"use client";

import { StepPage, type StepSchool } from "@/components/setup/step-page";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Input } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { bringLanguagesAction } from "./bring-action";

/** Nobody has the reports in hand yet, so how to get them is the page. */
function ReportSteps() {
  const t = useExtracted();

  const steps = [
    t({
      description: "First of three steps to get a class's report from Duolingo for Schools.",
      message: "Open a class in Duolingo for Schools",
    }),
    t({
      description:
        "Second of three steps to get a class's report. “Students” and “Export Activity” are what Duolingo for Schools calls them.",
      message: "In Students, press Export Activity",
    }),
    t({
      description: "Last of three steps to get a class's report from Duolingo for Schools.",
      message: "Do the same for each class",
    }),
  ];

  return (
    <ol className="divide-border/60 mx-auto flex w-full max-w-sm flex-col divide-y">
      {steps.map((step, index) => (
        <li className="flex items-center gap-4 py-4 text-base" key={step}>
          <span
            aria-hidden="true"
            className="bg-muted grid size-9 shrink-0 place-items-center rounded-full font-medium tabular-nums"
          >
            {index + 1}
          </span>
          {step}
        </li>
      ))}
    </ol>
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
      <ReportSteps />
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
        <ReportSteps />
        {error && (
          <p className="text-center" role="alert">
            {error}
          </p>
        )}
      </StepPage>
    </div>
  );
}
