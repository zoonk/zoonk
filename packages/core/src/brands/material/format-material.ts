import { type Material, type MaterialBlock } from "./material-contract";

const KIND_NAMES: Record<MaterialBlock["kind"], string> = {
  commands: "commands",
  file: "code",
  output: "printed",
  table: "table",
  text: "text",
};

const toHeading = ({ isOptional, kind, language, marked, name, number }: MaterialBlock) =>
  [
    `[code ${number}]`,
    name || KIND_NAMES[kind],
    language && `(${language})`,
    marked.length > 0 &&
      `marked ${marked.map(({ from, to }) => (from === to ? from : `${from}-${to}`)).join(",")}`,
    isOptional && "optional",
  ]
    .filter(Boolean)
    .join(" ");

/** Each line under a number of its own, since a model names the lines it wants and never copies one. */
function formatBlock(block: MaterialBlock, blocks: readonly MaterialBlock[]): string {
  const same = blocks.find(({ code, number }) => number < block.number && code === block.code);

  if (same) {
    return `${toHeading(block)}: the same as [code ${same.number}]`;
  }

  const lines = block.code.split("\n").map((line, index) => `${index + 1}| ${line}`);
  return [toHeading(block), ...lines].join("\n");
}

/** A lesson's pages as its writer reads them: the words, and every block by its number. */
export function formatMaterial({ blocks, pages }: Material): string {
  const byNumber = new Map(blocks.map((block) => [block.number, block]));

  return pages
    .map(({ pieces, title }) =>
      [
        `# ${title}`,
        ...pieces.map((piece) => {
          if ("words" in piece) {
            return piece.words;
          }

          const block = byNumber.get(piece.block);
          return block ? formatBlock(block, blocks) : "";
        }),
      ].join("\n\n"),
    )
    .join("\n\n");
}

/** Files as the lessons before leave them, numbered on from the lesson's own. */
export function formatEarlier(files: readonly MaterialBlock[]): string {
  return files.map((file) => formatBlock(file, [])).join("\n\n");
}
