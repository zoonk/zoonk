import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { COMPANY_CHANGES, companyChange } from "../../_test-utils/company-change-cases";
import { readCompanyView } from "../../_test-utils/company-view";
import { companyWorld } from "../../_test-utils/company-world";
import { proposedChange } from "../../content-fixes/_utils/prepare-content-fix";
import { prepareContentFixes } from "../../content-fixes/_utils/prepare-content-fixes";
import { COMPANY_MODELS, FIX_HANDLERS } from "../../content-fixes/handlers/registry";
import { LESSON_GUIDE } from "../capabilities/_utils/lesson-guide";
import { createdTitle } from "./_utils/created-title";
import { toReviewItems } from "./_utils/review-items";
import { loadReviewNames } from "./_utils/review-names";
import { getBrandChangeReview } from "./get-brand-change-review";
import { checkBrandChanges, proposeBrandChanges } from "./propose-brand-changes";
import { publishBrandChanges, undoBrandChanges } from "./publish-brand-changes";

function idsIn(value: unknown): string[] {
  return collectJsonStrings(value).filter((text) => isUuid(text));
}

function swapId(change: object, from: string, to: string): object {
  return JSON.parse(JSON.stringify(change).replaceAll(from, to)) as object;
}

/** The level a chapter sits at, and how bars are drawn: neither is anything people read. */
const NOT_READ = ["beginner", "chart"];

/** An operation says so in its fields or rules when it takes an address. */
const ADDRESS = /\b(?:applyUrl|url|website)\b/u;

const operations = FIX_HANDLERS.filter(
  (handler) => handler.audience !== "staff" && handler.proposal,
).map((handler) => `${handler.model} ${handler.op}`);

const toInput = (...changes: object[]) => ({
  fixes: changes.map((change) => ({ changes: [change] })),
});

/** It deletes what people typed, which nobody at the company may read, so it keeps no copy. */
const GOES_FOR_GOOD = "AnswerExplanation forget";

describe.each(operations)("a company's %s", (operation) => {
  it("changes only its own rows, and an undo puts them back", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const [before, theirs] = await Promise.all([readCompanyView(world), readCompanyView(other)]);

    const published = await publishBrandChanges({
      input: toInput(companyChange(operation, world)),
      organizationId: world.organizationId,
    });

    expect(published).toMatchObject({ fixes: [{ status: "applied" }], status: "published" });
    await expect(readCompanyView(world)).resolves.not.toStrictEqual(before);
    await expect(readCompanyView(other)).resolves.toStrictEqual(theirs);

    const batchId = "batchId" in published ? published.batchId : "";

    const undone = await undoBrandChanges({
      input: { batchId },
      organizationId: world.organizationId,
    });

    const after = await readCompanyView(world);
    const isBack = isDeepStrictEqual(after, before);

    expect({ isBack, status: undone.status }).toStrictEqual(
      operation === GOES_FOR_GOOD
        ? { isBack: false, status: "changed" }
        : { isBack: true, status: "published" },
    );
  });

  it("refuses another company's row anywhere in it, like one that doesn't exist", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const theirs = companyChange(operation, other);
    const mine = companyChange(operation, world);
    const swapped = idsIn(mine).map((id, index) => ({ id, theirId: idsIn(theirs)[index] ?? "" }));

    const answers = await Promise.all(
      swapped.flatMap(({ id, theirId }) =>
        [theirId, randomUUID()].map(async (wrong) => {
          const result = await checkBrandChanges({
            input: toInput(swapId(mine, id, wrong)),
            organizationId: world.organizationId,
          });

          return "message" in result ? result.message.replace(wrong, "<id>") : result.status;
        }),
      ),
    );

    expect(answers).toStrictEqual(answers.map(() => "Nothing of yours has the id <id>."));
  });
});

/** What the ones above leave out: a screen of every kind, with everything it can say. */
const MORE_CHANGES: typeof COMPANY_CHANGES = {
  "Lesson setScreens with words of every kind": ({ lessonId, stepIds }) => ({
    id: lessonId,
    model: "Lesson",
    setScreens: {
      ideas: [{ about: "What it covers", label: "Low saddle", text: "It hurts your knees." }],
      screens: [
        ...stepIds.slice(0, 1).map((id) => ({ id })),
        ...LESSON_GUIDE.split("\n")
          .slice(1)
          .filter((line) => line.startsWith('{"check"'))
          .map((line) => ({ content: JSON.parse(line) as object, kind: "activity" })),
        {
          content: {
            context: "Omar's heel is on the low pedal.",
            options: ["Raise it", "Lower it"].map((text, index) => ({
              id: `option ${text}`,
              isCorrect: index === 0,
              reason: `${text} because`,
              text,
            })),
            question: "What should Omar do?",
          },
          kind: "check",
          picture: { alt: "A saddle", prompt: "One saddle on white" },
        },
        {
          content: { text: "A saddle that's too low hurts.", title: "Saddle height" },
          highlight: { example: "A saddle that's too low hurts.", underline: "too low" },
          kind: "explanation",
        },
        { kind: "summary" },
      ],
      version: 1,
    },
  }),
};

