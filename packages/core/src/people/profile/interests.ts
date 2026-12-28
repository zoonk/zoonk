import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { InterestVerb } from "@zoonk/db/enums";
import { normalizeString } from "@zoonk/utils/string";
import { getPublicBrandWhere } from "../../brands/directory/list-brands";
import { changeOwnPage } from "./_utils/change-own-page";
import { differs, findNextPosition, hasRoom, ownedRow, wordsAbout } from "./_utils/page-writes";
import { editedWords, wordsOf } from "./_utils/shown-words";
import { type InterestInput, type NewInterest } from "./inputs";

/** Only something they use is a product. */
function toWords({ line, productId, title, verb }: InterestInput) {
  return { line, productId: verb === InterestVerb.use ? productId : null, title, verb };
}

async function isKnownProduct(tx: TransactionClient, productId: string): Promise<boolean> {
  const product = await tx.query.products.findFirst({
    columns: { id: true },
    where: { archivedAt: { isNull: true }, id: productId, organization: getPublicBrandWhere() },
  });

  return product !== undefined;
}

async function findSameInterest(
  tx: TransactionClient,
  { id, title, userId, verb }: Pick<NewInterest, "id" | "title" | "verb"> & { userId: string },
) {
  const interests = await tx.query.interests.findMany({ where: { userId } });
  const words = normalizeString(title);

  return interests.find(
    (interest) =>
      interest.id === id || (interest.verb === verb && normalizeString(interest.title) === words),
  );
}

export async function addPageInterest({ id, ...input }: NewInterest) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async ({ tx, userId }) => {
    const words = toWords(input);
    const same = await findSameInterest(tx, { ...words, id, userId });

    if (same) {
      return { changed: false, id: same.id, status: "saved" };
    }

    if (!(await hasRoom(tx, { section: "interests", userId }))) {
      return { status: "full" };
    }

    if (words.productId && !(await isKnownProduct(tx, words.productId))) {
      return { status: "notFound" };
    }

    const position = await findNextPosition(tx, { section: "interests", userId });

    const [added] = await tx
      .insert(tables.interests)
      .values({ ...words, id, isShown: true, position, userId })
      .onConflictDoNothing()
      .returning({ id: tables.interests.id });

    return added
      ? { changed: true, id, shows: wordsOf("interests", { ...words, id }), status: "saved" }
      : { status: "notFound" };
  });
}

export async function savePageInterest({ id, input }: { id: string; input: InterestInput }) {
  return changeOwnPage({ about: [wordsAbout(id)], input }, async ({ tx, userId }) => {
    const words = toWords(input);
    const interest = await tx.query.interests.findFirst({ where: ownedRow({ id, userId }) });

    if (!interest) {
      return { status: "notFound" };
    }

    const isNewProduct = words.productId !== interest.productId;

    if (isNewProduct && words.productId && !(await isKnownProduct(tx, words.productId))) {
      return { status: "notFound" };
    }

    if (!differs(interest, words)) {
      return { changed: false, id, status: "saved" };
    }

    // They chose to be named on the last product's page, not on this one's.
    await tx
      .update(tables.interests)
      .set({ ...words, ...(isNewProduct && { onProductPage: false }) })
      .where(eq(tables.interests.id, id));

    return {
      changed: true,
      id,
      shows: editedWords("interests", { next: words, row: interest }),
      status: "saved",
    };
  });
}
