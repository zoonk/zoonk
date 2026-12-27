import "server-only";
import { sendSchoolJoinRequest } from "@zoonk/auth/school-emails";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { logWarning } from "@zoonk/utils/logger";
import { getBaseUrl } from "@zoonk/utils/origin";
import { ADMIN_URL } from "@zoonk/utils/url";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getSchoolTag } from "../access/school-tags";
import { getSignedInAdult } from "../access/signed-in-adult";
import { workInSchool } from "../access/work-in-school";
import { keepJoinAsk } from "../invitations/join-asks";
import { SCHOOLS_TEAM } from "../plans/ask-to-talk";
import { findDeciders } from "../roles/find-deciders";

type Answer = { status: "asked" | "notFound" | "signedOut" };

/** With nobody in the school yet, our team answers, beside the town that added it. It waits in Admin's Schools too. */
async function askOurTeam({
  account: { email, name },
  school,
  userId,
}: {
  account: { email: string; name: string };
  school: { id: string; name: string };
  userId: string;
}): Promise<void> {
  foundRow(
    await db
      .update(tables.schools)
      .set({ joinAskedAt: new Date(), joinAskedById: userId })
      .where(eq(tables.schools.id, school.id))
      .returning({ id: tables.schools.id }),
  );

  const { error } = await sendEmail({
    replyTo: email,
    subject: `Schools: ${name.trim() || email} wants into ${school.name}`,
    textBody: [
      `${name.trim() || email} (${email}) says they work at ${school.name}. Nobody is in it yet.`,
      "Call the school's official contact before you invite them.",
      "",
      new URL(`/schools/${school.id}`, ADMIN_URL).toString(),
    ].join("\n"),
    to: SCHOOLS_TEAM,
  });

  if (error) {
    logWarning("Failed to email the team about someone who wants into a school", {
      error,
      schoolId: school.id,
    });
  }
}

/**
 * Tells the people who run a school that someone says they work there. It gives no access and says nothing
 * of who they are: they invite the person, or don't.
 */
export async function askToJoin({ schoolId }: { schoolId: string }): Promise<Answer> {
  const adult = await getSignedInAdult();

  if (!adult) {
    return { status: "signedOut" };
  }

  const school = await db.query.schools.findFirst({
    columns: { id: true, name: true, officialSchoolId: true, parentId: true },
    where: { id: schoolId },
    with: { logins: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
  });

  // Only a school anyone can find in an official list is ever shown to someone outside it.
  if (!school?.officialSchoolId) {
    return { status: "notFound" };
  }

  const nobodysIn = school.logins.length === 0;

  const askId = await workInSchool(schoolId, ({ db: client }) =>
    keepJoinAsk(client, {
      // Our team and its town answer where nobody can, so it isn't left waiting for whoever comes in first.
      isAnswered: nobodysIn,
      now: new Date(),
      userId: adult.userId,
    }),
  );

  if (!askId) {
    return { status: "asked" };
  }

  const { email, name } = adult.user;
  const { parentId } = school;

  if (nobodysIn) {
    await askOurTeam({ account: { email, name }, school, userId: adult.userId });

    if (!parentId) {
      return { status: "asked" };
    }
  }

  // A town knows who works in the schools it added, and invites them where nobody is in yet.
  const answering =
    nobodysIn && parentId
      ? { id: parentId, page: "/schools/invite" }
      : { id: schoolId, page: `/people/invite?ask=${askId}` };

  revalidateCacheTags([getSchoolTag({ area: "roles", schoolId: answering.id })]);

  const deciders = await findDeciders(answering.id);

  await Promise.all(
    deciders.map((decider) =>
      sendSchoolJoinRequest({
        email: decider.email,
        person: name.trim() || email,
        personEmail: email,
        school: school.name,
        url: new URL(answering.page, getBaseUrl()).toString(),
      }),
    ),
  );

  return { status: "asked" };
}
