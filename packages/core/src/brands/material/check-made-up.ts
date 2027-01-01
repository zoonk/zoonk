import { toBoldParts } from "@zoonk/utils/bold-parts";
import { FIELD_LANGUAGE } from "@zoonk/utils/code-fence";
import { findCode } from "@zoonk/utils/inline-markup";
import { type CodeBlock, type DraftScreen } from "../lesson-drafts/draft-contract";
import { isRunOf, toCodeLines } from "./_utils/code-lines";
import { type BlockKind, type Material, type MaterialBlock } from "./material-contract";

/** As long as either gets, so a page of half-written ones is read as fast as any other. */
const LINK = /\[(?<label>[^\]]{0,1000})\]\([^)]{0,2000}\)/gu;
const ADDRESS = /https?:\/\/[^\s<>"'`)\]]+/gu;
const ESCAPED = /\\(?=[!-/:-@[-`{-~])/gu;

const toBare = (text: string) =>
  text
    .replaceAll(ESCAPED, "")
    .replaceAll("**", "")
    .replaceAll("`", "")
    .replaceAll(/[\u2018\u2019]/gu, "'")
    .replaceAll(/[\u201C\u201D]/gu, '"')
    .replaceAll(/\s+/gu, " ")
    .trim();

const toPlain = (text: string) => toBare(text.replaceAll(LINK, "$<label>"));

/**
 * Everything the material says, to look a name or a piece of code up in. `addresses` are where it
 * leads, behind a link's words too, and `code` is each command and all it puts in backticks. `whole`
 * keeps the addresses in the text.
 */
export type SaidIn = {
  addresses: ReadonlySet<string>;
  code: ReadonlySet<string>;
  exact: string;
  loose: string;
  whole: string;
};

/** The same one with and without what a sentence or a folder ends in. */
const toAddress = (url: string) => url.trim().replace(/[.,;:!?/]+$/u, "");

export const saysAddress = ({ addresses }: SaidIn, url: string) => addresses.has(toAddress(url));

export function toSaid({ blocks, pages }: Material): SaidIn {
  const words = pages.flatMap(({ pieces, title }) => [
    title,
    ...pieces.flatMap((piece) => ("words" in piece ? piece.words : [])),
  ]);

  const all = [...words, ...blocks.flatMap(({ code, name }) => [name, code])].join("\n");
  const exact = toPlain(all);
  const commands = blocks.filter(({ kind }) => kind === "commands");

  return {
    addresses: new Set(
      [...words, ...blocks.map(({ code }) => code)]
        .flatMap((text) => text.match(ADDRESS) ?? [])
        .map((url) => toAddress(url)),
    ),
    code: new Set([
      ...commands.flatMap(({ code }) => toCodeLines(code)),
      ...words.flatMap((text) => listCode(text)),
    ]),
    exact,
    loose: exact.toLowerCase(),
    whole: toBare(all),
  };
}

const CLOSED = /(?:\(\)|\s*\/?>)$/u;

const PATH = /^[\w.@()[\]-]+(?:\/[\w.@()[\]-]+)+$/u;

/** A page names its files from a folder it named before, and a lesson may say both as one path. */
function saysPath({ exact }: Pick<SaidIn, "exact">, code: string): boolean {
  const parts = PATH.test(code) ? code.split("/") : [];

  return parts.some(
    (_part, at) =>
      at > 0 &&
      exact.includes(`${parts.slice(0, at).join("/")}/`) &&
      exact.includes(parts.slice(at).join("/")),
  );
}

const ELIDED = /\s*(?:\.{3}|…)\s*/u;

/** `const modal = { ... }` names a piece of code by how it starts and how it ends. */
function saysEnds({ exact }: Pick<SaidIn, "exact">, code: string): boolean {
  const parts = code.split(ELIDED);
  let from = 0;

  return (
    parts.length > 1 &&
    parts[0] !== "" &&
    parts.every((part) => {
      const at = exact.indexOf(part, from);
      from = at + part.length;
      return at !== -1;
    })
  );
}

/** A function is often named as `send()` and a tag as `<time>`, where the page has more in them. */
export function saysCode(said: Pick<SaidIn, "exact">, code: string): boolean {
  const plain = toPlain(code).replace(CLOSED, "");
  return said.exact.includes(plain) || saysPath(said, plain) || saysEnds(said, toPlain(code));
}

/** What people copy is there in one piece: no path joined from two, and no link for its words alone. */
export const saysWhole = ({ whole }: Pick<SaidIn, "whole">, code: string) =>
  whole.includes(toBare(code));

export const saysName = ({ loose }: SaidIn, name: string) =>
  loose.includes(toPlain(name).toLowerCase());

export function listCode(text: string): string[] {
  const found: string[] = [];
  let rest = text;

  for (let code = findCode(rest); code; code = findCode(rest)) {
    found.push(code.content);
    rest = rest.slice(code.end);
  }

  return found;
}

export const listBold = (text: string) =>
  toBoldParts(text).flatMap((part) => (part.isBold ? part.text : []));

const isFrom = (code: string, sources: readonly MaterialBlock[], kinds: readonly BlockKind[]) =>
  sources.some((source) => kinds.includes(source.kind) && isRunOf(code, source.code));

/** A prompt, or what goes in a field: pages have them in the middle of a sentence too. */
const isToPaste = ({ language }: { language: string }) =>
  language === "" || language === FIELD_LANGUAGE;

function isBlockFrom(
  block: CodeBlock,
  { blocks, said }: { blocks: MaterialBlock[]; said: SaidIn },
) {
  if (block.type === "file" && isToPaste(block) && saysWhole(said, block.code)) {
    return block.name === "" || saysName(said, block.name);
  }

  if (block.type === "file") {
    const isNamed = (source: MaterialBlock) => source.name === block.name || source.name === "";
    const ofFile = blocks.filter((source) => block.name === "" || isNamed(source));

    return (
      (block.name === "" || saysCode(said, block.name)) &&
      isFrom(block.code, ofFile, ["file", "text"])
    );
  }

  if (block.type === "table") {
    return [block.header, ...block.rows.map(({ cells }) => cells)]
      .flat()
      .every((cell) => saysCode(said, cell));
  }

  return (
    toCodeLines(block.commands).every((line) => saysWhole(said, line)) &&
    (block.output.trim() === "" || isFrom(block.output, blocks, ["file", "output", "text"]))
  );
}

/**
 * What a screen tells people. A wrong answer is made up on purpose and a question can suppose
 * something, such as another company's address, so neither is here.
 */
function listWords(screen: DraftScreen): string[] {
  switch (screen.type) {
    case "code":
      return [screen.text, screen.why, ...screen.fixes.flatMap(({ fix, says }) => [says, fix])];
    case "picture":
    case "bars":
    case "compare":
    case "words":
      return [screen.text];
    case "try":
    case "which":
      return [screen.reveal];
    case "sort":
      return [screen.reveal, ...screen.cases.map(({ why }) => why)];
    default:
      return screen satisfies never;
  }
}

function sayBlock(block: CodeBlock): string {
  if (block.type === "table") {
    return block.header.join(" | ");
  }

  return block.type === "file" ? block.code : block.commands || block.output;
}

export type MadeUp = { screenId: string; text: string };

/** Code, commands, output and names that the material doesn't have, letter for letter. */
export function findMadeUp({
  material,
  screens,
}: {
  material: Material;
  screens: readonly DraftScreen[];
}): MadeUp[] {
  const said = toSaid(material);

  return screens.flatMap((screen) => {
    const words = listWords(screen);
    // What a picture's line names can be read on the picture.
    const hasPicture = "pictureId" in screen && screen.pictureId !== null;

    const invented = [
      ...(screen.type === "code"
        ? screen.blocks
            .filter((block) => !isBlockFrom(block, { blocks: material.blocks, said }))
            .map((block) => sayBlock(block))
        : []),
      ...(hasPicture
        ? []
        : [
            ...words.flatMap((text) => listCode(text)).filter((code) => !saysCode(said, code)),
            ...words.flatMap((text) => listBold(text)).filter((name) => !saysName(said, name)),
          ]),
    ];

    return invented.map((text) => ({ screenId: screen.id, text }));
  });
}
