import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { speakMath } from "@zoonk/learn/rich-text/math-speech";
import { useMathWords } from "@zoonk/learn/rich-text/use-spoken-text";
import { AnswerKey, Worksheet } from "@zoonk/print/documents/worksheet";
import { getPaper } from "@zoonk/print/paper";
import { toWorksheetQuestions } from "@zoonk/print/to-questions";
import { useExtracted } from "next-intl";

type School = { crestUrl: string | null; name: string };

function useSpeakMath() {
  const words = useMathWords();
  return (latex: string) => speakMath({ latex, words });
}

/** The worksheet and its answers, each its own document so the answers never land in the students' pile. */
export function SheetPages({
  content: { icons, worksheet },
  details,
  language,
  place,
  school,
}: {
  content: Pick<PlanContent, "icons" | "worksheet">;
  details: string[];
  language: string;
  place: string;
  school: School;
}) {
  const t = useExtracted();
  const speak = useSpeakMath();
  const shared = { details, lang: language, paper: getPaper(place), school, speakMath: speak };

  return (
    <>
      <Worksheet
        {...shared}
        fields={[
          t({
            description: "[profile-or-buddy-name] Where a student writes their name.",
            message: "Name",
          }),
          t("Date"),
        ]}
        id="worksheet"
        questions={toWorksheetQuestions({ exercises: worksheet.exercises, icons })}
        title={worksheet.title}
      />
      <AnswerKey
        {...shared}
        answers={worksheet.exercises.map(({ answer, watch }) => ({
          answer,
          why: watch ?? undefined,
        }))}
        id="answers"
        title={t({
          description: "The page with a worksheet's answers. {title} is the worksheet.",
          message: "Answers: {title}",
          values: { title: worksheet.title },
        })}
      />
    </>
  );
}
