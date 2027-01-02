import "server-only";
import { nameCourses } from "../classes/name-courses";
import { readName } from "../places/read-name";
import { type SkillLevel } from "../skills/skill-level";
import { toSchoolDay } from "../work/given-rows";
import { nameLessons } from "../work/name-lessons";
import { type ClassTerm } from "./read-class-term";
import { type Piece, toPieceLines } from "./read-pieces";
import { countLevels, nameSkills } from "./see-class-report";

/** One thing a class was given, and how many did it. */
export type PieceRow = {
  day: string;
  done: number;
  /** Everybody's own paths together, which have no title. */
  isPaths: boolean;
  kind: Piece["kind"];
  of: number;
  subject: string;
  title: string;
};

/** How many stand where on one skill. Null for a handful of students, where it isn't the class's own file. */
export type SkillRow = {
  codes: string;
  gettingThere: number | null;
  knows: number | null;
  needsHand: number | null;
  skill: string;
  subject: string;
};

type Whose = { className: string; student: string };

export type StudentRow = Whose & {
  codes: string;
  lastOn: string;
  /** Null after a single answer. */
  level: SkillLevel | null;
  of: number;
  right: number;
  skill: string;
  subject: string;
};

export type ActivityRow = Whose & {
  day: string;
  isDone: boolean;
  kind: Piece["kind"];
  /** Null for what has no right answers, or that this person may not read yet. */
  of: number | null;
  right: number | null;
  subject: string;
  title: string;
};

export const toCodes = (codes: readonly { code: string }[]) =>
  codes.map(({ code }) => code).join(", ");

/** What a class's subjects are called in the language a file is written in, by their ids. */
async function nameSubjects(
  { languages, subjects }: Pick<ClassTerm, "languages" | "subjects">,
  language: string,
): Promise<Map<string, string>> {
  const named = await nameCourses(subjects);
  return new Map(named.map(({ id, name }) => [id, readName({ language, languages, name })]));
}

/** What a class was given, as its page lists it. */
export async function listPieces(term: ClassTerm, language: string): Promise<PieceRow[]> {
  const [subjects, lines] = await Promise.all([
    nameSubjects(term, language),
    nameLessons(toPieceLines(term.pieces).map((line) => ({ ...line, picture: null }))),
  ]);

  return lines.map(({ classSubjectId, day, done, id, kind, of, title }) => ({
    day,
    done,
    isPaths: id === null,
    kind,
    of,
    subject: subjects.get(classSubjectId ?? "") ?? "",
    title,
  }));
}

/** Every skill of a class's term, with how many stand where. */
export async function listClassSkills(term: ClassTerm, language: string): Promise<SkillRow[]> {
  const subjects = await nameSubjects(term, language);
  const skills = await nameSkills(countLevels(term));

  return skills
    .map(({ codes, gettingThere, knows, name, needsHand, subjectId }) => ({
      codes: toCodes(codes),
      gettingThere,
      knows,
      needsHand,
      skill: name,
      subject: subjects.get(subjectId) ?? "",
    }))
    .toSorted((a, b) => a.subject.localeCompare(b.subject) || a.skill.localeCompare(b.skill));
}

/** Each student's skills, in the class's own order, with the codes of their own grade. */
export async function listStudentSkills(
  { className, skills, standings, students, timeZone, ...term }: ClassTerm,
  language: string,
): Promise<StudentRow[]> {
  const subjects = await nameSubjects(term, language);
  const grades = new Set(students.map(({ gradeKey }) => gradeKey));

  const named = await nameSkills(
    [...grades].flatMap((gradeKey) =>
      skills.map(({ classSubjectId, skillId }) => {
        const subject = term.subjects.find(({ id }) => id === classSubjectId);

        return {
          followed: [subject?.followed.get(gradeKey) ?? null],
          gradeKey,
          skillId,
          subjectId: classSubjectId,
        };
      }),
    ),
  );

  const byId = new Map(named.map((skill) => [`${skill.gradeKey}:${skill.skillId}`, skill]));
  const byPerson = Map.groupBy(standings, ({ personId }) => personId);

  return students.flatMap(({ gradeKey, name, personId }) =>
    (byPerson.get(personId) ?? [])
      .flatMap(({ answerIds, answeredAt, level, right, skillId }) => {
        const skill = byId.get(`${gradeKey}:${skillId}`);

        return skill
          ? [
              {
                className,
                codes: toCodes(skill.codes),
                lastOn: toSchoolDay(answeredAt, timeZone),
                level,
                of: answerIds.length,
                right,
                skill: skill.name,
                student: name.full,
                subject: subjects.get(skill.subjectId) ?? "",
              },
            ]
          : [];
      })
      .toSorted((a, b) => a.subject.localeCompare(b.subject) || a.skill.localeCompare(b.skill)),
  );
}

/** Each student with each thing that was for them, done or not. */
export async function listActivities(term: ClassTerm, language: string): Promise<ActivityRow[]> {
  const subjects = await nameSubjects(term, language);
  const pieces = await nameLessons(term.pieces.map((piece) => ({ ...piece, picture: null })));

  return term.students.flatMap(({ enrollmentId, name }) =>
    pieces
      .filter(({ forIds }) => forIds.includes(enrollmentId))
      .map(({ classSubjectId, day, doneIds, kind, scores, title }) => {
        const isDone = doneIds.includes(enrollmentId);
        const score = isDone ? scores.get(enrollmentId) : undefined;

        return {
          className: term.className,
          day,
          isDone,
          kind,
          of: score?.of ?? null,
          right: score?.right ?? null,
          student: name.full,
          subject: subjects.get(classSubjectId) ?? "",
          title,
        };
      }),
  );
}
