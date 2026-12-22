import { type BoldPart } from "@zoonk/utils/bold-parts";

function readNode(node: Node, isBold: boolean): BoldPart[] {
  if (node instanceof Text) {
    return [{ isBold, text: node.data }];
  }

  if (node instanceof HTMLBRElement) {
    return [{ isBold, text: "\n" }];
  }

  return readParts(node, isBold || (node instanceof HTMLElement && node.tagName === "STRONG"));
}

/** What a field says now, bold included. */
export function readParts(root: Node, isBold = false): BoldPart[] {
  return [...root.childNodes].flatMap((node) => readNode(node, isBold));
}

function toNode({ isBold, text }: BoldPart): Node {
  if (!isBold) {
    return document.createTextNode(text);
  }

  const bold = document.createElement("strong");
  bold.append(text);
  return bold;
}

export function drawParts(root: HTMLElement, parts: readonly BoldPart[]): void {
  root.replaceChildren(...parts.map((part) => toNode(part)));
}

function measure(root: HTMLElement, node: Node, offset: number): number {
  const before = document.createRange();
  before.setStart(root, 0);
  before.setEnd(node, offset);
  return readParts(before.cloneContents()).reduce((sum, { text }) => sum + text.length, 0);
}

/** What's selected, counted in the field's characters. Null when it's somewhere else. */
export function readSelection(root: HTMLElement): { end: number; start: number } | null {
  const selection = document.getSelection();

  if (!selection || selection.rangeCount === 0) {
    return null;
  }

  const range = selection.getRangeAt(0);

  return root.contains(range.commonAncestorContainer)
    ? {
        end: measure(root, range.endContainer, range.endOffset),
        start: measure(root, range.startContainer, range.startOffset),
      }
    : null;
}

function findPlace(root: HTMLElement, at: number): { node: Node; offset: number } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let left = at;

  while (walker.nextNode()) {
    const { length } = walker.currentNode.nodeValue ?? "";

    if (left <= length) {
      return { node: walker.currentNode, offset: left };
    }

    left -= length;
  }

  return { node: root, offset: root.childNodes.length };
}

export function select(root: HTMLElement, { end, start }: { end: number; start: number }): void {
  const [from, to] = [findPlace(root, start), findPlace(root, end)];
  document.getSelection()?.setBaseAndExtent(from.node, from.offset, to.node, to.offset);
}
