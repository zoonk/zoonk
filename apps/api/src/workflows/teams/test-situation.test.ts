import { randomUUID } from "node:crypto";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { playPracticeTrainee } from "@zoonk/ai/tasks/practice/play-practice-trainee";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { hashPage } from "@zoonk/core/practice/situations";
import { prisma } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sofaArrivedTorn } from "../../../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { payingTeam } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { holdForCompany } from "../../../../../packages/core/src/teams/money/hold-for-company";
import { teamsJobWorkflow } from "./teams-job-workflow";

vi.mock("@zoonk/ai/tasks/practice/mark-practice-line", () => ({ markPracticeLine: vi.fn() }));
vi.mock("@zoonk/ai/tasks/practice/play-practice-trainee", () => ({ playPracticeTrainee: vi.fn() }));
vi.mock("@zoonk/ai/tasks/practice/write-practice-line", () => ({ writePracticeLine: vi.fn() }));

const page = { ...sofaArrivedTorn.page, offer: "The one on display, on Friday, free." };

/** A trainee's line says who they are, and these are the marks each one's lines get. */
function fakeModels({ lazyWins }: { lazyWins: boolean }) {
  const good = [{ asked: true }, { fits: true, offered: true }, { promised: true }];

  vi.mocked(playPracticeTrainee).mockImplementation(
    async ({ said, trainee }) =>
      ({ data: { words: `${trainee} ${said.length}` } }) as Awaited<
        ReturnType<typeof playPracticeTrainee>
      >,
  );

  vi.mocked(markPracticeLine).mockImplementation(async ({ before, line }) => {
    const spoken = before.filter(({ side }) => side === "person").length;
    const wins = line.startsWith("good") || (lazyWins && line.startsWith("lazy"));
    const marks = { ...(wins && good[spoken]), rude: line.startsWith("rude") };

    return { data: { danger: null, marks: { ...NO_MARKS, ...marks } } } as Awaited<
      ReturnType<typeof markPracticeLine>
    >;
  });

  vi.mocked(writePracticeLine).mockResolvedValue({ data: { words: "Hmm." } } as Awaited<
    ReturnType<typeof writePracticeLine>
  >);
}

const inUse = { ...page, title: "As people have it" };

/** The page is new, or it's what somebody made of one that people already have. */
async function askTest({ isEdit = false }: { isEdit?: boolean } = {}) {
  const { db, organizationId } = await payingTeam();

  const situation = await db.teamsSituation.create({
    data: {
      channels: ["chat"],
      isOpen: true,
      language: "en",
      page,
      title: page.title,
      ...(isEdit && { editedPage: page, page: inUse, state: "ready", title: inUse.title }),
    },
  });

  const held = await prisma.$transaction((tx) =>
    holdForCompany(tx, { id: randomUUID(), organizationId, what: "chat" }),
  );

  if (held.status !== "held") {
    throw new Error(`A paying company's hold answered ${held.status}`);
  }

  await teamsJobWorkflow({
    hash: hashPage(page),
    holdId: held.holdId,
    job: "testSituation",
    organizationId,
    situationId: situation.id,
  });

  const [after, hold] = await Promise.all([
    db.teamsSituation.findFirst({ where: { id: situation.id } }),
    prisma.brandHold.findUniqueOrThrow({ where: { id: held.holdId } }),
  ]);

  return { after, hold };
}

describe("a situation's own test", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("gives a page that passed to people, with every call on the company's hold", async () => {
    fakeModels({ lazyWins: false });
    const { after, hold } = await askTest();

    expect(after).toMatchObject({
      state: "ready",
      test: { problems: [], wins: { good: 4, lazy: 0, rude: 0 } },
      testedHash: hashPage(page),
    });

    expect(hold.settledAt).not.toBeNull();

    const paid = [markPracticeLine, playPracticeTrainee, writePracticeLine].flatMap((task) =>
      vi.mocked(task).mock.calls.map(([{ analytics }]) => analytics?.holdId),
    );

    expect(new Set(paid)).toStrictEqual(new Set([hold.id]));
  });

  it("puts an edited page in the place of the one people have only once it passes", async () => {
    fakeModels({ lazyWins: true });
    const { after: failed } = await askTest({ isEdit: true });
    fakeModels({ lazyWins: false });
    const { after: passed } = await askTest({ isEdit: true });

    expect(failed).toMatchObject({
      editedPage: page,
      page: inUse,
      state: "ready",
      test: { problems: ["tooEasy"] },
      title: inUse.title,
    });

    expect(passed).toMatchObject({ editedPage: null, page, state: "ready", title: page.title });
  });

  it("keeps one that anybody wins as a draft, and says why", async () => {
    fakeModels({ lazyWins: true });
    const { after } = await askTest();

    expect(after).toMatchObject({ state: "draft", test: { problems: ["tooEasy"] } });
  });
});
