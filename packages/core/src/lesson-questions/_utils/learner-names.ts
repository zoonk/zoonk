import "server-only";
import { db } from "@zoonk/db";

/** Names are read only to exclude them from outgoing web searches. */
export async function loadLearnerNames(userId: string): Promise<string[]> {
  const user = await db.query.users.findFirst({
    columns: { email: true, name: true, username: true },
    where: { id: userId },
    with: { learningProfile: { columns: { buddyName: true } } },
  });

  if (!user) {
    return [];
  }

  const [emailName] = user.email.split("@");

  return [user.name, user.username, emailName, user.learningProfile?.buddyName].filter(
    (name): name is string => Boolean(name),
  );
}