const MARK = "marked";

/** What a change stores that reaches people: `proposal` is how it was asked for. */
function isStored(changes: object): boolean {
  const stored = JSON.stringify(changes, (key, value: unknown) =>
    key === "proposal" ? undefined : value,
  );

  return stored.includes(MARK);
}

describe("what an approver reads", () => {
  it.each([...operations, ...Object.keys(MORE_CHANGES)])(
    "has every word of a company's %s",
    async (operation) => {
      const world = await companyWorld();

      const scope = {
        kind: "company",
        organizationId: world.organizationId,
        product: "brands",
        seesTeam: true,
      } as const;

      const build = MORE_CHANGES[operation] ?? COMPANY_CHANGES[operation];
      const { model, ...change } = { model: "", ...build?.(world) };

      const written = withEachText(change, (text) =>
        isUuid(text) ? null : `${String(text)} ${MARK}`,
      );

      const prepared = await prepareContentFixes(
        written.map((words) => [proposedChange({ ...(words as object), model }, scope)]),
        scope,
      );

      const stored = prepared.flatMap((result) =>
        result.ok && isStored(result.fix.changes) ? [result.fix] : [],
      );

      const reviews = await Promise.all(
        stored.map(async ({ changes, media, unit }) => {
          const names = await loadReviewNames({
            changes,
            organizationId: world.organizationId,
            units: [{ unit: unit.kind, unitId: unit.id }],
            viewer: { clientId: "dashboard", seesTeam: true },
          });

          const items = changes.flatMap((row) => toReviewItems(row, names));
          const described = media.map((need) => ("alt" in need ? need.alt : null));
          return JSON.stringify([createdTitle(changes), described, items]);
        }),
      );

      expect(!(operation in MORE_CHANGES) || stored.length > 0).toBe(true);
      expect(reviews.filter((review) => !review.includes(MARK))).toStrictEqual([]);
    },
  );

  it("tells an approver which lesson a question practices, and which question an answer explains", async () => {
    const { bankItem, lessonId, organizationId, owner } = await companyWorld();
    const { title } = foundRow(await db.query.lessons.findFirst({ where: { id: lessonId } }));
    await signInAs(owner);

    const options = ["Yes", "No"].map((text, index) => ({
      isCorrect: index === 0,
      reason: `Why ${text}`,
      text,
    }));

    const { batchId } = {
      batchId: "",
      ...(await proposeBrandChanges({
        input: toInput(
          { create: { content: { options, question: "Does it close?" }, lessonId }, model: "Item" },
          {
            create: { answer: "never", explanation: "They pay.", itemId: bankItem.id },
            model: "AnswerExplanation",
          },
        ),
        organizationId,
      })),
    };

    const review = await getBrandChangeReview({ batchId });
    const items = "changes" in review ? review.changes.map((change) => change.items) : [];
    const lesson = { after: title, before: title, kind: "field", part: "lesson" };
    const { question } = bankItem.content as { question: string };

    expect(items[0]).toContainEqual(lesson);

    expect(items[1]).toContainEqual({
      after: question,
      before: question,
      kind: "field",
      part: null,
    });
  });
});

const UNSAFE_ADDRESSES = ["javascript", "JaVaScRiPt", "java\tscript", "data", "vbscript"].map(
  (scheme) => `${scheme}:alert(1)`,
);

/** Every copy of `value` with one of its texts replaced by what `rewrite` makes of it. */
function withEachText(value: unknown, rewrite: (text: string) => string | null): unknown[] {
  if (typeof value === "string") {
    const rewritten = rewrite(value);
    return rewritten === null ? [] : [rewritten];
  }

  if (Array.isArray(value)) {
    const entries: unknown[] = value;

    return entries.flatMap((entry, index) =>
      withEachText(entry, rewrite).map((changed) => entries.with(index, changed)),
    );
  }

  return isJsonObject(value)
    ? Object.entries(value).flatMap(([key, entry]) =>
        withEachText(entry, rewrite).map((changed) => ({ ...value, [key]: changed })),
      )
    : [];
}

