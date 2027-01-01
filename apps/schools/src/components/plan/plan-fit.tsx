import { getItemStanding } from "@zoonk/core/schools/library/get-item-standing";
import { type PlanPage } from "@zoonk/core/schools/teaching/get-plan";
import { type PlanClass } from "@zoonk/core/schools/teaching/see-plan";
import { FitRows } from "./fit-rows";

/**
 * Who in the class needs it another way, and what the class knows of what comes before. Their names come from the
 * class's own work, and never from a guess: with none, it only says what to do.
 */
export async function PlanFit({
  page: { content, item, otherLanguages, shared },
  schoolClass: { classSubjectId, gradeKey, students: classSize, taughtItemIds },
}: {
  page: PlanPage;
  schoolClass: PlanClass;
}) {
  if (!content || !shared) {
    return null;
  }

  const { behind, languages, skills } = await getItemStanding({
    classSubjectId,
    itemId: item.id,
    taughtItemIds,
  });

  return (
    <FitRows
      ahead={content.plan.ahead}
      // When it's most of the class, it's how the class goes, and nobody's name.
      behind={behind.length * 2 < classSize ? behind : []}
      gradeKey={gradeKey}
      harder={content.plan.behind}
      itemId={item.id}
      language={shared.language}
      languages={languages.flatMap(({ language, students }) => {
        const plan = otherLanguages.find((other) => other.language === language);
        return plan ? [{ ...plan, students }] : [];
      })}
      skills={skills}
      subjectId={classSubjectId}
    />
  );
}
