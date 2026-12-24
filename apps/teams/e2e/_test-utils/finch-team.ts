import { randomUUID } from "node:crypto";
import { type BrowserContext } from "@playwright/test";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { MS_PER_DAY, toUTCMidnight } from "@zoonk/utils/date";
import { prisma } from "../../../../packages/db/src/index";
import { signInNewPerson } from "../account";

const DAYS_THERE = 30;

export const FINCH = "finch-home";

/** A team of two at the seeded company, which nobody else's test sees: Lena leads it, and Omar works there. */
export async function joinFinch({
  baseURL,
  lead,
  worker,
}: {
  baseURL: string | undefined;
  lead: BrowserContext;
  worker: BrowserContext;
}): Promise<{ group: string; trainingId: string; worker: string }> {
  const tag = uniqueTag();
  const group = `Shop ${tag}`;
  const names = { lead: `Lena ${tag}`, worker: `Omar ${tag}` };

  const { organizationId } = await prisma.teamsCompany.findUniqueOrThrow({
    where: { address: FINCH },
  });

  const [emails, team, training] = await Promise.all([
    Promise.all([
      signInNewPerson({ baseURL, context: lead, name: names.lead }),
      signInNewPerson({ baseURL, context: worker, name: names.worker }),
    ]),
    prisma.teamsGroup.create({ data: { name: group, organizationId } }),
    prisma.teamsTraining.findFirstOrThrow({ where: { organizationId, title: "Safe lifting" } }),
  ]);

  const users = await prisma.user.findMany({ where: { email: { in: emails } } });
  const joined = toUTCMidnight(new Date(Date.now() - DAYS_THERE * MS_PER_DAY));

  await Promise.all(
    [names.lead, names.worker].map(async (name, index) => {
      const email = emails[index] ?? "";

      const { id: personId } = await prisma.teamsPerson.create({
        data: {
          approvedAt: joined,
          email,
          firstDay: joined,
          id: randomUUID(),
          name,
          organizationId,
          userId: users.find((user) => user.email === email)?.id,
        },
      });

      await prisma.teamsStay.create({ data: { fromDay: joined, organizationId, personId } });

      await prisma.teamsGroupPerson.create({
        data: { groupId: team.id, joinedOn: joined, leads: index === 0, organizationId, personId },
      });
    }),
  );

  return { group, trainingId: training.id, worker: names.worker };
}

/** Puts what somebody answered two days back, once it's saved. Answers how many there were. */
export async function moveAnswersBack(name: string): Promise<number> {
  const { count } = await prisma.teamsOwnAnswer.updateMany({
    data: { createdAt: new Date(Date.now() - 2 * MS_PER_DAY) },
    where: { user: { name } },
  });

  return count;
}
