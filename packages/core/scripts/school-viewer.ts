import { text } from "node:stream/consumers";
import { closeDatabase } from "@zoonk/db";
import {
  getDatabaseUrl,
  getLocalDatabaseUrl,
  isLocalDevelopmentDatabase,
} from "@zoonk/db/local-database";
import { z } from "zod";
import { addSchoolSession } from "../src/schools/_test-utils/school-session";
import { CUSTOMERS } from "../src/schools/seed/seed-customers";
import { SCHOOLS } from "../src/schools/seed/seed-schools";
import { seededId, seededPersonId } from "../src/schools/seed/seeded-ids";
import { type SeededSchool } from "../src/schools/seed/write-school";
import { SCHOOL_SESSION_COOKIE } from "../src/schools/sessions/school-session-token";

function people({ classes, families = [], staff }: SeededSchool) {
  return [
    ...staff.map(({ email, name }) => ({ email, kind: "staff" as const, name })),
    ...families.map(({ email, name }) => ({ email, kind: "family" as const, name })),
    ...classes.flatMap(({ students }) =>
      students.map((name) => ({ email: undefined, kind: "student" as const, name })),
    ),
  ];
}

async function viewer(address: string) {
  const matches = SCHOOLS.flatMap((school) =>
    people(school)
      .filter(
        ({ email, kind, name }) => email === address || `${kind}:${name.join("-")}` === address,
      )
      .map((person) => ({ person, school })),
  );

  const schools = [...new Set(matches.map(({ school }) => school.key))];

  const names = matches.flatMap(({ school }) =>
    people(school).map(({ name }) => name.join(" ").trim()),
  );

  if (address.includes("@")) {
    const customer = CUSTOMERS.find(({ payer }) => payer?.email === address);
    return { names, schools: customer ? [...schools, customer.key] : schools };
  }

  const [match] = matches;

  if (!match || matches.length !== 1 || match.person.kind === "staff") {
    throw new Error("Choose one seeded student or family member.");
  }

  const connection = getDatabaseUrl();

  if (
    !isLocalDevelopmentDatabase(connection) ||
    new URL(connection).pathname !== new URL(getLocalDatabaseUrl()).pathname
  ) {
    throw new Error("School sessions require this checkout's local development database.");
  }

  const { person, school } = match;
  const id = seededPersonId(school.key, person.name);

  const token = await addSchoolSession({
    kind: match.person.kind,
    personId: id,
    schoolId: seededId(school.key, "school"),
  });

  return {
    names,
    schools,
    session: { cookie: SCHOOL_SESSION_COOKIE, id, name: person.name.join(" "), token },
  };
}

const address = z.string().parse(JSON.parse(await text(process.stdin)));
process.stdout.write(JSON.stringify(await viewer(address)));
await closeDatabase();
