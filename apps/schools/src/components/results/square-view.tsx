"use client";

import { ClassCircle } from "@/components/look/class-circle";
import { getSubjectPicture } from "@/components/look/kind-stickers";
import { SchoolCover } from "@/components/look/school-cover";
import { type Scale } from "@zoonk/core/schools/places/place-schema";
import { type getResultSkills } from "@zoonk/core/schools/results/get-results";
import { type Results } from "@zoonk/core/schools/results/see-results";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { ListGroup, ListRow } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatShare } from "@zoonk/learn/_utils/percent";
import { LearnLink } from "@zoonk/learn/learn-link";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { SkillCodes } from "../library/skill-codes";
import { isLow } from "./low";
import { ShareBar } from "./share-row";
import { SkillCards } from "./skill-cards";
import { StuckStudents } from "./stuck-students";
import { useComparedText, useResultText } from "./use-change-text";
import { WritingPoints } from "./writing-points";

type Skills = Extract<Awaited<ReturnType<typeof getResultSkills>>, { status: "ready" }>["data"];
/** With its own report, for whoever may see its work. */
type OneClass = Results["classes"][number] & { href?: `/${string}` };
type Marks = NonNullable<Skills["marks"]>;
type TermName = { key: string; name: string };

const CIRCLE = 64;

function OneCircle({ children, href }: { children: React.ReactNode; href?: `/${string}` }) {
  const className = "flex flex-col items-center gap-1.5";

  return href ? (
    <LearnLink
      className={cn(
        className,
        "focus-visible:ring-ring/50 press rounded-xl outline-none focus-visible:ring-[3px]",
      )}
      href={href}
    >
      {children}
    </LearnLink>
  ) : (
    <div className={className}>{children}</div>
  );
}

/** Each class with its number under it, by its name and never in the order of its number. */
function Classes({ classes, scale }: { classes: readonly OneClass[]; scale: Scale | null }) {
  const t = useExtracted();
  const toText = useComparedText();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "The groups of students a school teaches.", message: "Classes" })}
      </PageSectionTitle>
      <ul className="flex flex-wrap gap-x-6 gap-y-4">
        {classes.map((one) => {
          const { now, was } = toText(one, scale);

          return (
            <li key={one.id}>
              <OneCircle href={one.href}>
                <ClassCircle name={one.name} size={CIRCLE} />
                <span className="text-sm font-semibold tabular-nums">
                  {now || t("Too few students to say")}
                </span>
                {was && <span className="text-muted-foreground text-xs tabular-nums">{was}</span>}
              </OneCircle>
            </li>
          );
        })}
      </ul>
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
      <div className="flex flex-col gap-6">
        <h2 className="text-base font-semibold">
          {t({
            description:
              "Over the students whose grade is short of the pass mark. {mark} is the mark, such as “6.0”.",
            message: "Didn’t reach {mark}",
            values: { mark: toText({ average: pass, scale, share: null }) },
          })}
        </h2>
        <StuckStudents students={below} />
      </div>
    )
  );
}

/** What to teach again comes first, whole, with who needs it a press away. The rest of what was asked is under it. */
function AskedSkills({
  skills: { canSeeStudents, skills },
  subjectKey,
  toPath,
}: {
  skills: Skills;
  subjectKey: string;
  toPath: Record<string, string>;
}) {
  const t = useExtracted();
  const toShare = useFormatShare();

  const least = canSeeStudents
    ? skills.find(({ isFine, share }) => isLow(share) && !isFine)
    : undefined;

  const href = least && toPath[least.skillId];

  return (
    <CoverShelf>
      {least && href && (
        <SchoolCover
          actions={
            <EnterLink href={href} size="lg">
              {t({
                description: "[button] Opens the students who need help with a skill.",
                message: "See who needs it",
              })}
            </EnterLink>
          }
          ground="needed"
          line={
            <>
              <SkillCodes className="me-2" codes={least.codes} />
              {t({
                description:
                  "[share] Of a skill: what part of its questions a grade got right, such as “45% right”.",
                message: "{share} right",
                values: { share: toShare(least.share) },
              })}
            </>
          }
          picture={least.picture ?? getSubjectPicture({ subjectKey })}
          title={least.name}
        />
      )}
      <SkillCards
        skills={skills
          .filter((one) => one !== least)
          .map(({ codes, isFine, name, picture, share, skillId }) => ({
            codes,
            href: canSeeStudents ? toPath[skillId] : undefined,
            id: skillId,
            isFine: isFine ?? false,
            name,
            picture,
            share,
          }))}
        subjectKey={subjectKey}
      />
    </CoverShelf>
  );
}

/** One grade in one subject: what it was asked, its classes and how it went. A single class is there to be opened. */
export function SquareView({
  classes,
  languages,
  marks,
  scale,
  skills,
  subjectKey,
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
  subjectKey: string;
  terms: readonly TermName[];
  toPath: Record<string, string>;
}) {
  return (
    <>
      {skills.skills.length > 0 && (
        <AskedSkills skills={skills} subjectKey={subjectKey} toPath={toPath} />
      )}
      {(classes.length > 1 || classes.some(({ href }) => href)) && (
        <Classes classes={classes} scale={scale} />
      )}
      {marks && <Below marks={marks} />}
      {marks && marks.terms.length > 1 && <Terms marks={marks} terms={terms} />}
      <WritingPoints languages={languages} points={skills.points} />
    </>
  );
}
