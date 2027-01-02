import { LanguageCover } from "./language-cover";
import { readWeeks } from "./read-language";

export async function LanguageClassCover({ classSubjectId }: { classSubjectId: string }) {
  const answer = await readWeeks(classSubjectId);
  const week = answer.status === "ready" ? answer.data.weeks[0] : null;

  return (
    answer.status === "ready" &&
    week && <LanguageCover classSubjectId={classSubjectId} report={answer.data} week={week} />
  );
}
