import "server-only";
import { sendSchoolJoinRequest } from "@zoonk/auth/school-emails";
import { prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { logWarning } from "@zoonk/utils/logger";
import { getBaseUrl } from "@zoonk/utils/origin";
import { ADMIN_URL } from "@zoonk/utils/url";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getSession } from "../../users/get-session";
import { getSchoolTag } from "../access/school-tags";
import { getSchoolCaller } from "../access/who";
import { workInSchool } from "../access/work-in-school";
import { keepJoinAsk } from "../invitations/join-asks";
import { SCHOOLS_TEAM } from "../plans/ask-to-talk";

const DECIDERS = ["principal", "teacherAlone"];
const MOST_EMAILS = 3;

type Answer = { status: "asked" | "notFound" | "signedOut" };

/** With nobody in the school yet, our team opened it and answers. It waits in Admin's Schools too. */
async function askOurTeam({
  account: { email, name },
  school,
  userId,
}: {
  account: { email: string; name: string };
  school: { id: string; name: string };
  userId: string;
}): Promise<void> {
  await prisma.school.update({
    data: { joinAskedAt: new Date(), joinAskedById: userId },
    where: { id: school.id },
  });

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
  const [session, caller] = await Promise.all([getSession(), getSchoolCaller()]);

  if (!session || caller?.kind !== "adult") {
    return { status: "signedOut" };
  }

  const school = await prisma.school.findUnique({
    select: {
      id: true,
      logins: { select: { id: true }, take: 1 },
      name: true,
      officialSchoolId: true,
    },
    where: { id: schoolId },
  });

  // Only a school anyone can find in an official list is ever shown to someone outside it.
  if (!school?.officialSchoolId) {
    return { status: "notFound" };
  }

  const nobodysIn = school.logins.length === 0;

  const kept = await workInSchool(schoolId, async ({ db }) => ({
    askId: await keepJoinAsk(db, {
      // Our team answers where nobody can, so it isn't left waiting for whoever comes in first.
      isAnswered: nobodysIn,
      now: new Date(),
      userId: caller.userId,
    }),
    deciders: await db.schoolRole.findMany({
      select: { personId: true },
      where: { endsAt: null, reach: "school", role: { in: DECIDERS } },
    }),
  }));

  if (!kept?.askId) {
    return { status: "asked" };
  }

  const logins = await prisma.schoolLogin.findMany({
    orderBy: { createdAt: "asc" },
    select: { user: { select: { email: true } } },
    take: MOST_EMAILS,
    where: { personId: { in: kept.deciders.map(({ personId }) => personId) }, schoolId },
  });

  const { email, name } = session.user;

  if (nobodysIn) {
    await askOurTeam({ account: { email, name }, school, userId: caller.userId });
    return { status: "asked" };
  }

  revalidateCacheTags([getSchoolTag({ area: "roles", schoolId })]);

  await Promise.all(
    logins.map(({ user }) =>
      sendSchoolJoinRequest({
        email: user.email,
        person: name.trim() || email,
        personEmail: email,
        school: school.name,
        url: new URL(`/people/invite?ask=${kept.askId}`, getBaseUrl()).toString(),
      }),
    ),
  );

  return { status: "asked" };
}
