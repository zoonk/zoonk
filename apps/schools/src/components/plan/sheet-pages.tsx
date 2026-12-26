import { CLASS_EXERCISES } from "@zoonk/ai/tasks/schools/class-exercises";
import { type PlanContent } from "@zoonk/core/schools/library/plan-content";
import { type PublicPlan } from "@zoonk/core/schools/library/public-codes";
import { speakMath } from "@zoonk/learn/rich-text/math-speech";
import { useMathWords } from "@zoonk/learn/rich-text/use-spoken-text";
import { AnswerKey, Worksheet } from "@zoonk/print/documents/worksheet";
import { toWorksheetQuestions } from "@zoonk/print/to-questions";
import { getPaper } from "@zoonk/utils/paper-size";
import { useExtracted } from "next-intl";

type SheetProps = {
  details: string[];
  language: string;
  place: string;
  school: { crestUrl: string | null; name: string };
};

function useSharedProps({ details, language, place, school }: SheetProps) {
  const words = useMathWords();

  return {
    details,
    // Each counts its own pages: a student's don't say there's one more, which is the answers.
    isInSet: true,
    lang: language,
    paper: getPaper(place),
    school,
    speakMath: (latex: string) => speakMath({ latex, words }),
  };
}

/** The worksheet as its students get it. */
export function StudentPages({
  content: { icons, worksheet },
  ...sheet
}: SheetProps & { content: Pick<PublicPlan["content"], "icons" | "worksheet"> }) {
  const t = useExtracted();
  const shared = useSharedProps(sheet);

  return (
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
      lineAfter={CLASS_EXERCISES}
      questions={toWorksheetQuestions({ exercises: worksheet.exercises, icons })}
      title={worksheet.title}
    />
  );
}

/** The worksheet and its answers, each its own document so the answers never land in the students' pile. */
export function SheetPages({
  content,
  ...sheet
}: SheetProps & { content: Pick<PlanContent, "icons" | "worksheet"> }) {
  const t = useExtracted();
  const shared = useSharedProps(sheet);
  const { exercises, title } = content.worksheet;

  return (
    <>
      <StudentPages content={content} {...sheet} />
      <AnswerKey
        {...shared}
        answers={exercises.map(({ answer, watch }) => ({ answer, why: watch ?? undefined }))}
        id="answers"
        title={t({
          description: "The page with a worksheet's answers. {title} is the worksheet.",
          message: "Answers: {title}",
          values: { title },
        })}
      />
    </>
  );
}
