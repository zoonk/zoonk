import { randomUUID } from "node:crypto";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { playPracticeTrainee } from "@zoonk/ai/tasks/practice/play-practice-trainee";
import { NO_MARKS } from "@zoonk/ai/tasks/practice/practice-marks";
import { writePracticeLine } from "@zoonk/ai/tasks/practice/write-practice-line";
import { hashPage } from "@zoonk/core/practice/situations";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { listCharges } from "../../../../../packages/core/src/_test-utils/company-learner";
import { sofaArrivedTorn } from "../../../../../packages/core/src/practice/ready/sofa-arrived-torn";
import { payingTeam } from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { spendOn } from "../../../../../packages/core/src/teams/_test-utils/spend-on";
import { holdForCompany } from "../../../../../packages/core/src/teams/money/hold-for-company";
import { teamsJobWorkflow } from "./teams-job-workflow";

vi.mock("@zoonk/ai/tasks/practice/mark-practice-line", () => ({ markPracticeLine: vi.fn() }));
vi.mock("@zoonk/ai/tasks/practice/play-practice-trainee", () => ({ playPracticeTrainee: vi.fn() }));
vi.mock("@zoonk/ai/tasks/practice/write-practice-line", () => ({ writePracticeLine: vi.fn() }));

const page = { ...sofaArrivedTorn.page, offer: "The one on display, on Friday, free." };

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

async function askTest({ isEdit = false }: { isEdit?: boolean } = {}) {
  const { db: client, organizationId } = await payingTeam();

  const situation = foundRow(
    await client
      .insert(tables.teamsSituations)
      .values({
        channels: ["chat"],
        isOpen: true,
        language: "en",
        page,
        title: page.title,
        ...(isEdit && { editedPage: page, page: inUse, state: "ready", title: inUse.title }),
      })
      .returning(),
  );

  const held = await db.transaction((tx) =>
    holdForCompany(tx, { id: randomUUID(), organizationId, what: "chatTest" }),
  );

  if (held.status !== "held") {
    throw new Error(`A paying company's hold answered ${held.status}`);
  }

  const { error } = await safeAsync(() =>
    teamsJobWorkflow({
      hash: hashPage(page),
      holdId: held.holdId,
      job: "testSituation",
      organizationId,
      situationId: situation.id,
    }),
  );

  const [after, hold] = await Promise.all([
    client.query.teamsSituations.findFirst({ where: { id: situation.id } }),
    db.query.brandHolds.findFirst({ where: { id: held.holdId } }).then(foundRow),
  ]);

  return { after, error, hold, organizationId };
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

  it("costs what its chats do once it says something, and nothing when it couldn't", async () => {
    fakeModels({ lazyWins: true });

    const play = vi.mocked(playPracticeTrainee).getMockImplementation();

    vi.mocked(playPracticeTrainee).mockImplementation(async (input) => {
      await spendOn(input.analytics?.holdId ?? "", 1000);
      return foundRow(play)(input);
    });

    const said = await askTest();
    const calls = vi.mocked(playPracticeTrainee).mock.calls.length;

    await expect(listCharges(said.organizationId)).resolves.toMatchObject([
      { amountMicros: BigInt(calls * 1000), work: "chat" },
    ]);

    vi.mocked(writePracticeLine).mockRejectedValue(new Error("Provider unavailable"));
    const failed = await askTest();

    expect(failed.error).not.toBeNull();
    await expect(listCharges(failed.organizationId)).resolves.toStrictEqual([]);
  });

  it("costs nothing when its page was rewritten meanwhile, since it says nothing of the new one", async () => {
    fakeModels({ lazyWins: false });

    const play = vi.mocked(playPracticeTrainee).getMockImplementation();
    const rewritten = { ...page, offer: "A new one on Monday, free." };

    vi.mocked(playPracticeTrainee).mockImplementation(async (input) => {
      const holdId = input.analytics?.holdId ?? "";
      await spendOn(holdId, 1000);
      const hold = foundRow(await db.query.brandHolds.findFirst({ where: { id: holdId } }));

      await db
        .update(tables.teamsSituations)
        .set({ page: rewritten })
        .where(eq(tables.teamsSituations.organizationId, hold.organizationId));

      return foundRow(play)(input);
    });

    const { after, error, hold, organizationId } = await askTest();

    expect(error).toBeNull();
    expect(after).toMatchObject({ page: rewritten, state: "draft", testedHash: null });
    expect(hold.settledAt).not.toBeNull();
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);
  });

  it("keeps one that anybody wins as a draft, and says why", async () => {
    fakeModels({ lazyWins: true });
    const { after } = await askTest();

    expect(after).toMatchObject({ state: "draft", test: { problems: ["tooEasy"] } });
  });
});
