import { getPathsPath } from "@/lib/learning-paths";
import { getPersonPartPath } from "@/lib/person-paths";
import { getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { getStudentWork } from "@zoonk/core/schools/paths/get-paths";
import { getContacts } from "@zoonk/core/schools/people/get-people";
import { type SeenPerson, type SeenStudent } from "@zoonk/core/schools/people/see-person";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { NoAdult } from "./no-adult";

/** What this student needs a hand with first in a subject whoever is reading gives work in, with no path open there. */
async function findNeed({ personId, student }: { personId: string; student: SeenStudent }) {
  if (!student.may.seeLearning) {
    return null;
  }

  const [learning, work] = await Promise.all([
    getStudentLearning({ personId }),
    getStudentWork({ personId }),
  ]);

  if (learning.status !== "ready" || work.status !== "ready" || !work.data.classId) {
    return null;
  }

  const { classId, paths } = work.data;

  const open = new Set(paths.flatMap((path) => (path.isFinished ? [] : [path.classSubjectId])));

  const needs = learning.data.subjects.flatMap(({ classSubjectId, mayGive, skills }) => {
    const [first] = skills;

    return mayGive && classSubjectId && !open.has(classSubjectId) && first?.level === "needsHand"
      ? [
          {
            href: getPathsPath({
              classId,
              classSubjectId,
              personIds: [personId],
              skillId: first.id,
            }),
            name: first.name,
            picture: first.picture,
          },
        ]
      : [];
  });

  return needs[0] ?? null;
}

/** What lets a family that's on file hear from the school: an email, or a yes for somebody who has one. */
async function findWayToHear({ areas, personId }: { areas: SchoolAreas; personId: string }) {
  const contacts = await getContacts({ personId });
  const adults = contacts.status === "ready" ? contacts.data.adults : [];
  const [first, ...others] = adults;

  const hasEmail = adults.some(({ contacts: own }) =>
    own.some(({ channel, isStopped }) => channel === "email" && !isStopped),
  );

  if (hasEmail) {
    const part = areas.custody === "change" ? "can" : "family";
    return { href: getPersonPartPath({ part, personId }), isMissing: false };
  }

  return {
    href:
      first && others.length === 0
        ? getPersonPartPath({ part: "contacts", personId: first.id })
        : getPersonPartPath({ part: "family", personId }),
    isMissing: true,
  };
}

/** A student whose adults are on file, and none of whom the school can write to. */
async function NobodyHears({ areas, personId }: { areas: SchoolAreas; personId: string }) {
  const [t, way] = await Promise.all([getExtracted(), findWayToHear({ areas, personId })]);

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={way.href} size="lg">
            {way.isMissing
              ? t({
                  description:
                    "[button] Opens where an adult of a student's family gets an email to be written to.",
                  message: "Add an email",
                })
              : t({
                  description:
                    "[button] Opens where the school says which adults of a student get its messages.",
                  message: "Choose who gets them",
                })}
          </EnterLink>
        }
        ground="needed"
        picture={getKindPicture("message")}
        title={t({
          description: "Nobody in a student's family has a phone or an email the school can use.",
          message: "Nobody at home gets messages",
        })}
      />
    </CoverShelf>
  );
}

/**
 * The one thing to do for a student, when there is one. What stops the school from reaching home comes first, for whoever
 * can change it. Somebody who can't reads it on the family's card.
 */
export async function PersonCover({
  areas,
  person,
}: {
  areas: SchoolAreas;
  person: SeenPerson & { student: SeenStudent };
}) {
  const t = await getExtracted();
  const { givenName, id: personId, student } = person;

  if (areas.people === "change" && student.classes.length === 0 && !person.hasLeft) {
    return (
      <CoverShelf>
        <SchoolCover
          actions={
            <EnterLink href={getPersonPartPath({ ask: "move", part: "class", personId })} size="lg">
              {t("Put in a class")}
            </EnterLink>
          }
          ground="needed"
          picture={getKindPicture("wall")}
          title={t({
            description: "A student of a school who's in none of its classes.",
            message: "{name} has no class",
            values: { name: givenName },
          })}
        />
      </CoverShelf>
    );
  }

  if (student.hears?.length === 0 && areas.contacts === "change") {
    return student.hasAdults ? (
      <NobodyHears areas={areas} personId={personId} />
    ) : (
      <NoAdult
        action={
          <EnterLink href={getPersonPartPath({ ask: "add", part: "family", personId })} size="lg">
            {t("Add an adult")}
          </EnterLink>
        }
      />
    );
  }

  const need = await findNeed({ personId, student });

  return need ? (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={need.href} size="lg">
            {t({
              description:
                "[button] Opens the learning path a student could be given, to look at first.",
              message: "See the path",
            })}
          </EnterLink>
        }
        ground="needed"
        line={t({
          description: "[skill-level] A student got most of the last questions on a skill wrong.",
          message: "Needs a hand",
        })}
        picture={need.picture ?? getKindPicture("practice")}
        title={need.name}
      />
    </CoverShelf>
  ) : null;
}
