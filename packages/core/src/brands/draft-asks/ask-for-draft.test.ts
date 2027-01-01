import { db, eq, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { getSourceUploadPathname } from "@zoonk/utils/user-blobs";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { actorOf, payingCompany } from "../../_test-utils/company-learner";
import { setMonthlyLimit } from "../billing/set-monthly-limit";
import { type LessonDraft } from "../lesson-drafts/draft-contract";
import { startLessonDraft } from "../lesson-drafts/start-lesson-draft";
import { askForDraft } from "./ask-for-draft";
import { failDraftAsk } from "./draft-work";

vi.mock("../../follow-ups/follow-up-starter", { spy: true });

/** The plan alone fills this limit. */
const FULL = 49;

const DRAFT: LessonDraft = {
  action: { label: "", url: "" },
  cover: null,
  kind: "howTo",
  language: "en",
  problemId: null,
  productId: null,
  screens: [],
  title: "",
};

function recordingOf(organizationId: string) {
  return {
    frames: getSourceUploadPathname({ fileName: "frames.json", userId: organizationId }),
    kind: "recording" as const,
    language: "en",
    problemId: null,
    productId: null,
    title: "",
  };
}

function press(organizationId: string, id: string = crypto.randomUUID()) {
  return askForDraft({ input: { id, input: recordingOf(organizationId) }, organizationId });
}

async function freeCompany() {
  const { organization, owner } = await brandSiteFixture();
  await signInAs(owner);
  return organization.id;
}

async function openCompany() {
  const { organizationId, owner } = await payingCompany();
  await signInAs(owner);
  return organizationId;
}

const holdsOf = (organizationId: string) =>
  db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId));

describe(askForDraft, () => {
  it("gives a company without a plan one draft, and gives it back when it fails", async () => {
    const organizationId = await freeCompany();
    const ids = [crypto.randomUUID(), crypto.randomUUID()];

    const answers = await Promise.all(ids.map((id) => press(organizationId, id)));

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual([
      "asked",
      "subscriptionNeeded",
    ]);

    const asked = ids[answers.findIndex(({ status }) => status === "asked")] ?? "";

    // The same press again, whose answer got lost.
    await expect(press(organizationId, asked)).resolves.toStrictEqual({ status: "asked" });

    await failDraftAsk({ askId: asked, problem: "noSteps" });

    await expect(press(organizationId)).resolves.toStrictEqual({ status: "asked" });
  });

  it("gives a company without a plan one lesson when two people start it both ways at once", async () => {
    const organizationId = await freeCompany();
    const input = { draft: DRAFT, id: crypto.randomUUID() };

    const answers = await Promise.all([
      press(organizationId),
      startLessonDraft({ input, organizationId }),
    ]);

    expect(answers.filter(({ status }) => status === "subscriptionNeeded")).toHaveLength(1);
  });

  it("sets the money aside once, and refuses the next start when the limit is full", async () => {
    const { organization, organizationId, owner } = await payingCompany();
    await signInAs(owner);
    const id = crypto.randomUUID();

    await Promise.all([press(organizationId, id), press(organizationId, id)]);

    await expect(holdsOf(organizationId)).resolves.toBe(1);

    await setMonthlyLimit.bind({ limitCents: FULL * 100 })?.run(actorOf(organization, owner));

    await expect(press(organizationId)).resolves.toStrictEqual({ status: "limitReached" });
    await expect(holdsOf(organizationId)).resolves.toBe(1);
  });

  it("never takes the company's own document for a recording, which it would delete", async () => {
    const organizationId = await freeCompany();
    const input = recordingOf(organizationId);

    await db
      .insert(tables.brandDocuments)
      .values({ organizationId, origin: "upload", title: "Handbook", url: input.frames });

    await expect(
      askForDraft({ input: { id: crypto.randomUUID(), input }, organizationId }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("takes no other company's recording, lesson or ask", async () => {
    const theirs = await freeCompany();
    const id = crypto.randomUUID();
    await press(theirs, id);

    const ours = await freeCompany();

    const answers = await Promise.all([
      askForDraft({
        input: { id: crypto.randomUUID(), input: recordingOf(theirs) },
        organizationId: ours,
      }),
      press(ours, id),
      press(theirs),
      askForDraft({
        input: {
          id: crypto.randomUUID(),
          input: {
            ...recordingOf(ours),
            documentIds: [],
            frames: undefined,
            kind: "material",
            links: ["https://127.0.0.1/"],
            pictureIds: [],
          },
        },
        organizationId: ours,
      }),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([
      "invalid",
      "invalid",
      "notFound",
      "invalid",
    ]);
  });

  it("keeps an ask's id for the lesson our AI makes, and for the company that asked", async () => {
    const ours = await openCompany();
    const id = crypto.randomUUID();
    await press(ours, id);

    const start = (organizationId: string) =>
      startLessonDraft({ input: { draft: DRAFT, id }, organizationId });

    await expect(start(ours)).resolves.toStrictEqual({ status: "invalid" });

    // Made, then deleted: only the company that asked brings it back.
    await db
      .update(tables.brandDraftAsks)
      .set({ state: "ready" })
      .where(eq(tables.brandDraftAsks.id, id));

    await expect(start(await openCompany())).resolves.toStrictEqual({ status: "invalid" });
  });
});
