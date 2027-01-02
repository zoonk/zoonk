import "server-only";
import { type ContractProduct, db, eq, foundRow, sameAs, tables } from "@zoonk/db";

type Asked = {
  askedFor: string;
  contactEmail: string;
  contactName: string;
  contactPhone: string | null;
  contactRole: string | null;
};

/**
 * Someone wants to talk before paying, so it waits for our team. Asking again before we answered keeps one
 * request, with what they said last. Whoever calls it has checked it isn't a bot.
 */
export async function askForContract({
  asked,
  organizationId = null,
  product,
}: {
  asked: Asked;
  /** From someone who may handle this organization's money, which the caller checked. */
  organizationId?: string | null;
  product: ContractProduct;
}): Promise<{ id: string; isNew: boolean }> {
  const contactEmail = asked.contactEmail.toLowerCase();

  const waiting = await db.query.organizationContracts.findFirst({
    columns: { id: true },
    where: { contactEmail, organizationId: sameAs(organizationId), product, state: "asked" },
  });

  const { id } = await (waiting
    ? db
        .update(tables.organizationContracts)
        .set({ ...asked, contactEmail })
        .where(eq(tables.organizationContracts.id, waiting.id))
        .returning({ id: tables.organizationContracts.id })
        .then(foundRow)
    : db
        .insert(tables.organizationContracts)
        .values({ ...asked, contactEmail, organizationId, product })
        .returning({ id: tables.organizationContracts.id })
        .then(foundRow));

  return { id, isNew: !waiting };
}
