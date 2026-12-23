import { type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { toAnswerKey } from "@zoonk/core/brands/courses/saved-answer";
import { describe, expect, it } from "vitest";
import { toScreenPlace, toSentAnswers, viewAnswers, writeAnswer } from "./draft-answers";
import { NO_DRAFT } from "./draft-schema";
import { viewScreens } from "./draft-views";
import { addScreen, deleteScreen, moveScreen, settleDraft, writeScreen } from "./draft-writes";
import { cleanContent } from "./layout";
import { startScreen } from "./new-screens";
import { readScreenBlocks } from "./screen-layout";

function screen(id: string, text = id, earlierIds: string[] = []): LessonScreen {
  return {
    beside: { example: null, hasIcon: false, source: null, underline: null },
    content: { text },
    drawings: [],
    earlierIds,
    hiddenExplanations: 0,
    icon: null,
    id,
    isTyped: false,
    kind: "explanation",
    optionPictures: {},
    picture: null,
    savedAnswers: [],
    source: null,
    visual: null,
  };
}

const LESSON = [screen("a"), screen("b"), screen("c")];

function read(draft: typeof NO_DRAFT, screens: LessonScreen[]) {
  return viewScreens({ draft, screens }).map(({ content }) => content.text);
}

function view(id: string, draft = NO_DRAFT, screens = LESSON) {
  const found = viewScreens({ draft, screens }).find(({ key }) => key === id);

  if (!found) {
    throw new Error(`Expected ${id}`);
  }

  return found;
}

describe("someone's draft over a lesson a colleague publishes meanwhile", () => {
  it("follows its screens into the lesson's new version", () => {
    const draft = writeScreen(NO_DRAFT, view("b"), { content: { text: "Mine" } });
    const newer = [screen("a2", "a", ["a"]), screen("b2", "b", ["b"]), screen("c2", "c", ["c"])];

    expect(read(draft, newer)).toStrictEqual(["a", "Mine", "c"]);
  });

  it("keeps their new screens in place and the order this person chose", () => {
    const moved = moveScreen({ by: -1, draft: NO_DRAFT, key: "c", screens: LESSON });

    const { draft } = addScreen({
      at: 0,
      content: { text: "New" },
      draft: moved,
      kind: "explanation",
      screens: LESSON,
    });

    expect(read(draft, LESSON)).toStrictEqual(["New", "a", "c", "b"]);

    expect(read(draft, [screen("a"), screen("theirs"), screen("b"), screen("c")])).toStrictEqual([
      "New",
      "a",
      "theirs",
      "c",
      "b",
    ]);
  });

  it("loses nothing this person wrote in a screen they deleted, and says so", () => {
    const draft = writeScreen(NO_DRAFT, view("b"), { content: { text: "Mine" } });
    const views = viewScreens({ draft, screens: [screen("a"), screen("c")] });

    expect(views.map(({ content, isGone }) => [content.text, isGone])).toContainEqual([
      "Mine",
      true,
    ]);
  });

  it("brings back a screen this person deleted once they change its words", () => {
    const draft = deleteScreen({ draft: NO_DRAFT, screens: LESSON, view: view("b") });

    expect(read(draft, LESSON)).toStrictEqual(["a", "c"]);

    expect(read(draft, [screen("a"), screen("b", "Newer"), screen("c")])).toStrictEqual([
      "a",
      "Newer",
      "c",
    ]);
  });

  it("keeps what the buddy is to say on a screen a colleague publishes meanwhile", () => {
    const asked = { kind: "buddy" as const, suggestion: "simpler" as const };
    const answered = { ...screen("b"), savedAnswers: [{ asked, isOwn: true, text: "Before" }] };
    const place = toScreenPlace(view("b", NO_DRAFT, [answered]));
    const [shown] = viewAnswers({ draft: NO_DRAFT, place, withBlanks: false });

    if (!shown) {
      throw new Error("Expected the answer");
    }

    const draft = writeAnswer(NO_DRAFT, { place, view: shown }, { text: "Mine" });
    const newer = { ...answered, earlierIds: ["b"], id: "b2" };
    const lesson = { questions: [], screens: [newer] };

    expect(toSentAnswers(draft, lesson)).toStrictEqual([
      { asked, placeId: "b2", text: "Mine", was: "Before" },
    ]);

    expect(
      settleDraft({ draft, kept: [toAnswerKey("b2", asked)], screens: [newer] }).answers,
    ).toStrictEqual(draft.answers);

    expect(settleDraft({ draft, kept: [], screens: [newer] }).answers).toStrictEqual({});
  });

  it("sends no empty reason for the step that opens a process", () => {
    const { content } = startScreen("order");
    const blocks = readScreenBlocks({ content, kind: "activity" });

    expect(cleanContent(content, blocks)).toMatchObject({
      fields: { steps: [{ id: expect.any(String), text: "" }, { why: "" }, { why: "" }] },
    });

    expect(cleanContent(content, blocks)).not.toHaveProperty("fields.steps.0.why");
  });
});
