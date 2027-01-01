import {
  type CompanyLesson,
  type CompanyLessonScreen,
} from "@zoonk/ai/tasks/brands/write-company-lesson";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { FIELD_LANGUAGE } from "@zoonk/utils/code-fence";
import { readVideoAddress, toPlayerAddress } from "@zoonk/utils/video-address";
import { toActionUrl, toShownAddress } from "../lesson-drafts/action-address";
import {
  type CodeBlock,
  type DraftScreen,
  type LessonDraft,
  MAX_GUESSES,
  type ScreenOf,
} from "../lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS, countCharacters } from "../lessons/page-lesson-limits";
import {
  type SaidIn,
  listBold,
  listCode,
  saysAddress,
  saysCode,
  saysName,
  saysWhole,
  toSaid,
} from "./check-made-up";
import { type Material, type MaterialBlock, type MaterialVideo } from "./material-contract";
import { isTyped } from "./read-material";
import { type KnownBlocks, showBlocks } from "./show-blocks";
import { toShownPart } from "./shown-part";

type Screen<Type extends CompanyLessonScreen["type"]> = Extract<
  CompanyLessonScreen,
  { type: Type }
>;

type Known = KnownBlocks & {
  /** Where a screen can lead besides the addresses in the material. */
  hosts: ReadonlySet<string>;
  pictureIds: readonly string[];
  /** The blocks some screen after the first has too. */
  shownLater: ReadonlySet<number>;
  video: MaterialVideo | null;
};

function toLink(
  link: Screen<"code">["link"],
  { hosts, said }: Pick<Known, "hosts" | "said">,
): ScreenOf<"code">["link"] {
  const url = link && toActionUrl(link.url);

  if (!link || !url) {
    return null;
  }

  const isTheirs = URL.canParse(url) && hosts.has(new URL(url).hostname);

  return isTheirs || saysAddress(said, link.url)
    ? { label: link.label, url: toShownAddress(url) }
    : null;
}

/** One too long for a list is left out, and the screen goes by its first words. */
const toName = (name: string): { name?: string } =>
  name && countCharacters(name) <= PAGE_LESSON_LIMITS.name ? { name } : {};

/**
 * Bold is for the product's own names: what the material writes as code stays code, and words it
 * doesn't have stay as plain words.
 */
function keepNames(text: string, said: SaidIn): string {
  const line = listBold(text)
    .filter((name) => said.code.has(name))
    .reduce((words, code) => words.replaceAll(`**${code}**`, `\`${code}\``), text);

  return listBold(line).every((name) => saysName(said, name)) ? line : withoutBold(line);
}

function toCodeScreen(
  screen: Screen<"code">,
  known: Known,
  blocks: CodeBlock[],
): DraftScreen | null {
  const isKnown = (text: string) => listCode(text).every((code) => saysCode(known.said, code));

  return blocks.length === 0
    ? null
    : {
        ...toName(screen.name),
        blocks,
        fixes: screen.fixes
          .filter(({ fix, says }) => fix && says && isKnown(says) && isKnown(fix))
          .map(({ fix, says }, index) => ({
            fix: keepNames(fix, known.said),
            id: String(index),
            says: keepNames(says, known.said),
          })),
        id: crypto.randomUUID(),
        link: toLink(screen.link, known),
        text: keepNames(screen.line, known.said),
        type: "code",
        why: keepNames(screen.why, known.said),
      };
}

/** All of it on the first screen, and on another the part where someone does that step. */
function toVideo(
  video: MaterialVideo | null,
  { isFirst, pictureId }: { isFirst: boolean; pictureId: string | null },
): ScreenOf<"picture">["video"] {
  const found = video && readVideoAddress(video.url);
  const moment = video && pictureId ? video.moments[pictureId] : null;

  if (!found || (!isFirst && !moment)) {
    return null;
  }

  return {
    url: toPlayerAddress(
      moment && !isFirst
        ? { ...found, end: Math.ceil(moment.end), start: Math.floor(moment.start) }
        : found,
    ),
  };
}

function toPictureScreen(screen: Screen<"picture">, known: Known, isFirst: boolean): DraftScreen {
  const pictureId = known.pictureIds[screen.picture - 1] ?? null;
  const ring = pictureId && !isFirst ? screen.press : null;
  // What stands for a whole video is all of a moment of it, with whoever talks.
  const isWhole = isFirst && known.video !== null;

  return {
    ...toName(screen.name),
    alt: pictureId ? screen.shows : "",
    frame: pictureId && !isWhole ? toShownPart(screen.part, ring) : null,
    id: crypto.randomUUID(),
    link: toLink(screen.link, known),
    pictureId,
    ring,
    text: pictureId ? screen.line : keepNames(screen.line, known.said),
    type: "picture",
    video: pictureId ? toVideo(known.video, { isFirst, pictureId }) : null,
  };
}

/** What people copy that no block of the material has by itself, each in one of its own. */
function toCopied(copies: Screen<"words">["copies"], said: SaidIn): CodeBlock[] {
  return copies
    .filter(({ text }) => saysWhole(said, text))
    .map(({ field, text }, index) => {
      const id = String(index);
      const name = copies.length > 1 && saysName(said, field) ? field : "";

      return isTyped(text)
        ? { commands: text, id, output: "", type: "terminal" }
        : { code: text, id, language: name && FIELD_LANGUAGE, marked: [], name, type: "file" };
    });
}

