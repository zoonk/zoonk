import { getGivePracticePath } from "@/lib/school-paths";
import { getClass, getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { readName } from "@zoonk/core/schools/places/read-name";
import { listSkillsToGive } from "@zoonk/core/schools/work/get-to-give";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { CircleDashedIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

type GivePath = ReturnType<typeof getGivePracticePath>;

/** One skill they don't know yet, which opens practice on it for whoever may give it. */
function SkillRow({
  children,
  give,
  href,
}: {
  children: React.ReactNode;
  /** What opening it does. */
  give: string;
  href: GivePath | undefined;
}) {
  const skill = (
    <>
      <ListRowIcon>
        <CircleDashedIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="font-normal">{children}</ListRowTitle>
      </ListRowContent>
    </>
  );

  return href ? (
    <ListRowLink href={href}>
      {skill}
      <ListRowTrailing className="font-sans">{give}</ListRowTrailing>
    </ListRowLink>
  ) : (
    <ListRow>{skill}</ListRow>
  );
}

type Learning = { key: string; toLearn: readonly { id: string }[] };

/** Where practice on each skill is given to this student, for whoever teaches it and may. */
async function listGivePaths({
  classId,
  personId,
  subjects,
}: {
  classId: string;
  personId: string;
  subjects: readonly Learning[];
}): Promise<Map<string, GivePath>> {
  const seen = await getClass({ classId });

  if (seen.status !== "ready") {
    return new Map();
  }

  const paths = await Promise.all(
    subjects.map(async ({ key, toLearn }) => {
      const classSubjectId = seen.data.subjects.find(
        (subject) => subject.key === key && subject.mayGiveWork,
      )?.id;

      if (!classSubjectId || toLearn.length === 0) {
        return [];
      }

      const skillIds = await listSkillsToGive({
        classSubjectId,
        personIds: [personId],
        skillIds: toLearn.map(({ id }) => id),
      });

      return skillIds.map(
        (skillId) =>
          [
            skillId,
            getGivePracticePath({ classId, classSubjectId, personIds: [personId], skillId }),
          ] as const,
      );
    }),
  );

  return new Map(paths.flat());
}

/**
 * By subject, how many of the skills they met they know, and the ones they don't know yet by name, each a tap from
 * giving them practice on it.
 */
export async function StudentLearning({
  classId,
  personId,
}: {
  classId: string | undefined;
  personId: string;
}) {
  const [t, language, answer] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getStudentLearning({ personId }),
  ]);

  if (answer.status !== "ready") {
    return null;
  }

  const { languages, subjects } = answer.data;

  const givePaths = classId
    ? await listGivePaths({ classId, personId, subjects })
    : new Map<string, GivePath>();

  return subjects.map(({ key, known, met, name, toLearn }) => (
    <PageSection key={key}>
      <PageSectionHeader>
        <PageSectionTitle>{readName({ language, languages, name })}</PageSectionTitle>
        <PageSectionDetail className="flex items-center gap-1.5 font-sans">
          {known === met && <DoneMark className="size-3.5" />}
          {t({
            description: "How many of the skills a student met in one subject they know now.",
            message: "Knows {known, number} of {met, number} skills",
            values: { known, met },
          })}
        </PageSectionDetail>
      </PageSectionHeader>
      {toLearn.length > 0 && (
        <ListGroup>
          {toLearn.map(({ id, name: skillName }) => (
            <SkillRow give={t("Give practice")} href={givePaths.get(id)} key={id}>
              <span className="sr-only">
                {t({
                  description: "Before the name of a skill a student doesn't know yet.",
                  message: "Still learning:",
                })}{" "}
              </span>
              <ItemLine text={skillName} />
            </SkillRow>
          ))}
        </ListGroup>
      )}
    </PageSection>
  ));
}
