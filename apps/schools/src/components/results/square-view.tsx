"use client";

import { type getResultSkills } from "@zoonk/core/schools/results/get-results";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { ListGroup, ListRow, ListRowLink } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { GroupRow, ShareBar } from "./share-row";
import { getChange } from "./use-change-text";
import { WritingPoints } from "./writing-points";

type Skills = Extract<Awaited<ReturnType<typeof getResultSkills>>, { status: "ready" }>["data"];
type OneClass = Results["classes"][number];

/** Each class beside itself last term, by its name and never by its number. */
function Classes({ classes }: { classes: readonly OneClass[] }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "The groups of students a school teaches.", message: "Classes" })}
      </PageSectionTitle>
      <ListGroup>
        {classes.map((one) => (
          <GroupRow change={getChange(one)} key={one.id} name={one.name} share={one.share} />
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** What was asked, the least known first, since that's what to teach again. */
function SkillRows({
  skills: { canSeeStudents, skills },
  toPath,
}: {
  skills: Skills;
  toPath: Record<string, string>;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "What a school's results are counted by: the questions its students got right.",
          message: "Questions right",
        })}
      </PageSectionTitle>
      <ListGroup>
        {skills.map(({ name, share, skillId }) => {
          const href = toPath[skillId];
          const bar = <ShareBar name={name} share={share} />;

          return canSeeStudents && href ? (
            <ListRowLink href={href} key={skillId}>
              {bar}
            </ListRowLink>
          ) : (
            <ListRow key={skillId}>{bar}</ListRow>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}

/** One grade in one subject: its classes, then what it was asked. A single class has nobody beside it. */
export function SquareView({
  classes,
  languages,
  skills,
  toPath,
}: {
  classes: readonly OneClass[];
  languages: string[];
  skills: Skills;
  toPath: Record<string, string>;
}) {
  return (
    <>
      {classes.length > 1 && <Classes classes={classes} />}
      {skills.skills.length > 0 && <SkillRows skills={skills} toPath={toPath} />}
      <WritingPoints languages={languages} points={skills.points} />
    </>
  );
}
