import { tables } from "@zoonk/db";
import { sofaArrivedTorn } from "../../../practice/ready/sofa-arrived-torn";
import { type TeamsWorld } from "../teams-world";

const WEEK = new Date("2099-01-05");
const TITLE = "Say no and still help";

/** As they're made on a Monday, of a team of five or more. */
export async function fillTopics({ db: client, groupId, refunds }: TeamsWorld): Promise<void> {
  const { trainingId } = refunds;
  const ofTeam = { groupId: groupId("Support"), week: WEEK };
  const step = "nearly" as const;

  await client.insert(tables.teamsTopics).values([
    { ...ofTeam, kind: "hardLessons", topics: [TITLE] },
    { ...ofTeam, kind: "hardLessons", topics: [TITLE], trainingId },
    { ...ofTeam, kind: "helped", topics: { step }, trainingId },
    { ...ofTeam, kind: "knows", topics: [{ step, trainingId }] },
    {
      ...ofTeam,
      kind: "hardPractice",
      topics: [{ goal: "Offer something", title: sofaArrivedTorn.page.title }],
    },
    { kind: "hardLessons", topics: [TITLE], trainingId, week: WEEK },
    { kind: "helped", topics: { step }, trainingId, week: WEEK },
  ]);
}
