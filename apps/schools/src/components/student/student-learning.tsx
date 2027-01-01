import { getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { readName } from "@zoonk/core/schools/places/read-name";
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
import { FirstRows } from "../look/first-ones";
import { SubjectPicture } from "../look/picture";
import { type GivePath, listGivePaths } from "./list-give-paths";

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
        <PageSectionTitle className="flex items-center gap-3">
          <SubjectPicture className="size-9 shrink-0" languages={languages} subjectKey={key} />
          {readName({ language, languages, name })}
        </PageSectionTitle>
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
          <FirstRows
            rows={toLearn.map(({ id, name: skillName }) => (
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
          />
        </ListGroup>
      )}
    </PageSection>
  ));
}
