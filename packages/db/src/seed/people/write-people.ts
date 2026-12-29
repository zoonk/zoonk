import { type TransactionClient, eq, foundRow, matching, tables } from "../../index";
import { seedId } from "../_utils/seed-id";
import { seedAccounts } from "../accounts";
import { getSeedPlus } from "../learners/write-user";
import { SEED_PEOPLE, type SeedPerson } from "./people";

const PUBLISHED_AT = new Date("2026-12-01T12:00:00.000Z");
const CODE_LENGTH = 12;

type Writer = { db: TransactionClient; person: SeedPerson; userId: string };

function rowId(person: SeedPerson, row: string): string {
  return seedId(`person:${person.username}:${row}`);
}

function certificateCode(id: string): string {
  return id.replaceAll("-", "").slice(0, CODE_LENGTH).toUpperCase();
}

async function writeUser(db: TransactionClient, person: SeedPerson): Promise<string> {
  const { email, name, pastUsername, username } = person;
  const user = { emailVerified: true, name, role: "member", username };

  const { id } = foundRow(
    await db
      .insert(tables.users)
      .values({ ...user, email })
      .onConflictDoUpdate({ set: user, target: tables.users.email })
      .returning(),
  );

  await seedAccounts(db, { [email]: { id } });

  if (pastUsername) {
    await db
      .insert(tables.pastUsernames)
      .values({ userId: id, username: pastUsername })
      .onConflictDoNothing();
  }

  return id;
}

async function writeProfile({ db, person, userId }: Writer): Promise<void> {
  const { contact, isPublished, isRemoved, isSearchable = true, language, line, place } = person;

  const profile = {
    adultOn: isPublished ? PUBLISHED_AT : null,
    contact: contact ?? null,
    isSearchable,
    language,
    line: line ?? null,
    place: place ?? null,
    publishedAt: isPublished ? PUBLISHED_AT : null,
    removedAt: isRemoved ? PUBLISHED_AT : null,
    removedReason: isRemoved ? ("other" as const) : null,
  };

  await db
    .insert(tables.profiles)
    .values({ ...profile, userId })
    .onConflictDoUpdate({ set: profile, target: tables.profiles.userId });
}

async function writePlus({ db, now, person, userId }: Writer & { now: Date }): Promise<void> {
  if (!person.plus) {
    return;
  }

  const data = getSeedPlus({ now, userId });

  await db
    .insert(tables.subscriptions)
    .values({ id: rowId(person, "subscription"), ...data })
    .onConflictDoUpdate({ set: data, target: tables.subscriptions.id });
}

async function writeWork({
  companyId,
  db,
  person,
  userId,
}: Writer & { companyId: string }): Promise<void> {
  const { projects = [], roles = [] } = person;

  if (roles.length > 0) {
    await db
      .insert(tables.profileRoles)
      .values(
        roles.map(({ atCompany, ended, key, kind, line, placeName, started, title }) => ({
          confirmedAt: atCompany ? PUBLISHED_AT : null,
          endedYear: ended ?? null,
          id: rowId(person, key),
          isCurrent: ended === undefined,
          isShown: true,
          kind,
          line: line ?? null,
          organizationId: atCompany ? companyId : null,
          placeName,
          startedYear: started,
          title,
          userId,
        })),
      );
  }

  if (projects.length > 0) {
    await db
      .insert(tables.projects)
      .values(
        projects.map(({ about, imageUrl, key, line, role, title, url }, position) => ({
          about: about ?? null,
          id: rowId(person, key),
          imageUrl: imageUrl ?? null,
          isShown: true,
          line,
          position,
          roleId: role ? rowId(person, role) : null,
          title,
          url: url ?? null,
          userId,
        })),
      );
  }
}

