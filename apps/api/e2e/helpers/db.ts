import { prisma } from "@zoonk/db";

export async function cleanupVerifications(email: string): Promise<void> {
  const identifier = `sign-in-otp-${email}`;
  await prisma.verification.deleteMany({ where: { identifier } });
}

export async function disconnectDb(): Promise<void> {
  await prisma.$disconnect();
}
