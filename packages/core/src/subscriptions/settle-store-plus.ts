import "server-only";
import { sendPlusTwiceEmail } from "@zoonk/auth/stripe/duplicate-plus-emails";
import { prisma } from "@zoonk/db";

/**
 * Settles what a store save owed (`endWebPlusBesideStore`, `askToCancelSecondStorePlus`). Workflow
 * bridges pass the store chain's owner.
 */
export async function endWebPlusBesideStore(userId: string): Promise<void> {
  const { endWebPlusBesideStorePlus } = await import("@zoonk/auth/stripe/settle-web-plus");
  await endWebPlusBesideStorePlus({ userId });
}

export async function askToCancelSecondStorePlus({
  locale,
  store,
  userId,
}: {
  locale: string;
  store: "apple" | "google";
  userId: string;
}): Promise<void> {
  const user = await prisma.user.findUnique({ select: { email: true }, where: { id: userId } });

  if (user) {
    await sendPlusTwiceEmail({ email: user.email, locale, store });
  }
}
