import { prisma } from "@zoonk/db";

export async function cleanupVerifications(email: string): Promise<void> {
  const identifier = `sign-in-otp-${email}`;
  await prisma.orm.public.Verification.where({ identifier }).deleteAndCount();
}
