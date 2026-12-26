"use client";

import { type getResultSkills } from "@zoonk/core/schools/results/get-results";
import { type Results } from "@zoonk/core/schools/results/see-results";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";
import { useChangeText } from "./use-change-text";

type Skills = Extract<Awaited<ReturnType<typeof getResultSkills>>, { status: "ready" }>["data"];
type OneClass = Results["classes"][number];

/** A name, how far it is, and the number. */
function Bar({
  change,
  name,
  share,
  trailing,
}: {
  /** Since last term. */
  change?: string;
  name: string;
  share: number;
  trailing: string;
}) {
  return (
    <>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
      </ListRowContent>
      {change !== undefined && (
        <span className="text-muted-foreground w-8 shrink-0 self-center text-end font-mono text-xs tabular-nums">
          {change}
        </span>
      )}
      <Meter as="span" className="w-20 shrink-0 self-center sm:w-48">
        <MeterFill as="span" share={share} />
      </Meter>
      <ListRowTrailing className="w-14 justify-end font-mono tabular-nums">
        {trailing}
      </ListRowTrailing>
    </>
  );
}

/** Each class beside itself last term, by its name and never by its number. */
function Classes({ classes }: { classes: readonly OneClass[] }) {
  const t = useExtracted();
  const toShare = useFormatShare();
  const toChange = useChangeText();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "The groups of students a school teaches.", message: "Classes" })}
      </PageSectionTitle>
      <ListGroup>
        {classes.map((one) =>
          one.share === null ? (
            <ListRow key={one.id}>
              <ListRowContent>
                <ListRowTitle>{one.name}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{t("Too few students to say")}</ListRowTrailing>
            </ListRow>
          ) : (
            <ListRow key={one.id}>
              <Bar
                change={toChange(one)}
                name={one.name}
                share={one.share}
                trailing={toShare(one.share)}
              />
            </ListRow>
          ),
        )}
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
  const toShare = useFormatShare();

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
          const bar = <Bar name={name} share={share} trailing={toShare(share)} />;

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
  skills,
  toPath,
}: {
  classes: readonly OneClass[];
  skills: Skills;
  toPath: Record<string, string>;
}) {
  return (
    <>
      {classes.length > 1 && <Classes classes={classes} />}
      {skills.skills.length > 0 && <SkillRows skills={skills} toPath={toPath} />}
    </>
  );
}
