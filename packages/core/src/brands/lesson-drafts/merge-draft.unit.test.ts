import { describe, expect, it } from "vitest";
import { type DraftScreen, type LessonDraft } from "./draft-contract";
import { mergeDraft } from "./merge-draft";

const ids = ["a", "b", "c"].map(
  (_, index) => `00000000-0000-4000-8000-00000000000${String(index)}`,
);

const [first = "", second = "", third = ""] = ids;

function picture(id: string, change: Partial<Extract<DraftScreen, { type: "picture" }>> = {}) {
  return {
    alt: "",
    frame: null,
    id,
    link: null,
    pictureId: null,
    ring: null,
    place: null,
    text: `Line ${id}`,
    type: "picture" as const,
    ...change,
  };
}

const was: LessonDraft = {
  action: { label: "Try it", url: "example.com" },
  cover: null,
  kind: "howTo",
  language: "en",
  problemId: null,
  productId: null,
  screens: [picture(first), picture(second)],
  title: "Send an invoice",
};

const pictured = (change?: Parameters<typeof picture>[1]): LessonDraft => ({
  ...was,
  screens: [picture(first, { pictureId: second, ...change }), picture(second)],
});

describe("two people making one lesson", () => {
  it("keeps what each of them did in another place", () => {
    const { draft, theirs } = mergeDraft({
      mine: { ...was, screens: [picture(second), picture(first, { text: "Mine" })] },
      theirs: {
        ...was,
        screens: [picture(first), picture(second, { text: "Theirs" }), picture(third)],
        title: "Send your first invoice",
      },
      was,
    });

    expect(theirs).toStrictEqual([]);
    expect(draft.title).toBe("Send your first invoice");

    expect(
      draft.screens.map((screen) => (screen.type === "picture" ? [screen.id, screen.text] : [])),
    ).toStrictEqual([
      [second, "Theirs"],
      [third, `Line ${third}`],
      [first, "Mine"],
    ]);
  });

  it("keeps the later words where both wrote, and says what the other one wrote", () => {
    const { draft, theirs } = mergeDraft({
      mine: { ...was, screens: [picture(first, { text: "Mine" }), picture(second)] },
      theirs: { ...was, screens: [picture(first, { text: "Theirs" }), picture(second)] },
      was,
    });

    expect(draft.screens[0]).toMatchObject({ text: "Mine" });
    expect(theirs).toStrictEqual([{ path: [first, "text"], words: "Theirs" }]);
  });

  it("keeps a screen one deleted while the other wrote in it", () => {
    const { draft } = mergeDraft({
      mine: { ...was, screens: [picture(second)] },
      theirs: { ...was, screens: [picture(first, { text: "Theirs" }), picture(second)] },
      was,
    });

    expect(draft.screens.map(({ id }) => id).toSorted()).toStrictEqual([first, second]);
  });

  it("never frames half of what each of them framed", () => {
    const mine = { height: 0.5, width: 0.5, x: 0.5, y: 0 };
    const theirs = { height: 1, width: 0.9, x: 0.1, y: 0 };

    const merged = mergeDraft({
      mine: { ...was, screens: [picture(first, { frame: mine }), picture(second)] },
      theirs: { ...was, screens: [picture(first, { frame: theirs }), picture(second)] },
      was: {
        ...was,
        screens: [picture(first, { frame: { height: 1, width: 1, x: 0, y: 0 } }), picture(second)],
      },
    });

    expect(merged.draft.screens[0]).toMatchObject({ frame: mine });
    expect(merged).toMatchObject({ isContested: true, theirs: [] });
  });

  it("never puts what one of them ringed on the picture the other one swapped in", () => {
    const ringed = pictured({ ring: { height: 0.1, width: 0.2, x: 0.4, y: 0.6 } });
    const swapped = pictured({ pictureId: third });

    for (const [mine, theirs] of [
      [ringed, swapped],
      [swapped, ringed],
    ] as const) {
      const merged = mergeDraft({ mine, theirs, was: pictured() });

      expect(merged.draft.screens[0]).toMatchObject({ pictureId: third, ring: null });
      expect(merged.isContested).toBe(true);
    }
  });

  it("joins a colleague's edit into a screen of code, whose marks stay on the lines they were made on", () => {
    const code: Extract<DraftScreen, { type: "code" }> = {
      blocks: [
        {
          code: "const a = 1;\nsend(a);",
          id: "0",
          language: "ts",
          marked: [{ from: 1, to: 1 }],
          name: "send.ts",
          type: "file",
        },
        { commands: "node send.ts", id: "1", output: "Sent", type: "terminal" },
      ],
      fixes: [],
      id: first,
      link: null,
      text: "Send it.",
      type: "code",
      why: "",
    };

    const [file, terminal] = code.blocks;

    if (file?.type !== "file" || terminal?.type !== "terminal") {
      throw new Error("Expected a file and a terminal");
    }

    const longer = {
      ...file,
      code: "const b = 0;\nconst a = 1;\nsend(a);",
      marked: [{ from: 2, to: 2 }],
    };

    const { draft, theirs } = mergeDraft({
      mine: {
        ...was,
        screens: [
          { ...code, blocks: [{ ...file, marked: [{ from: 2, to: 2 }] }, terminal], why: "Once." },
        ],
      },
      theirs: {
        ...was,
        screens: [{ ...code, blocks: [longer, { ...terminal, output: "Sent 1" }] }],
      },
      was: { ...was, screens: [code] },
    });

    expect(theirs).toStrictEqual([]);

    expect(draft.screens).toStrictEqual([
      { ...code, blocks: [longer, { ...terminal, output: "Sent 1" }], why: "Once." },
    ]);
  });
});
