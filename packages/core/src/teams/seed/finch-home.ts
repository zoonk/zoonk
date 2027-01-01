import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { sofaArrivedTorn } from "../../practice/ready/sofa-arrived-torn";
import { type PathThing } from "../path/path-contract";
import { endStay } from "../people/stays";
import { seedFinchCourses } from "./finch-courses";
import { type SeededCompany, writeCompany } from "./write-company";

const at = (name: string) => `finch-${name}@zoonk.test`;

const FINCH_HOME: SeededCompany = {
  address: "finch-home",
  city: "New York",
  color: "#1f6b52",
  country: "US",
  groups: ["Support", "Warehouse", "Shops"],
  languages: ["en", "es"],
  name: "Finch Home",
  pays: "card",
  people: [
    { email: at("victor"), firstDay: 420, name: "Victor Hale", role: "owns" },
    { drawnFace: "fern", email: at("maya"), firstDay: 420, name: "Maya Torres", role: "runs" },
    {
      drawnFace: "clover",
      email: at("leo"),
      firstDay: 400,
      group: "Support",
      leads: true,
      name: "Leo Martins",
    },
    { email: at("aisha"), firstDay: 390, group: "Support", name: "Aisha Bello", role: "writes" },
    { drawnFace: "brook", email: at("nina"), firstDay: 300, group: "Support", name: "Nina Park" },
    { email: at("marcus"), firstDay: 200, group: "Support", name: "Marcus Lee" },
    { email: at("noah"), firstDay: 8, group: "Support", name: "Noah Fischer" },
    {
      drawnFace: "reed",
      email: at("elena"),
      firstDay: 410,
      group: "Warehouse",
      leads: true,
      name: "Elena Petrova",
    },
    {
      drawnFace: "willow",
      email: at("carla"),
      firstDay: 380,
      group: "Warehouse",
      language: "es",
      name: "Carla Mendes",
      number: "1042",
    },
    { email: at("daniel"), firstDay: 370, group: "Warehouse", name: "Daniel Cho", number: "1057" },
    {
      drawnFace: "maple",
      email: at("ruth"),
      firstDay: 405,
      group: "Shops",
      leads: true,
      name: "Ruth Adler",
      place: "Albany",
    },
    { email: at("grace"), firstDay: 150, group: "Shops", name: "Grace Osei", place: "Ithaca" },
    {
      drawnFace: "acorn",
      email: at("hugo"),
      firstDay: -5,
      group: "Shops",
      name: "Hugo Silva",
      place: "Ithaca",
    },
    { email: at("paula"), firstDay: 260, group: "Shops", name: "Paula Reyes", place: "Albany" },
  ],
  region: "NY",
  timeZone: "America/New_York",
  work: ["retail"],
};

function listSupportMonth({
  answeringId,
  refundsId,
  ruthId,
  sofaId,
}: Record<"answeringId" | "refundsId" | "ruthId" | "sofaId", string>): PathThing[] {
  const lead = { kind: "lead" } as const;
  const buddy = { kind: "buddy" } as const;

  return [
    { at: null, day: 0, kind: "meet", who: lead, words: "Say hello" },
    {
      at: null,
      day: 0,
      kind: "do",
      who: { kind: "person", personId: ruthId },
      words: "Laptop, headset, badge",
    },
    { at: "09:30", day: 1, kind: "do", who: null, words: "Get your headset from Ruth" },
    { at: "10:00", day: 1, kind: "learn", trainingId: answeringId },
    { at: "11:00", day: 1, kind: "meet", who: buddy, words: "Coffee together" },
    { at: "14:00", day: 1, kind: "do", who: buddy, words: "Listen to three calls" },
    { at: null, day: 3, kind: "do", who: null, words: "Read ten chats from last week" },
    { at: "16:00", day: 5, kind: "meet", who: lead, words: "Talk about the week" },
    { at: null, day: 7, kind: "meet", who: buddy, words: "Talk about what’s confusing" },
    { at: null, day: 10, kind: "learn", trainingId: refundsId },
    { at: null, day: 13, kind: "practice", situationId: sofaId },
    { at: null, day: 19, kind: "meet", who: lead, words: "Talk about the month" },
    { at: null, day: 20, kind: "say", who: lead, words: "Ready for calls?" },
  ];
}

