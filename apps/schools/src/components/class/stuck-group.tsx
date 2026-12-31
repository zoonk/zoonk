import { getAskPath, getGivePracticePath, getSkillPlanPath } from "@/lib/school-paths";
import { type ClassLearningView } from "@zoonk/core/schools/day/get-class-learning";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { useExtracted } from "next-intl";
import { StudentNames } from "./student-names";

/** Who made the same mistake, what they answered, and what to do about it. */
export function StuckGroup({
  classSubjectId,
  group: { choice, personIds, skillId },
  hasPractice,
  seen: { id: classId, may, students },
  skills,
}: {
  classSubjectId: string;
  group: NonNullable<ClassLearningView["group"]>;
  /** Without any, what helps is teaching it again. */
  hasPractice: boolean;
  seen: Pick<SeenClass, "id" | "may" | "students">;
  skills: ClassLearningView["skills"];
}) {
  const t = useExtracted();
  const skill = skills.find(({ id }) => id === skillId)?.name ?? "";
  const getPath = hasPractice ? getGivePracticePath : getSkillPlanPath;

  return (
    <section
      aria-label={t("Needs a hand")}
      className="ring-border flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-base font-medium text-balance">
          <StudentNames
            students={students.filter(({ personId }) => personIds.includes(personId))}
          />
        </h2>
        <p className="text-sm">{choice?.misconception ?? skill}</p>
        <p className="text-muted-foreground text-sm">
          {choice
            ? t({
                description:
                  "What some students answered: {question} is what they were asked and {picked} the wrong answer they all gave.",
                message: "{question} They said {picked}",
                values: { picked: `“${choice.picked}”`, question: choice.question },
              })
            : t("Two wrong answers in a row")}
        </p>
      </div>
      {may.giveWork && (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page.
        <EnterLink
          className="shrink-0"
          href={getPath({ classId, classSubjectId, personIds, skillId })}
          prefetch={false}
          size="lg"
        >
          {hasPractice ? t("Give practice") : t("Teach it again")}
        </EnterLink>
      )}
      {/* Whoever stands in for their teacher gives nothing to take home, and can ask it again in class. */}
      {!may.giveWork && may.askRoom && (
        // oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page.
        <EnterLink
          className="shrink-0"
          href={getAskPath({ classId, skillId, subjectId: classSubjectId })}
          prefetch={false}
          size="lg"
        >
          {t({
            description:
              "[button] Asks the whole class questions on a skill some students are missing.",
            message: "Practice with the class",
          })}
        </EnterLink>
      )}
    </section>
  );
}
