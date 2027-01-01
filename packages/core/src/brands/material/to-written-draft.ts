import {
  type CompanyLesson,
  type CompanyLessonScreen,
} from "@zoonk/ai/tasks/brands/write-company-lesson";
import { withoutBold } from "@zoonk/utils/bold-parts";
import { toActionUrl, toShownAddress } from "../lesson-drafts/action-address";
import {
  type CodeBlock,
  type DraftScreen,
  type LessonDraft,
  MAX_GUESSES,
  type ScreenOf,
} from "../lesson-drafts/draft-contract";
import { writePlacePath } from "../lesson-drafts/place-path";
import {
  type SaidIn,
  listBold,
  listCode,
  saysAddress,
  saysCode,
  saysName,
  toSaid,
} from "./check-made-up";
import { type Material, type MaterialBlock } from "./material-contract";
import { type KnownBlocks, showBlocks } from "./show-blocks";

type Screen<Type extends CompanyLessonScreen["type"]> = Extract<
  CompanyLessonScreen,
  { type: Type }
>;

type Known = KnownBlocks & {
  /** Where a screen can lead besides the addresses in the material. */
  hosts: ReadonlySet<string>;
  pictureIds: readonly string[];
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

function toCodeScreen(screen: Screen<"code">, known: Known, isFirst: boolean): DraftScreen | null {
  const blocks = showBlocks(screen.shows, { ...known, isFirst });
  const isKnown = (text: string) => listCode(text).every((code) => saysCode(known.said, code));

  return blocks.length === 0
    ? null
    : {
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

function toPictureScreen(screen: Screen<"picture">, known: Known, isFirst: boolean): DraftScreen {
  const pictureId = known.pictureIds[screen.picture - 1] ?? null;

  return {
    alt: pictureId ? screen.shows : "",
    frame: null,
    id: crypto.randomUUID(),
    link: toLink(screen.link, known),
    pictureId,
    place: null,
    ring: pictureId && !isFirst ? screen.press : null,
    text: pictureId ? screen.line : keepNames(screen.line, known.said),
    type: "picture",
  };
}

/** Drawn from the material's own names: one it never says waits for a picture instead. */
function toPlaceScreen(screen: Screen<"place">, { said, ...known }: Known): DraftScreen {
  const { kind, label, line, path, value } = screen;
  // An option goes by its own name, under its setting's.
  const isOption = kind === "choose" && value !== "" && saysName(said, value);
  const name = isOption ? value : label;
  const places = isOption ? [...path, label] : path;

  const shared = {
    id: crypto.randomUUID(),
    link: toLink(screen.link, { ...known, said }),
    text: keepNames(line, said),
  };

  if (kind === "run" && saysCode(said, label)) {
    const commands = label.replaceAll("`", "");
    const block: CodeBlock = { commands, id: "0", output: "", type: "terminal" };
    return { ...shared, blocks: [block], fixes: [], type: "code", why: "" };
  }

  return {
    ...shared,
    alt: "",
    frame: null,
    pictureId: null,
    place:
      name && kind !== "run" && saysName(said, name)
        ? {
            kind,
            label: name,
            path: writePlacePath(places.filter((place) => saysName(said, place))),
            value: kind === "type" && saysName(said, value) ? value : "",
          }
        : null,
    ring: null,
    type: "picture",
  };
}

function toWordsScreen(screen: Screen<"words">, known: Known): DraftScreen {
  return {
    id: crypto.randomUUID(),
    link: toLink(screen.link, known),
    text: keepNames(screen.line, known.said),
    type: "words",
  };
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
      return toCodeScreen(screen, known, index === 0);
    case "picture":
      return toPictureScreen(screen, known, index === 0);
    case "place":
      return toPlaceScreen(screen, known);
    case "words":
      return toWordsScreen(screen, known);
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
  website,
}: {
  earlier: readonly MaterialBlock[];
  lesson: CompanyLesson;
  material: Material;
  pictureIds: readonly string[];
  place: LessonPlace;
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
