import { toBoldParts } from "@zoonk/utils/bold-parts";
import { findCode } from "@zoonk/utils/inline-markup";
import { type CodeBlock, type DraftScreen } from "../lesson-drafts/draft-contract";
import { isRunOf, toCodeLines } from "./_utils/code-lines";
import { type BlockKind, type Material, type MaterialBlock } from "./material-contract";

const LINK = /\[(?<label>[^\]]*)\]\([^)]*\)/gu;
const ESCAPED = /\\(?=[!-/:-@[-`{-~])/gu;

function toPlain(text: string): string {
  return text
    .replaceAll(LINK, "$<label>")
    .replaceAll(ESCAPED, "")
    .replaceAll("**", "")
    .replaceAll("`", "")
    .replaceAll(/[\u2018\u2019]/gu, "'")
    .replaceAll(/[\u201C\u201D]/gu, '"')
    .replaceAll(/\s+/gu, " ")
    .trim();
}

/**
 * Everything the material says, to look a name or a piece of code up in. `code` is each command and
 * all it puts in backticks.
 */
export type SaidIn = { code: ReadonlySet<string>; exact: string; loose: string };

export function toSaid({ blocks, pages }: Material): SaidIn {
  const words = pages.flatMap(({ pieces, title }) => [
    title,
    ...pieces.flatMap((piece) => ("words" in piece ? piece.words : [])),
  ]);

  const exact = toPlain([...words, ...blocks.flatMap(({ code, name }) => [name, code])].join("\n"));
  const commands = blocks.filter(({ kind }) => kind === "commands");

  return {
    code: new Set([
      ...commands.flatMap(({ code }) => toCodeLines(code)),
      ...words.flatMap((text) => listCode(text)),
    ]),
    exact,
    loose: exact.toLowerCase(),
  };
}

const CLOSED = /(?:\(\)|\s*\/?>)$/u;

/** A function is often named as `send()` and a tag as `<time>`, where the page has more in them. */
export const saysCode = ({ exact }: SaidIn, code: string) =>
  exact.includes(toPlain(code).replace(CLOSED, ""));

export const saysName = ({ loose }: SaidIn, name: string) =>
  loose.includes(toPlain(name).toLowerCase());

export function listCode(text: string): string[] {
  const found = findCode(text);
  return found ? [found.content, ...listCode(text.slice(found.end))] : [];
}

export const listBold = (text: string) =>
  toBoldParts(text).flatMap((part) => (part.isBold ? part.text : []));

const isFrom = (code: string, sources: readonly MaterialBlock[], kinds: readonly BlockKind[]) =>
  sources.some((source) => kinds.includes(source.kind) && isRunOf(code, source.code));

function isBlockFrom(
  block: CodeBlock,
  { blocks, said }: { blocks: MaterialBlock[]; said: SaidIn },
) {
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
    toCodeLines(block.commands).every((line) => saysCode(said, line)) &&
    (block.output.trim() === "" || isFrom(block.output, blocks, ["output", "text"]))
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
      ...words.flatMap((text) => listCode(text)).filter((code) => !saysCode(said, code)),
      ...(hasPicture
        ? []
        : words.flatMap((text) => listBold(text)).filter((name) => !saysName(said, name))),
    ];

    return invented.map((text) => ({ screenId: screen.id, text }));
  });
}
