import { type ListAnswers } from "@zoonk/core/schools/imports/list-contract";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";

export function LanguageDoubt({
  onAnswer,
}: {
  onAnswer: (id: string, answers: Partial<ListAnswers>) => void;
}) {
  const t = useExtracted();

  return (
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-2 font-medium">{t("What does “Language” mean here?")}</legend>
      <Button variant="outline" onClick={() => onAnswer("language", { language: "learning" })}>
        {t("They’re learning it")}
      </Button>
      <Button variant="outline" onClick={() => onAnswer("language", { language: "home" })}>
        {t("They speak it at home")}
      </Button>
    </fieldset>
  );
}
