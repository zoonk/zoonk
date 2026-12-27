import "server-only";
import { type TypedAddress, askAtDoor, returnToDoor, tryAtDoor } from "../access/address-door";
import { letsStudentsIn } from "../access/grants";
import { getMyAccount } from "../access/my-account";
import { letsInOn } from "../access/school-day";
import { findSchoolsWithStudentEmail } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { sendFamilyCode } from "../families/family-code";
import { readEmails } from "../imports/read-contacts";
import { openChannels } from "../messages/channels/open-channels";
import { getSchoolLanguage } from "../messages/read-message";
import { listWholePerson } from "../people/person-ids";
import { listFamilyAddresses } from "../people/student-emails";
import { startStudentSession } from "../sessions/start-school-session";
import { type StudentSignIn } from "./sign-in-student";

const DOOR = "student-door";

export type DoorSchool = {
  color: string | null;
  crestUrl: string | null;
  id: string;
  name: string;
};

type Place = { emailId: string; language: string; personId: string; school: DoorSchool };

function readTyped(typed: string): string[] {
  return readEmails(typed)
    .slice(0, 1)
    .map(({ address }) => address);
}

/** Where this email is a student's own today, one for each school. Never a parent's or a teacher's. */
async function listPlacesAt(address: string): Promise<Place[]> {
  const schoolIds = await findSchoolsWithStudentEmail(address);
  const now = new Date();

  const places = await Promise.all(
    schoolIds.map((schoolId) =>
      workInSchool(schoolId, async ({ db, school }): Promise<Place | null> => {
        const email = letsStudentsIn(school)
          ? await db.query.studentEmails.findFirst({ where: { address }, with: { person: true } })
          : null;

        if (!email) {
          return null;
        }

        // Written on a record that turned out to be somebody's second one, it opens the one they're kept under.
        const personId = email.person.mergedIntoId ?? email.personId;

        const enrollment = await db.query.enrollments.findFirst({
          columns: { id: true },
          where: { ...letsInOn({ now, schools: [school] }), personId },
        });

        const { color, crestUrl, id, name } = school;

        const childIds = await listWholePerson(db, personId);

        const isFamilys =
          (await listFamilyAddresses(db, { addresses: [address], childIds })).size > 0;

        return enrollment && !isFamilys
          ? {
              emailId: email.id,
              language: getSchoolLanguage(school),
              personId,
              school: { color, crestUrl, id, name },
            }
          : null;
      }),
    ),
  );

  return places
    .flatMap((place) => place ?? [])
    .toSorted((a, b) => a.school.name.localeCompare(b.school.name));
}

/** One code, whichever schools it opens. */
async function sendToStudent({ address, code }: { address: string; code: string }) {
  const places = await listPlacesAt(address);
  const [first] = places;

  if (first) {
    await sendFamilyCode({
      code,
      contact: { address, channel: "email" },
      language: first.language,
      school: places.map(({ school }) => school.name).join(" · "),
    });
  }
}

/** `sent` says only that a student whose school has this email gets a code. */
export async function askAtStudentDoor({
  address,
  attemptId,
}: TypedAddress): Promise<{ status: "cantReach" | "sent" | "tooMany" | "unreadable" }> {
  const addresses = readTyped(address);

  if (addresses.length === 0) {
    return { status: "unreadable" };
  }

  return openChannels().has("email")
    ? askAtDoor({ addresses, attemptId, door: DOOR, send: sendToStudent })
    : { status: "cantReach" };
}

export type StudentCodeAnswer =
  | Exclude<StudentSignIn, { status: "notFound" | "schoolLeft" | "stopped" }>
  | { status: "gone" }
  /** They study at more than one. The same code goes on with the one they pick. */
  | { schools: DoorSchool[]; status: "pickSchool" };

/** The right code opens a student's own page, at the one school or the one they picked. */
export async function passStudentDoor({
  address: typed,
  attemptId,
  code,
  isSharedDevice,
  schoolId,
}: TypedAddress & {
  code: string;
  /** Null asks, once the code was right. */
  isSharedDevice: boolean | null;
  /** The one they picked. Null until there's more than one. */
  schoolId: string | null;
}): Promise<StudentCodeAnswer> {
  // Asked before the code is used up: a school's computer may have a teacher signed in.
  const adult = await getMyAccount();

  if (adult) {
    return { name: adult.name, status: "adultSignedIn" };
  }

  const tried = await tryAtDoor({ addresses: readTyped(typed), attemptId, code, door: DOOR });

  if (tried.status !== "right") {
    return tried;
  }

  const { address } = tried;
  const askAgain = () => returnToDoor({ address, attemptId, code, door: DOOR });
  const places = await listPlacesAt(address);

  if (places.length > 1 && schoolId === null) {
    await askAgain();
    return { schools: places.map(({ school }) => school), status: "pickSchool" };
  }

  const place = schoolId === null ? places[0] : places.find(({ school }) => school.id === schoolId);

  // A guess at an address nobody has comes here too, and hears what any other late code does.
  if (!place) {
    return { status: "gone" };
  }

  if (isSharedDevice === null) {
    await askAgain();
    return { status: "askDevice" };
  }

  const { emailId, personId, school } = place;

  const started = await startStudentSession({
    emailId,
    isSharedDevice,
    personId,
    schoolId: school.id,
  });

  return started.status === "notFound" ? { status: "gone" } : started;
}