describe("addresses people click", () => {
  it.each(operations)("never takes one that runs code in a company's %s", async (operation) => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const { model, ...change } = companyChange(operation, world) as { model: string };

    const unsafe = [
      ...UNSAFE_ADDRESSES.flatMap((address) =>
        withEachText(change, (text) => (text.startsWith("http") ? address : null)),
      ),
      ...withEachText(change, (text) =>
        text.startsWith("http") || idsIn(text).length > 0
          ? null
          : `${text} [Read](javascript:alert(1))`,
      ),
    ];

    const answers = await Promise.all(
      unsafe.map(async (changed) => {
        const input = toInput({ ...(changed as object), model });
        const result = await checkBrandChanges({ input, organizationId: world.organizationId });
        return result.status;
      }),
    );

    expect(answers).toStrictEqual(answers.map(() => "invalid"));
  });

  it("has an address to break in every operation that takes one", async () => {
    const world = await companyWorld();

    const taking = operations.filter(
      (operation) =>
        withEachText(companyChange(operation, world), (text) =>
          text.startsWith("http") ? "" : null,
        ).length > 0,
    );

    const fields = [...COMPANY_MODELS.brands].flatMap(([model, listed]) =>
      listed
        .filter(({ fields: names, rules }) => ADDRESS.test([...names, rules].join(" ")))
        .map(({ operation }) => `${model} ${operation}`),
    );

    expect(taking.toSorted()).toStrictEqual(fields.toSorted());
  });

  it("keeps the company's own website on the domain it proved", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);

    await expect(
      publishBrandChanges({
        input: toInput({
          id: world.organizationId,
          model: "Organization",
          set: { website: "https://someone-else.example/" },
        }),
        organizationId: world.organizationId,
      }),
    ).resolves.toMatchObject({ status: "invalid" });
  });
});

describe("what the approver reads", () => {
  it.each(operations)("names everything a company's %s adds or changes", async (operation) => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const change = companyChange(operation, world);

    const proposed = await proposeBrandChanges({
      input: toInput(change),
      organizationId: world.organizationId,
    });

    const review = await getBrandChangeReview({
      batchId: "batchId" in proposed ? proposed.batchId : "",
    });

    if (review.status !== "ready") {
      throw new Error(`Expected a review, got ${review.status}`);
    }

    const [shown] = review.changes;

    // Something archived or removed is named by its title or shown by its words.
    expect(shown?.title ?? shown?.items.find((item) => item.kind !== "presence")).toBeTruthy();

    const read = collectJsonStrings(shown).join("\n");
    const known = new Set([...collectJsonStrings(world), ...NOT_READ]);

    const unread = collectJsonStrings({ ...change, model: "" }).filter(
      (text) => !isUuid(text) && !known.has(text) && !read.includes(text),
    );

    expect(unread).toStrictEqual([]);
  });
});

describe(proposeBrandChanges, () => {
  it("has a case for every operation open to companies", () => {
    expect(Object.keys(COMPANY_CHANGES).toSorted()).toStrictEqual(operations.toSorted());
  });

  it("neither tells a company's AI of a lesson's cover nor takes a change to it", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);

    const told = COMPANY_MODELS.brands.get("Lesson")?.find(({ operation }) => operation === "set");

    expect(told?.fields).toContain("title");
    expect(JSON.stringify(told)).not.toMatch(/cover|iconId|setTitle/u);

    const results = await Promise.all(
      [{ coverLine: "A line." }, { iconId: randomUUID() }, { setTitle: "A stage" }].map((set) =>
        checkBrandChanges({
          input: toInput({ id: world.lessonId, model: "Lesson", set }),
          organizationId: world.organizationId,
        }),
      ),
    );

    expect(results).toMatchObject(results.map(() => ({ status: "invalid" })));
  });

  it("refuses a batch whole when one change in it is another company's", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);

    const result = await proposeBrandChanges({
      input: toInput(companyChange("Lesson set", world), companyChange("Lesson set", other)),
      organizationId: world.organizationId,
    });

    expect(result).toMatchObject({ status: "invalid" });

    await expect(
      db.$count(tables.contentFixes, eq(tables.contentFixes.organizationId, world.organizationId)),
    ).resolves.toBe(0);
  });

  it("never renames a topic that Zoonk's own lessons teach too", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const lesson = await libraryLessonFixture();
    await lessonSkillFixture({ lessonId: lesson.id, skillId: world.skillId });

    const published = await publishBrandChanges({
      input: toInput(companyChange("Skill set", world)),
      organizationId: world.organizationId,
    });

    expect(published).toMatchObject({ status: "invalid" });
  });

  it("keeps a product on the company's own domain, so research never takes it for another's", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const { organizationId, product } = world;

    const published = await publishBrandChanges({
      input: toInput({
        id: product.id,
        model: "Product",
        set: { name: "Someone Else's Product", website: "https://someone-else.example/" },
      }),
      organizationId,
    });

    expect(published).toMatchObject({ status: "invalid" });
  });

  it("asks an admin for the company's name, color and languages", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    const { user } = await brandMemberFixture({ organizationId, role: "member" });
    await signInAs(user);

    const answers = await Promise.all(
      ["BrandSite set", "Organization set"].map((operation) =>
        publishBrandChanges({ input: toInput(companyChange(operation, world)), organizationId }),
      ),
    );

    expect(answers).toStrictEqual([{ status: "forbidden" }, { status: "forbidden" }]);
  });
});
