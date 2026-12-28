import "server-only";
import { type ProfileRole, type TransactionClient, eq, matching, tables } from "@zoonk/db";
import { getPublicBrandWhere } from "../../brands/directory/list-brands";
import { askForBrands, placeKey } from "../brands/ask";
import { changeOwnPage } from "./_utils/change-own-page";
import { differs, hasRoom, ownedRow, wordsAbout } from "./_utils/page-writes";
import { editedWords, wordsOf } from "./_utils/shown-words";
import { type NewRole, type RoleInput } from "./inputs";

type RoleWords = Omit<
  ProfileRole,
  | "confirmedAt"
  | "confirmedById"
  | "createdAt"
  | "emailProvedAt"
  | "id"
  | "isShown"
  | "lookupKey"
  | "refusedOrganizationIds"
  | "userId"
>;

function toWords({ ended, isCurrent, started, ...words }: RoleInput): RoleWords {
  return {
    endedMonth: ended?.month ?? null,
    endedYear: ended?.year ?? null,
    isCurrent,
    kind: words.kind,
    line: words.line,
    organizationId: words.organizationId,
    placeName: words.placeName,
    startedMonth: started?.month ?? null,
    startedYear: started?.year ?? null,
    title: words.title,
  };
}

/** Only a company whose page anyone can open can be picked. */
async function isKnownCompany(tx: TransactionClient, organizationId: string): Promise<boolean> {
  const company = await tx.query.organizations.findFirst({
    columns: { id: true },
    where: { AND: [getPublicBrandWhere()], id: organizationId },
  });

  return company !== undefined;
}

/** The team confirmed these words, and an email proved this company, so neither outlives its own. */
function dropStaleProof({ role, words }: { role: ProfileRole; words: RoleWords }) {
  const { kind, line: _line, organizationId, placeName: _placeName, ...confirmed } = words;
  const isElsewhere = differs(role, { kind, organizationId });

  return {
    ...((isElsewhere || differs(role, confirmed)) && { confirmedAt: null, confirmedById: null }),
    ...(isElsewhere && { emailProvedAt: null }),
  };
}

export async function addPageRole({ id, ...input }: NewRole) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async ({ tx, userId }) => {
    const words = toWords(input);
    const same = await tx.query.profileRoles.findFirst({ where: ownedRow({ id, userId }) });

    if (same) {
      return { changed: false, id, status: "saved" };
    }

    if (words.organizationId && !(await isKnownCompany(tx, words.organizationId))) {
      return { status: "notFound" };
    }

    if (!(await hasRoom(tx, { section: "roles", userId }))) {
      return { status: "full" };
    }

    const [lookupKey] = words.organizationId
      ? []
      : await askForBrands(tx, { places: [words], source: "edit", userId });

    const [added] = await tx
      .insert(tables.profileRoles)
      .values({ ...words, id, isShown: true, lookupKey, userId })
      .onConflictDoNothing()
      .returning({ id: tables.profileRoles.id });

    return added
      ? { changed: true, id, shows: wordsOf("roles", { ...words, id }), status: "saved" }
      : { status: "notFound" };
  });
}

export async function savePageRole({ id, input }: { id: string; input: RoleInput }) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async ({ tx, userId }) => {
    const words = toWords(input);
    const { organizationId } = words;

    const [role] = await tx
      .select()
      .from(tables.profileRoles)
      .where(matching.profileRoles(ownedRow({ id, userId })))
      .for("update");

    if (!role) {
      return { status: "notFound" };
    }

    const isNewCompany = organizationId !== null && organizationId !== role.organizationId;

    if (isNewCompany && !(await isKnownCompany(tx, organizationId))) {
      return { status: "notFound" };
    }

    if (!differs(role, words)) {
      return { changed: false, id, status: "saved" };
    }

    const renamed =
      (role.lookupKey !== null && words.kind === "work" && role.isCurrent !== words.isCurrent) ||
      role.kind !== words.kind ||
      placeKey(role.placeName) !== placeKey(words.placeName);

    const [lookupKey] =
      renamed && !organizationId
        ? await askForBrands(tx, { places: [words], source: "edit", userId })
        : [];

    await tx
      .update(tables.profileRoles)
      .set({
        ...words,
        ...dropStaleProof({ role, words }),
        lookupKey: organizationId ? null : (lookupKey ?? (renamed ? null : role.lookupKey)),
      })
      .where(eq(tables.profileRoles.id, id));

    return {
      changed: true,
      id,
      shows: editedWords("roles", { next: words, row: role }),
      status: "saved",
    };
  });
}
