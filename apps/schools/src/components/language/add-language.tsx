"use client";
import { getClassPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Flag } from "@zoonk/ui/components/language-flag";
import { getLanguageFlagCode } from "@zoonk/utils/language-flags";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { giveLanguageAction } from "./actions";
import { LanguageField } from "./language-field";
import { type LanguageOptions } from "./language-options";

export function AddLanguage({
  classId,
  languages,
}: {
  classId: string;
  languages: LanguageOptions;
}) {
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
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {["es", "en", "fr", "de", "it", "pt"].map((code) => {
          const flag = getLanguageFlagCode(code);
          const name = languages.find((one) => one.code === code)?.name;

          if (!flag || !name) {
            return null;
          }

          return (
            <Button
              variant={targetLanguage === code ? "default" : "outline"}
              aria-pressed={targetLanguage === code}
              className="h-16"
              key={code}
              onClick={() => setTargetLanguage(code)}
            >
              <Flag className="w-7" code={flag} />
              {name}
            </Button>
          );
        })}
      </div>
      <LanguageField
        key={targetLanguage}
        languages={languages}
        id="language"
        initial={targetLanguage}
        onChange={setTargetLanguage}
      />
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