function toWordsScreen(screen: Screen<"words">, known: Known, isFirst: boolean): DraftScreen {
  const shared = {
    ...toName(screen.name),
    id: crypto.randomUUID(),
    link: toLink(screen.link, known),
    text: keepNames(screen.line, known.said),
  };

  if (isFirst && known.video) {
    return {
      ...shared,
      alt: "",
      frame: null,
      pictureId: known.video.posterId,
      ring: null,
      type: "picture",
      video: toVideo(known.video, { isFirst, pictureId: null }),
    };
  }

  const blocks = toCopied(screen.copies, known.said);

  return blocks.length > 0
    ? { ...shared, blocks, fixes: [], type: "code", why: "" }
    : { ...shared, type: "words" };
}

/** What an app or a command answers with. */
const ANSWERS: ReadonlySet<string> = new Set(["json", "xml"]);

/** What a lesson opens on is what people end with: nothing to type, and no file to save. */
const toResults = (blocks: readonly CodeBlock[]): CodeBlock[] =>
  blocks.flatMap((block): CodeBlock[] => {
    if (block.type === "table") {
      return [block];
    }

    if (block.type === "terminal") {
      return block.output.trim() ? [{ ...block, commands: "" }] : [];
    }

    return ANSWERS.has(block.language) && !block.name
      ? [{ commands: "", id: block.id, output: block.code, type: "terminal" }]
      : [];
  });

/** A page's video is the better first look at what a later screen shows again, where people get it. */
function toFirstCode(screen: Screen<"code">, known: Known): DraftScreen | null {
  const blocks = toResults(showBlocks(screen.shows, { ...known, isFirst: true }));
  const isRepeated = screen.shows.every(({ code }) => known.shownLater.has(code));

  return blocks.length === 0 || (known.video && isRepeated)
    ? toWordsScreen({ ...screen, copies: [], type: "words" }, known, true)
    : toCodeScreen(screen, known, blocks);
}

function toGuess(screen: Screen<"guess">): DraftScreen | null {
  const right = screen.options.filter(({ isRight }) => isRight).length;
  const count = screen.options.length;

  return right === 1 && count > 1 && count <= MAX_GUESSES
    ? {
        id: crypto.randomUUID(),
        options: screen.options.map(({ isRight, text }, index) => ({
          id: String(index),
          isCorrect: isRight,
          text,
        })),
        question: screen.question,
        reveal: screen.reveal,
        type: "try",
      }
    : null;
}

function toScreen(screen: CompanyLessonScreen, known: Known, index: number): DraftScreen | null {
  switch (screen.type) {
    case "code":
      return index === 0
        ? toFirstCode(screen, known)
        : toCodeScreen(screen, known, showBlocks(screen.shows, { ...known, isFirst: false }));
    case "picture":
      return toPictureScreen(screen, known, index === 0);
    case "words":
      return toWordsScreen(screen, known, index === 0);
    case "guess":
      return toGuess(screen);
    default:
      return screen satisfies never;
  }
}

/** A guess comes right before the screen that shows its answer, so one with nothing after it goes. */
function withoutLooseGuess(screens: readonly DraftScreen[]): DraftScreen[] {
  return screens.filter((screen, index) => {
    const next = screens[index + 1];
    return screen.type !== "try" || (next !== undefined && next.type !== "try");
  });
}

export type LessonPlace = Pick<LessonDraft, "language" | "problemId" | "productId" | "title">;

/** What a model wrote, with the material's own lines in the places it named. */
export function toWrittenDraft({
  earlier,
  lesson,
  material,
  pictureIds,
  place,
  video = null,
  website,
}: {
  earlier: readonly MaterialBlock[];
  lesson: CompanyLesson;
  material: Material;
  pictureIds: readonly string[];
  place: LessonPlace;
  video?: MaterialVideo | null;
  website: string | null;
}): LessonDraft {
  const all = [...material.blocks, ...earlier];
  const addresses = [website, ...material.pages.map(({ url }) => url)];

  const known: Known = {
    blocks: new Map(all.map((block) => [block.number, block])),
    earlier,
    hosts: new Set(
      addresses.flatMap((url) => (url && URL.canParse(url) ? new URL(url).hostname : [])),
    ),
    pictureIds,
    said: toSaid({ ...material, blocks: all }),
    shownLater: new Set(
      lesson.screens
        .slice(1)
        .flatMap((screen) => (screen.type === "code" ? screen.shows.map(({ code }) => code) : [])),
    ),
    video,
  };

  return {
    action: { label: lesson.button, url: website ? toShownAddress(website) : "" },
    cover: null,
    kind: "howTo",
    language: place.language,
    problemId: place.problemId,
    productId: place.productId,
    screens: withoutLooseGuess(
      lesson.screens.flatMap((screen, index) => toScreen(screen, known, index) ?? []),
    ),
    title: place.title.trim() || lesson.title,
  };
}
