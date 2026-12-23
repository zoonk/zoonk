import "server-only";
import { type ContractProduct, prisma } from "@zoonk/db";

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

  const waiting = await prisma.organizationContract.findFirst({
    select: { id: true },
    where: { contactEmail, organizationId, product, state: "asked" },
  });

  const { id } = await (waiting
    ? prisma.organizationContract.update({
        data: { ...asked, contactEmail },
        select: { id: true },
        where: { id: waiting.id },
      })
    : prisma.organizationContract.create({
        data: { ...asked, contactEmail, organizationId, product },
        select: { id: true },
      }));

  return { id, isNew: !waiting };
}