export async function seedFinchHome(now: Date): Promise<void> {
  const finch = await writeCompany(FINCH_HOME, { now });

  if (!finch) {
    return;
  }

  const { db: client, organizationId } = finch;

  const sofa = foundRow(
    await client
      .insert(tables.teamsSituations)
      .values({
        channels: ["phone", "chat"],
        isOpen: true,
        language: "en",
        page: sofaArrivedTorn.page,
        readyId: sofaArrivedTorn.id,
        state: "ready",
        title: sofaArrivedTorn.page.title,
      })
      .returning(),
  );

  const answering = await finch.addCourse("answering", { isOpen: true, keeper: "Leo Martins" });

  const refunds = await finch.addCourse("refunds", {
    keeper: "Aisha Bello",
    mark: 80,
    situationId: sofa.id,
  });

  const lifting = await finch.addCourse("lifting", { keeper: "Elena Petrova" });

  await seedFinchCourses(finch, { answering });

  const lifted = await finch.give({
    ago: 365,
    by: "Maya Torres",
    due: 350,
    everyMonths: 12,
    group: "Warehouse",
    kind: "training",
    trainingId: lifting.trainingId,
  });

  await finch.take({ ago: 355, assignmentId: lifted, by: "Daniel Cho", course: lifting });
  await finch.take({ ago: 200, assignmentId: lifted, by: "Carla Mendes", course: lifting });
  await finch.bringUpToDate();

  await finch.giveMonth({
    ago: 30,
    by: "Leo Martins",
    group: "Support",
    things: listSupportMonth({
      answeringId: answering.trainingId,
      refundsId: refunds.trainingId,
      ruthId: finch.person("Ruth Adler").id,
      sofaId: sofa.id,
    }),
    title: "A new person’s first month",
    to: { ago: 8, name: "Noah Fischer" },
  });

  const answered = await finch.give({
    ago: 90,
    by: "Leo Martins",
    dueInDays: 7,
    group: "Support",
    kind: "training",
    trainingId: answering.trainingId,
  });

  await ["Leo Martins", "Aisha Bello", "Nina Park", "Marcus Lee"].reduce<Promise<void>>(
    async (earlier, by, index) => {
      await earlier;
      await finch.take({ ago: 86 - index, assignmentId: answered, by, course: answering });
    },
    Promise.resolve(),
  );

  const refunded = await finch.give({
    ago: 6,
    by: "Leo Martins",
    due: -4,
    group: "Support",
    kind: "training",
    showOne: true,
    trainingId: refunds.trainingId,
  });

  await finch.take({
    ago: 5,
    assignmentId: refunded,
    by: "Leo Martins",
    course: refunds,
    facts: { check: { passed: true }, practiced: true },
  });

  await finch.take({
    ago: 3,
    assignmentId: refunded,
    by: "Marcus Lee",
    course: refunds,
    facts: { check: { passed: false }, practiced: true },
    lessons: 2,
  });

  await finch.take({
    ago: 1,
    assignmentId: refunded,
    by: "Nina Park",
    course: refunds,
    lessons: 1,
  });

  const spanish = await finch.give({
    ago: 20,
    by: "Ruth Adler",
    group: "Shops",
    kind: "language",
    language: "es",
  });

  await finch.start({ ago: 19, assignmentId: spanish, by: "Grace Osei" });

  await client
    .update(tables.teamsPeople)
    .set({ buddyId: finch.person("Nina Park").id, buddyUntil: finch.day(-22) })
    .where(eq(tables.teamsPeople.id, finch.person("Noah Fischer").id));

  const leo = finch.person("Leo Martins").id;
  const nina = finch.person("Nina Park").id;

  await [
    { ago: 9, facts: { confirmedById: leo }, words: "Say hello" },
    {
      ago: 9,
      facts: { confirmedById: finch.person("Ruth Adler").id },
      words: "Laptop, headset, badge",
    },
    { ago: 8, facts: { ticked: true as const }, words: "Get your headset from Ruth" },
    { ago: 8, facts: { confirmedById: nina }, words: "Coffee together" },
    { ago: 7, facts: { confirmedById: nina }, words: "Listen to three calls" },
  ].reduce<Promise<void>>(async (earlier, done) => {
    await earlier;
    await finch.endOfMonth({ ...done, by: "Noah Fischer" });
  }, Promise.resolve());

  await client
    .insert(tables.teamsNotes)
    .values({
      createdAt: finch.at(2),
      fromId: finch.person("Carla Mendes").id,
      kind: "wrong",
      lessonId: lifting.lessons[0]?.id,
      showsName: false,
      toId: finch.person("Elena Petrova").id,
      trainingId: lifting.trainingId,
      words: "We use the cart for anything over 50 pounds, even with two people.",
    });

  await db.transaction((tx) =>
    endStay(tx, { now: finch.at(3), organizationId, personId: finch.person("Paula Reyes").id }),
  );

  await finch.openMonth();
}
