import "server-only";
import { randomUUID } from "node:crypto";
import { sendSchoolJoinRequest } from "@zoonk/auth/school-join-email";
import { prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { logWarning } from "@zoonk/utils/logger";
import { getBaseUrl } from "@zoonk/utils/origin";
import { ADMIN_URL } from "@zoonk/utils/url";
import { getSession } from "../../users/get-session";
import { getSchoolCaller } from "../access/who";
import { workInSchool } from "../access/work-in-school";
import { SCHOOLS_TEAM } from "../plans/ask-to-talk";

const DECIDERS = ["principal", "teacherAlone"];
const MOST_EMAILS = 3;

type Answer = { status: "asked" | "notFound" | "signedOut" };

/** One a day from each person to each school, claimed before anything is sent. */
function claimAsk({ schoolId, userId }: { schoolId: string; userId: string }): Promise<boolean> {
  const identifier = `school-join:${schoolId}:${userId}`;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${identifier}, 0))::text`;
    const now = new Date();

    if (await tx.verification.findFirst({ where: { expiresAt: { gt: now }, identifier } })) {
      return false;
    }

    await tx.verification.create({
      data: { expiresAt: new Date(now.getTime() + MS_PER_DAY), identifier, value: randomUUID() },
    });

    return true;
  });
}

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

  const deciders = await workInSchool(schoolId, ({ db }) =>
    db.schoolRole.findMany({
      select: { personId: true },
      where: { endsAt: null, reach: "school", role: { in: DECIDERS } },
    }),
  );

  const logins = await prisma.schoolLogin.findMany({
    orderBy: { createdAt: "asc" },
    select: { user: { select: { email: true } } },
    take: MOST_EMAILS,
    where: { personId: { in: (deciders ?? []).map(({ personId }) => personId) }, schoolId },
  });

  if (!(await claimAsk({ schoolId, userId: caller.userId }))) {
    return { status: "asked" };
  }

  const { email, name } = session.user;

  if (school.logins.length === 0) {
    await askOurTeam({ account: { email, name }, school, userId: caller.userId });
    return { status: "asked" };
  }

  await Promise.all(
    logins.map(({ user }) =>
      sendSchoolJoinRequest({
        email: user.email,
        person: name.trim() || email,
        personEmail: email,
        school: school.name,
        url: new URL("/people", getBaseUrl()).toString(),
      }),
    ),
  );

  return { status: "asked" };
}
