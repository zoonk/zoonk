"use client";

import { getClassReportPath, getReportSkillPath } from "@/lib/class-paths";
import { getGivenPath, getTestPath } from "@/lib/school-paths";
import { usePickedPath } from "@/lib/use-picked-path";
import { readName } from "@zoonk/core/schools/places/read-name";
import { type ClassReport } from "@zoonk/core/schools/results/see-class-report";
import { ListGroup, ListRowLink } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { useExtracted } from "next-intl";
import { SkillCodes } from "../library/skill-codes";
import { FirstRows } from "../look/first-ones";
import { getKindPicture } from "../look/kind-stickers";
import { PickSelect } from "../look/pick-select";
import { TermSelect } from "../marks/term-select";
import { LevelBar, LevelKey } from "./level-bar";
import { NoResults } from "./no-results";

const MOST_SKILLS = 12;

type Piece = ClassReport["pieces"][number];
type Skill = ClassReport["skills"][number];

/** A number and the one word under it. */
function Count({ children, value }: { children: string; value: string }) {
  return (
    <div className="flex flex-col">
      <BigQuantity>{value}</BigQuantity>
      <span className="text-muted-foreground text-sm">{children}</span>
    </div>
  );
}

function PieceRow({ piece: { done, id, kind, of, picture, title } }: { piece: Piece }) {
  const t = useExtracted();

  const own = {
    open: id ? { href: kind === "test" ? getTestPath(id) : getGivenPath(id) } : undefined,
    picture: picture ?? getKindPicture(kind),
    title,
  };

  const paths = {
    open: undefined,
    picture: getKindPicture("goal"),
    title: t({
      description:
        "In a list of a class's work: what some students do beside the class, each on their own.",
      message: "Their own paths",
    }),
  };

  return (
    <PictureRow {...(id ? own : paths)}>
      {t({
        description: "How many students did something, of everybody it's for.",
        message: "{count, number} of {of, number}",
        values: { count: done, of },
      })}
    </PictureRow>
  );
}

/** A skill, its official code, and how many stand where. It opens who. */
function SkillRow({
  href,
  skill: { codes, name, ...counts },
}: {
  href: `/${string}`;
  skill: Skill;
}) {
  return (
    <ListRowLink href={href}>
      <span className="flex min-w-0 flex-1 flex-col gap-2 py-3.5">
        <span className="flex items-baseline justify-between gap-3">
          <span className="long-words text-sm font-medium text-balance">{name}</span>
          <SkillCodes className="shrink-0" codes={codes.slice(0, 1)} />
        </span>
        <LevelBar counts={counts} />
      </span>
    </ListRowLink>
  );
}

function Skills({
  classId,
  report: { skills, subjectId, termKey },
}: {
  classId: string;
  report: ClassReport;
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "[school-learning] One of two parts of a class's report: what its students know. The other is “Use”.",
          id: "schoolLearning",
          message: "Learning",
        })}
      </PageSectionTitle>
      <LevelKey />
      <ListGroup>
        <FirstRows
          most={MOST_SKILLS}
          rows={skills.map((skill) => (
            <SkillRow
              href={getReportSkillPath(classId, { skillId: skill.skillId, subjectId, termKey })}
              key={skill.skillId}
              skill={skill}
            />
          ))}
        />
      </ListGroup>
    </PageSection>
  );
}

const ALL = "all";

/** One term of a class on one page: who took part, and what they know of what it asked. Nobody's name is on it. */
export function ClassReportView({
  classId,
  report,
  termLabel,
}: {
  classId: string;
  report: ClassReport;
  /** What this place calls a term. */
  termLabel: string;
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const { languages, pieces, skills, students, subjectId, subjects, termKey, terms, took } = report;

  const { isOpening, pick, picked } = usePickedPath(
    { subjectId: subjectId ?? ALL, termKey },
    (next) =>
      getClassReportPath(classId, {
        subjectId: next.subjectId === ALL ? null : next.subjectId,
        termKey: next.termKey,
      }),
  );

  const say = (name: ClassReport["terms"][number]["name"]) =>
    readName({ language, languages, name });

  return (
    <>
      {(terms.length > 1 || subjects.length > 1) && (
        <div className="flex flex-wrap items-center gap-2">
          {terms.length > 1 && (
            <TermSelect
              isOpening={isOpening}
              label={termLabel}
              onPick={pick}
              termKey={picked.termKey}
              terms={terms.map(({ key, name }) => ({ key, name: say(name) }))}
            />
          )}
          {subjects.length > 1 && (
            <PickSelect
              isOpening={isOpening}
              label={t("Subject")}
              onPick={(next) => pick({ subjectId: next })}
              options={[
                {
                  key: ALL,
                  name: t({
                    description: "In a list of a class's subjects: all of them together.",
                    message: "Every subject",
                  }),
                },
                ...subjects.map(({ id, name }) => ({ key: id, name: say(name) })),
              ]}
              value={picked.subjectId}
            />
          )}
        </div>
      )}
      {pieces.length > 0 ? (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "[noun] One of two parts of a class's report: who did its work. The other is “Learning”.",
              message: "Use",
            })}
          </PageSectionTitle>
          <div className="flex gap-10 pb-2">
            <Count
              value={t({
                description: "How many students did something, of everybody it's for.",
                message: "{count, number} of {of, number}",
                values: { count: took, of: students },
              })}
            >
              {t({
                description:
                  "Under how many students of a class did some of its work, such as “26 of 28”.",
                message: "took part",
              })}
            </Count>
            <Count value={String(pieces.length)}>
              {t({
                description:
                  "Under how many things a class was given to do in a term. The number is above it.",
                message: "{count, plural, one {activity} other {activities}}",
                values: { count: pieces.length },
              })}
            </Count>
          </div>
          <ListGroup>
            <FirstRows
              rows={pieces.map((piece) => (
                <PieceRow key={piece.id ?? "paths"} piece={piece} />
              ))}
            />
          </ListGroup>
        </PageSection>
      ) : (
        <NoResults />
      )}
      {skills.length > 0 && <Skills classId={classId} report={report} />}
    </>
  );
}
