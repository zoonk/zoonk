"use client";

import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { type getResultSkills } from "@zoonk/core/schools/results/get-results";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { ListGroup, ListRow, ListRowLink } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { GroupRow, ShareBar } from "./share-row";
import { StudentRows } from "./student-rows";
import { useComparedText, useResultText } from "./use-change-text";
import { WritingPoints } from "./writing-points";

type Skills = Extract<Awaited<ReturnType<typeof getResultSkills>>, { status: "ready" }>["data"];
type OneClass = Results["classes"][number];
type Marks = NonNullable<Skills["marks"]>;
type TermName = { key: string; name: string };

/** Each class beside itself last term, by its name and never by its number. */
function Classes({ classes, scale }: { classes: readonly OneClass[]; scale: Scale | null }) {
  const t = useExtracted();
  const toText = useComparedText();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "The groups of students a school teaches.", message: "Classes" })}
      </PageSectionTitle>
      <ListGroup>
        {classes.map((one) => {
          const { now, was } = toText(one, scale);

          return (
            <GroupRow aside={was} key={one.id} name={one.name} share={one.share} value={now} />
          );
        })}
      </ListGroup>
    </PageSection>
  );
}

/** The same grade's average, term after term. */
function Terms({ marks, terms }: { marks: Marks; terms: readonly TermName[] }) {
  const t = useExtracted();
  const toText = useResultText();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over a grade's average in a subject, a row for each term.",
          message: "This year",
        })}
      </PageSectionTitle>
      <ListGroup>
        {marks.terms.map(({ average, key, share }) => (
          <ListRow key={key}>
            <ShareBar
              name={terms.find((one) => one.key === key)?.name ?? key}
              share={share}
              value={toText({ average, scale: marks.scale, share })}
            />
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Who a teacher's marks left short of the pass mark in this term. */
function Below({ marks: { below, pass, scale } }: { marks: Marks }) {
  const t = useExtracted();
  const toText = useResultText();

  return (
    below.length > 0 && (
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "Over the students whose grade is short of the pass mark. {mark} is the mark, such as “6.0”.",
            message: "Didn’t reach {mark}",
            values: { mark: toText({ average: pass, scale, share: null }) },
          })}
        </PageSectionTitle>
        <StudentRows students={below} />
      </PageSection>
    )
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

/** One grade in one subject: its classes, how it went and what it was asked. A single class has nobody beside it. */
export function SquareView({
  classes,
  languages,
  marks,
  scale,
  skills,
  terms,
  toPath,
}: {
  classes: readonly OneClass[];
  languages: string[];
  /** Null where it's looked at by its answers. */
  marks: Marks | null;
  /** What these numbers are on. Null for a share of the questions. */
  scale: Scale | null;
  skills: Skills;
  terms: readonly TermName[];
  toPath: Record<string, string>;
}) {
  return (
    <>
      {classes.length > 1 && <Classes classes={classes} scale={scale} />}
      {marks && marks.terms.length > 1 && <Terms marks={marks} terms={terms} />}
      {marks && <Below marks={marks} />}
      {skills.skills.length > 0 && <SkillRows skills={skills} toPath={toPath} />}
      <WritingPoints languages={languages} points={skills.points} />
    </>
  );
}
