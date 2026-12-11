import { type OfficeContentNode } from "officeparser";

const DIGITS = /^\p{Decimal_Number}+$/u;
const WRAPPED_LINE_HEIGHT = 2;

function separatesNumbers({
  cellWidth,
  current,
  previous,
}: {
  cellWidth: number;
  current: OfficeContentNode;
  previous: OfficeContentNode | undefined;
}) {
  const before = previous?.bounds;
  const after = current.bounds;

  if (
    previous?.type !== "text" ||
    current.type !== "text" ||
    !DIGITS.test(previous.text ?? "") ||
    !DIGITS.test(current.text ?? "") ||
    before?.baseline === undefined ||
    after?.baseline === undefined ||
    Math.max(before.x, after.x) >= Math.min(before.x + before.width, after.x + after.width)
  ) {
    return false;
  }

  const distance = Math.abs(after.baseline - before.baseline);
  const height = Math.max(before.height, after.height);

  const couldWrap =
    cellWidth < before.width + after.width && distance <= height * WRAPPED_LINE_HEIGHT;

  return distance >= height / 2 && !couldWrap;
}

function readCellParagraph({
  cellWidth,
  node,
}: {
  cellWidth: number;
  node: OfficeContentNode;
}): string {
  const text = node.text ?? "";
  const runs = node.children ?? [];

  if (node.type !== "paragraph" || runs.map((run) => run.text ?? "").join("") !== text) {
    return text;
  }

  return runs
    .map((run, index) => {
      const separates = separatesNumbers({ cellWidth, current: run, previous: runs[index - 1] });
      return `${separates ? " " : ""}${run.text ?? ""}`;
    })
    .join("");
}

/**
 * officeparser joins digits across baselines, but keeps each run's position in the AST.
 * Remove once https://github.com/harshankur/officeParser/issues/170 ships.
 */
export function separatePdfTableNumbers(node: OfficeContentNode): void {
  const children = node.children ?? [];

  if (node.type === "cell") {
    const cellWidth = node.bounds?.width ?? Number.POSITIVE_INFINITY;
    const paragraphs = children.map((child) => readCellParagraph({ cellWidth, node: child }));

    if (paragraphs.some((text, index) => text !== (children[index]?.text ?? ""))) {
      node.text = paragraphs.join("\n").trim();
    }
  }

  children.forEach((child) => separatePdfTableNumbers(child));
}
