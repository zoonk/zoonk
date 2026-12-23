import { getGivePracticePath } from "@/lib/school-paths";
import { type ClassLearningView } from "@zoonk/core/schools/day/get-class-learning";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getExtracted } from "next-intl/server";
import { FaceStack } from "./face";

/** Who needs a hand with the same thing, what they answered, and what to do about it. */
export async function StuckGroup({
  classId,
  classSubjectId,
  group: { choice, personIds, skillId },
  skills,
  students,
}: {
  classId: string;
  classSubjectId: string;
  group: NonNullable<ClassLearningView["group"]>;
  skills: ClassLearningView["skills"];
  students: SeenClass["students"];
}) {
  const t = await getExtracted();
  const people = students.filter(({ personId }) => personIds.includes(personId));
  const skill = skills.find(({ id }) => id === skillId)?.name ?? "";

  return (
    <section
      aria-label={t("Needs a hand")}
      className="ring-border flex flex-col gap-5 rounded-2xl p-5 ring-1 ring-inset sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <div className="flex min-w-0 flex-col gap-3">
        <FaceStack
          people={people.map(({ name, personId }) => ({ initials: name.initials, key: personId }))}
        />
        <span className="sr-only">{people.map(({ name }) => name.short).join(", ")}</span>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-balance">{choice?.misconception ?? skill}</h2>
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
      </div>
      <EnterLink
        className="shrink-0"
        href={getGivePracticePath({ classId, classSubjectId, personIds, skillId })}
        prefetch={false}
        size="lg"
      >
        {t("Give practice")}
      </EnterLink>
    </section>
  );
}
