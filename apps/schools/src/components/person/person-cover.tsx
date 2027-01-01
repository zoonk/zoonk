import { listGivePaths } from "@/components/student/list-give-paths";
import { getPersonPartPath } from "@/lib/person-paths";
import { getStudentLearning } from "@zoonk/core/schools/day/get-day";
import { getContacts } from "@zoonk/core/schools/people/get-people";
import { type SeenPerson, type SeenStudent } from "@zoonk/core/schools/people/see-person";
import { type SchoolAreas } from "@zoonk/core/schools/schools/my-schools";
import { CoverShelf } from "@zoonk/learn/_components/cover";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { getExtracted } from "next-intl/server";
import { getKindPicture } from "../look/kind-stickers";
import { SchoolCover } from "../look/school-cover";
import { NoAdult } from "./no-adult";

/** The skill this student needs most that whoever is reading may give practice on. */
async function findStuck({ personId, student }: { personId: string; student: SeenStudent }) {
  const classId = student.classes[0]?.id;

  if (!classId || !student.may.seeLearning) {
    return null;
  }

  const learning = await getStudentLearning({ personId });

  if (learning.status !== "ready") {
    return null;
  }

  const { subjects } = learning.data;
  const paths = await listGivePaths({ classId, personId, subjects });
  const skill = subjects.flatMap(({ toLearn }) => toLearn).find(({ id }) => paths.has(id));
  const href = skill && paths.get(skill.id);

  return href ? { href, name: skill.name } : null;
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
  const t = await getExtracted();
  const way = areas.contacts === "change" ? await findWayToHear({ areas, personId }) : null;

  return (
    <CoverShelf>
      <SchoolCover
        actions={
          way && (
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
          )
        }
        ground="needed"
        line={
          !way &&
          t({
            description:
              "To a teacher, when a student's adults are on file and none of them gets messages.",
            message: "Ask the office to add an email",
          })
        }
        picture={getKindPicture("message")}
        title={t({
          description: "Nobody in a student's family has a phone or an email the school can use.",
          message: "Nobody at home gets messages",
        })}
      />
    </CoverShelf>
  );
}

/** The one thing to do for a student, when there is one: what stops the school from reaching home comes first. */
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

  if (student.hears?.length === 0 && !student.hasAdults) {
    return (
      <NoAdult
        action={
          areas.contacts === "change" && (
            <EnterLink href={getPersonPartPath({ ask: "add", part: "family", personId })} size="lg">
              {t("Add an adult")}
            </EnterLink>
          )
        }
      />
    );
  }

  if (student.hears?.length === 0) {
    return <NobodyHears areas={areas} personId={personId} />;
  }

  const stuck = await findStuck({ personId, student });

  return stuck ? (
    <CoverShelf>
      <SchoolCover
        actions={
          <EnterLink href={stuck.href} size="lg">
            {t({
              description: "[button] Opens the practice there is for a student on one skill.",
              message: "Find {name} practice",
              values: { name: givenName },
            })}
          </EnterLink>
        }
        ground="needed"
        line={t({
          description: "Over the name of a skill a student doesn't know yet.",
          message: "Still learning",
        })}
        picture={getKindPicture("practice")}
        title={stuck.name}
      />
    </CoverShelf>
  ) : null;
}
