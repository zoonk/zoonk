import "server-only";
import { prisma } from "@zoonk/db";

/** Names are read only to exclude them from outgoing web searches. */
export async function loadLearnerNames(userId: string): Promise<string[]> {
  const user = await prisma.orm.public.User.where({ id: userId })
    .select("email", "name", "username")
    .include("learningProfile", (learningProfile) => learningProfile.select("buddyName"))
    .first();

  if (!user) {
    return [];
  }

  const [emailName] = user.email.split("@");

  return [user.name, user.username, emailName, user.learningProfile?.buddyName].filter(
    (name): name is string => Boolean(name),
  );
}
