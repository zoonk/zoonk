import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { getLanguageName } from "@zoonk/utils/languages";

/** A language they learned is named in the language of their page. */
export function getSkillName({
  language,
  skill: { name, targetLanguage },
}: {
  language: string;
  skill: Pick<PublicPerson["skills"][number], "name" | "targetLanguage">;
}): string {
  return (
    name ?? (targetLanguage ? getLanguageName({ targetLanguage, userLanguage: language }) : "")
  );
}
