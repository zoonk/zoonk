import { getPiecePath, getQuestionShelfPath } from "@/lib/school-paths";
import { type QuestionShelf } from "@zoonk/core/schools/library/get-question-shelf";
import { PictureCard, PictureCards } from "@zoonk/learn/_components/picture-card";
import { useExtracted } from "next-intl";
import { getSubjectPicture } from "../look/kind-stickers";
import { PickInTitle } from "./pick-in-title";
import { SkillCodes } from "./skill-codes";

/** The questions there are for a grade in a subject, by topic. */
export function QuestionShelfView({
  gradeNames,
  languages,
  shelf: { gradeKey, gradeKeys, items, subjectKey, subjects },
}: {
  gradeNames: Record<string, string>;
  /** The school's. */
  languages: readonly string[];
  shelf: Omit<QuestionShelf, "subjects"> & { subjects: { key: string; name: string }[] };
}) {
  const t = useExtracted();

  if (!gradeKey) {
    return <p className="text-muted-foreground text-base">{t("No questions here yet")}</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-2 empty:hidden">
        <PickInTitle
          current={subjectKey ?? ""}
          label={t("Subject")}
          options={subjects.map(({ key, name }) => ({
            href: getQuestionShelfPath({ gradeKey, subjectKey: key }),
            key,
            name,
          }))}
        />
        <PickInTitle
          current={gradeKey}
          label={t("Grade")}
          options={gradeKeys.map((key) => ({
            href: getQuestionShelfPath({ gradeKey: key, subjectKey: subjectKey ?? undefined }),
            key,
            name: gradeNames[key] ?? key,
          }))}
        />
      </div>
      <PictureCards>
        {items.map(({ code, id, picture, questions, title }) => (
          <PictureCard
            key={id}
            open={{
              href: getPiecePath({ gradeKey, isFromBank: true, itemId: id, piece: "questions" }),
            }}
            picture={picture ?? getSubjectPicture({ languages, subjectKey })}
            state={questions > 0 ? "ready" : "waiting"}
            title={title}
          >
            {code && <SkillCodes className="justify-center" codes={[{ code }]} />}
            {questions > 0 &&
              t({
                description: "[assessment-count] How many questions a test has.",
                id: "testQuestions",
                message: "{count, plural, one {# question} other {# questions}}",
                values: { count: questions },
              })}
          </PictureCard>
        ))}
      </PictureCards>
    </div>
  );
}
