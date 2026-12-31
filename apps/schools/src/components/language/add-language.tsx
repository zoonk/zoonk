"use client";
import { getClassPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { giveLanguageAction } from "./actions";
import { LanguageField } from "./language-field";

export function AddLanguage({ classId }: { classId: string }) {
  const [targetLanguage, setTargetLanguage] = useState("");
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  function give(start: "first" | "check") {
    change(() => giveLanguageAction({ classId, start, targetLanguage }), {
      onDone: () => {
        router.push(getClassPath(classId));
        router.refresh();
      },
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <LanguageField id="language" initial={null} onChange={setTargetLanguage} />
      {targetLanguage && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-4 text-lg font-medium">{t("Have they learned it before?")}</legend>
          <Button variant="outline" busy={pending} onClick={() => give("first")}>
            {t("No, start at the beginning")}
          </Button>
          <Button variant="outline" busy={pending} onClick={() => give("check")}>
            {t("Yes, find where each student starts")}
          </Button>
        </fieldset>
      )}
    </div>
  );
}