async function writeCertificates({ db, person, userId }: Writer): Promise<void> {
  const certificates = (person.skills ?? []).flatMap(({ certificate, key, name }) => {
    if (!certificate) {
      return [];
    }

    const { completedOn, lessons, level, targetLanguage, testedOn } = certificate;
    const id = rowId(person, key);
    const isLanguage = targetLanguage !== undefined;
    const topics = { lessonsStudied: lessons, lessonsTestedOut: 0, minutes: lessons * 5 };

    return [
      {
        code: certificateCode(id),
        completedOn: new Date(completedOn),
        courseLevel: isLanguage ? null : ("beginner" as const),
        details: isLanguage
          ? { ...topics, canDo: [] }
          : { ...topics, category: "engineering", topics: [name] },
        id,
        issuedAt: new Date(completedOn),
        key: id,
        kind: isLanguage ? ("languageLevel" as const) : ("course" as const),
        language: person.language,
        level: level ?? null,
        targetLanguage: targetLanguage ?? null,
        testedAt: testedOn ? new Date(testedOn) : null,
        title: isLanguage ? null : name,
        userId,
      },
    ];
  });

  if (certificates.length > 0) {
    await db.insert(tables.certificates).values(certificates);
  }
}

async function writeSkills(writer: Writer): Promise<void> {
  const { db, person, userId } = writer;
  const { skills = [] } = person;

  if (skills.length === 0) {
    return;
  }

  await writeCertificates(writer);

  await db
    .insert(tables.profileSkills)
    .values(
      skills.map(({ certificate, key, name }, position) => ({
        certificateId: certificate ? rowId(person, key) : null,
        id: rowId(person, key),
        isShown: true,
        name: certificate ? null : name,
        position,
        showsTest: Boolean(certificate?.testedOn),
        userId,
      })),
    );

  const uses = skills.flatMap(({ key, projects = [], roles = [] }) => [
    ...projects.map((project) => ({
      projectId: rowId(person, project),
      skillId: rowId(person, key),
    })),
    ...roles.map((role) => ({ roleId: rowId(person, role), skillId: rowId(person, key) })),
  ]);

  if (uses.length > 0) {
    await db.insert(tables.profileSkillUses).values(uses);
  }
}

async function writeRest({ db, person, userId }: Writer): Promise<void> {
  const { interests = [], links = [] } = person;

  if (interests.length > 0) {
    await db
      .insert(tables.interests)
      .values(
        interests.map(({ line, title, verb }, position) => ({
          isShown: true,
          line: line ?? null,
          position,
          title,
          userId,
          verb,
        })),
      );
  }

  if (links.length > 0) {
    await db
      .insert(tables.profileLinks)
      .values(links.map((url, position) => ({ isShown: true, position, url, userId })));
  }
}

/** Writing them again puts back whatever somebody changed on these pages while trying them. */
async function clearPage({ db, person, userId }: Writer): Promise<void> {
  const certificates = (person.skills ?? []).map(({ key }) => rowId(person, key));

  await db.delete(tables.profileSkills).where(eq(tables.profileSkills.userId, userId));
  await db.delete(tables.projects).where(eq(tables.projects.userId, userId));

  await Promise.all([
    db.delete(tables.certificates).where(matching.certificates({ id: { in: certificates } })),
    db.delete(tables.interests).where(eq(tables.interests.userId, userId)),
    db.delete(tables.profileLinks).where(eq(tables.profileLinks.userId, userId)),
    db.delete(tables.profileRoles).where(eq(tables.profileRoles.userId, userId)),
  ]);
}

/** Pages to open at `<name>.zoonk.me` and on Main, in each state one can be in. */
export async function writeSeedPeople(
  db: TransactionClient,
  { companyId, now }: { companyId: string; now: Date },
): Promise<void> {
  await Promise.all(
    SEED_PEOPLE.map(async (person) => {
      const userId = await writeUser(db, person);
      const writer = { db, person, userId };

      await clearPage(writer);
      await Promise.all([writeProfile(writer), writePlus({ ...writer, now }), writeRest(writer)]);
      await writeWork({ ...writer, companyId });
      await writeSkills(writer);
    }),
  );
}
