import { type LessonScreen } from "@zoonk/core/brands/courses/get-brand-lesson";
import { toAnswerKey } from "@zoonk/core/brands/courses/saved-answer";
import { describe, expect, it } from "vitest";
import {
  addExplanation,
  toScreenPlace,
  toSentAnswers,
  viewAnswers,
  writeAnswer,
} from "./draft-answers";
import { findLessonMissing, isChanged } from "./draft-checks";
import { NO_DRAFT } from "./draft-schema";
import { isOrderTheirs, viewScreens } from "./draft-views";
import {
  type ScreenEdit,
  addScreen,
  changeScreen,
  deleteScreen,
  moveScreen,
  putBackScreen,
  settleDraft,
  startPress,
  takeTheirOrder,
  takeTheirScreen,
} from "./draft-writes";
import { cleanContent } from "./layout";
import { startScreen } from "./new-screens";
import { readScreenBlocks } from "./screen-layout";
import { toSentLesson } from "./to-sent-lesson";

function screen(key: string, text = key): LessonScreen {
  return {
    beside: { example: null, hasIcon: false, source: null, underline: null },
    content: { text },
    drawings: [],
    hiddenExplanations: 0,
    icon: null,
    id: crypto.randomUUID(),
    isTyped: false,
    key,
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

function write(
  key: string,
  change: ReturnType<ScreenEdit>,
  { draft = NO_DRAFT, screens = LESSON } = {},
) {
  return changeScreen({ draft, edit: () => change, key, screens });
}

function lessonOf(screens: LessonScreen[]) {
  return {
    id: "lesson",
    ideas: [],
    questions: [],
    screens,
    topics: [],
    writing: "completed" as const,
  };
}

function send(draft: typeof NO_DRAFT, screens: LessonScreen[]) {
  return toSentLesson({ draft, lesson: lessonOf(screens), requestKey: "press" });
}

describe("someone's draft over a lesson a colleague publishes meanwhile", () => {
  it("follows its screens into the lesson's new version", () => {
    const draft = write("b", { content: { text: "Mine" } });
    const newer = [screen("a"), screen("b"), screen("c")];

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
    const draft = write("b", { content: { text: "Mine" } });
    const views = viewScreens({ draft, screens: [screen("a"), screen("c")] });

    expect(views.map(({ content, isGone }) => [content.text, isGone])).toContainEqual([
      "Mine",
      true,
    ]);
  });

  it("keeps the source this person chose when they take a colleague's words", () => {
    const source = { id: crypto.randomUUID(), page: 2 };
    const seen = view("b");

    const draft = write("b", {
      beside: { ...seen.beside, source },
      content: { text: "Mine" },
      sourceTitle: "Bike guide",
    });

    const newer = [screen("a"), screen("b", "Theirs"), screen("c")];
    const both = view("b", draft, newer);

    expect(both).toMatchObject({ conflicts: [["text"]], isTheirs: false });

    const taken = view("b", takeTheirScreen(draft, both, both.conflicts), newer);

    expect(taken).toMatchObject({ beside: { source }, content: { text: "Theirs" } });
    expect(taken.isChanged).toBe(true);
  });

  it("brings back a screen this person deleted once they change its words", () => {
    const draft = deleteScreen({ draft: NO_DRAFT, ideas: [], screens: LESSON, view: view("b") });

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
    const newer = { ...answered, id: crypto.randomUUID() };
    const lesson = { questions: [], screens: [newer] };

    expect(toSentAnswers(draft, lesson)).toStrictEqual([
      { asked, placeId: "b", text: "Mine", was: "Before" },
    ]);

    expect(
      settleDraft({ draft, kept: [toAnswerKey("b", asked)], pressed: draft }).answers,
    ).toStrictEqual(draft.answers);

    expect(settleDraft({ draft, kept: [], pressed: draft }).answers).toStrictEqual({});
  });

  it("brings back a screen this person deleted once a colleague says where it's from", () => {
    const draft = deleteScreen({ draft: NO_DRAFT, ideas: [], screens: LESSON, view: view("b") });

    const [first, second, third] = LESSON;

    if (!first || !second || !third) {
      throw new Error("Expected three screens");
    }

    const source = { id: "source", page: 2 };
    const cited = { ...second, beside: { ...second.beside, source } };
    const screens = [first, cited, third];

    expect(viewScreens({ draft, screens }).map(({ isBack, key }) => [key, isBack])).toStrictEqual([
      ["a", false],
      ["b", true],
      ["c", false],
    ]);

    expect(send(draft, screens).screens.deleted).toStrictEqual([]);
  });

  it("follows a colleague's order while this person only added a screen", () => {
    const { draft } = addScreen({
      at: 3,
      content: { text: "New" },
      draft: NO_DRAFT,
      kind: "explanation",
      screens: LESSON,
    });

    const moved = [screen("b"), screen("a"), screen("c")];

    expect(read(draft, moved)).toStrictEqual(["b", "a", "c", "New"]);
    expect(isOrderTheirs({ draft, screens: moved })).toBe(false);

    const mine = moveScreen({ by: 1, draft, key: "b", screens: LESSON });

    expect(read(mine, moved)).toStrictEqual(["a", "c", "b", "New"]);
    expect(isOrderTheirs({ draft: mine, screens: moved })).toBe(true);

    const theirs = takeTheirOrder(mine, moved);

    expect(read(theirs, moved)).toStrictEqual(["b", "New", "a", "c"]);
    expect(isOrderTheirs({ draft: theirs, screens: moved })).toBe(false);
  });

  it("leaves nothing of a closing screen added and deleted, and brings it back whole", () => {
    const { draft, key } = addScreen({
      at: 3,
      content: {},
      draft: NO_DRAFT,
      kind: "summary",
      screens: LESSON,
    });

    const list = [{ about: "", key: "idea", label: "", text: "" }];
    const recap = { ...draft, ideas: { list, was: [] } };
    const gone = view(key, recap);

    const after = deleteScreen({ draft: recap, ideas: [], screens: LESSON, view: gone });

    expect(findLessonMissing(after, lessonOf(LESSON))).toBeNull();
    expect(isChanged(after, lessonOf(LESSON))).toBe(false);
    expect(send(after, LESSON)).not.toHaveProperty("ideas", expect.anything());

    const back = putBackScreen({ at: 3, before: recap, draft: after, screens: LESSON, view: gone });

    expect(back.ideas).toStrictEqual(recap.ideas);
  });

  it("adds nothing again that went live without this person hearing of it", () => {
    const { draft, key } = addScreen({
      at: 3,
      content: { text: "New" },
      draft: NO_DRAFT,
      kind: "explanation",
      screens: LESSON,
    });

    const pressed = startPress(draft, lessonOf(LESSON));

    expect(startPress(pressed, lessonOf(LESSON)).requestKey).toBe(pressed.requestKey);

    // It's there now, with an id of each option and all else our side fills in.
    const live = [...LESSON, { ...screen(key, "New"), content: { basis: null, text: "New" } }];

    expect(isChanged(pressed, lessonOf(live))).toBe(false);

    const edited = changeScreen({
      draft: pressed,
      edit: ({ content }) => ({ content: { ...content, text: "Newer" } }),
      key,
      screens: live,
    });

    expect(send(startPress(edited, lessonOf(live)), live).screens.list.at(-1)).toMatchObject({
      edit: { content: { basis: null, text: "Newer" }, was: { content: { text: "New" } } },
      id: key,
    });
  });

  it("adds a picture that finished uploading late, and nothing older with it", () => {
    const picture = { id: "photo", url: "/photo.png" };

    const land = (draft: typeof NO_DRAFT) =>
      changeScreen({
        draft,
        edit: ({ content }) => ({ content: { ...content, image: { alt: "" } }, picture }),
        key: "b",
        screens: LESSON,
      });

    const typed = write("b", { content: { text: "Typed meanwhile" } });

    expect(view("b", land(typed))).toMatchObject({
      content: { image: { alt: "" }, text: "Typed meanwhile" },
      picture,
    });

    const pressed = startPress(typed, lessonOf(LESSON));
    const settled = settleDraft({ draft: land(pressed), kept: [], pressed });
    const live = [screen("a"), screen("b", "Typed meanwhile"), screen("c")];

    expect(settleDraft({ draft: pressed, kept: [], pressed }).screens).toStrictEqual({});

    expect(view("b", settled, live)).toMatchObject({
      conflicts: [],
      content: { image: { alt: "" }, text: "Typed meanwhile" },
      isChanged: true,
      isTheirs: false,
      picture,
    });
  });

  it("keeps a new explanation apart from the saved one its answer starts like", () => {
    const asked = { kind: "answer" as const, words: "5" };

    const place = {
      id: "b",
      live: [{ asked, isOwn: true, text: "Count again." }],
      willChange: false,
    };

    const draft = addExplanation(NO_DRAFT, "b");
    const added = viewAnswers({ draft, place, withBlanks: false }).find(({ isNew }) => isNew);

    if (!added) {
      throw new Error("Expected the new explanation");
    }

    const typed = writeAnswer(draft, { place, view: added }, { words: "5" });

    expect(viewAnswers({ draft: typed, place, withBlanks: false })).toMatchObject([
      { isNew: false, text: "Count again." },
      { isNew: true, key: added.key, text: "" },
    ]);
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
