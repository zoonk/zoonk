import { getStudentSkillPath } from "@/lib/learning-paths";
import { type getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { readName } from "@zoonk/core/schools/places/read-name";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { SkillCodes } from "../library/skill-codes";
import { FirstRows } from "../look/first-ones";
import { SubjectPicture } from "../look/picture";
import { LevelMark } from "./level-mark";

type Learning = Extract<
  Awaited<ReturnType<typeof getStudentLearning>>,
  { status: "ready" }
>["data"];

type Subject = Learning["subjects"][number];

const MOST = 4;

function SkillRow({
  href,
  skill: { codes, level, name },
}: {
  href: ReturnType<typeof getStudentSkillPath> | undefined;
  skill: Subject["skills"][number];
}) {
  const shown = (
    <>
      <ListRowLeading>
        <LevelMark level={level} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className="font-normal">
            <ItemLine text={name} />
          </ListRowTitle>
        </ListRowContent>
        <SkillCodes codes={codes} />
      </ListRowBody>
    </>
  );

  return href ? <ListRowLink href={href}>{shown}</ListRowLink> : <ListRow>{shown}</ListRow>;
}

/** Every skill a student was asked about, by subject: what needs a hand first, then what they're getting to, then what they know. */
export async function StudentLearning({
  learning: { languages, subjects },
  personId,
}: {
  learning: Learning;
  personId: string;
}) {
  const language = await getAppLocale();

  return subjects.map(({ key, mayOpen, name, skills }) => (
    <PageSection key={key}>
      {/* With one alone, the skills themselves say which. */}
      <PageSectionTitle
        className={cn("flex items-center gap-3", subjects.length === 1 && "sr-only")}
      >
        <SubjectPicture className="size-9 shrink-0" languages={languages} subjectKey={key} />
        {readName({ language, languages, name })}
      </PageSectionTitle>
      <ListGroup>
        <FirstRows
          most={MOST}
          rows={skills.map((skill) => (
            <SkillRow
              href={mayOpen ? getStudentSkillPath({ personId, skillId: skill.id }) : undefined}
              key={skill.id}
              skill={skill}
            />
          ))}
        />
      </ListGroup>
    </PageSection>
  ));
}
