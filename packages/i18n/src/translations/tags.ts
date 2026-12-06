import { type MessageFormatElement, TYPE } from "@formatjs/icu-messageformat-parser";
import { type Edit, applyEdits } from "./edits.ts";
import { isNamed, parseMessage, walk } from "./elements.ts";
import { type Shape } from "./messages.ts";

type Located = { location?: { start: { offset: number }; end: { offset: number } } };

function tagEdits({
  message,
  tag,
}: {
  message: string;
  tag: MessageFormatElement & Located;
}): Edit[] {
  if (tag.type !== TYPE.tag || !tag.location) {
    return [];
  }

  const first = tag.children.at(0)?.location;
  const last = tag.children.at(-1)?.location;
  const closing = `</${tag.value}>`;
  const openEnd = first ? first.start.offset : message.indexOf(">", tag.location.start.offset) + 1;
  const closeStart = last ? last.end.offset : tag.location.end.offset - closing.length;

  return [
    { end: openEnd, start: tag.location.start.offset, text: "" },
    { end: tag.location.end.offset, start: closeStart, text: "" },
  ];
}

function wrapEdits({
  elements,
  tag,
}: {
  elements: MessageFormatElement[];
  tag: Shape["tags"][number];
}) {
  const found: (MessageFormatElement & Located)[] = [];

  walk(elements, (element) => {
    const isPound = tag.wraps === "#" && element.type === TYPE.pound;
    const isArgument = isNamed(element) && "value" in element && element.value === tag.wraps;

    if (isPound || isArgument) {
      found.push(element);
    }
  });

  const located = found.flatMap((element) => (element.location ? [element.location] : []));

  return located.length > 0
    ? located.flatMap((location) => [
        { end: location.start.offset, start: location.start.offset, text: `<${tag.name}>` },
        { end: location.end.offset, start: location.end.offset, text: `</${tag.name}>` },
      ])
    : undefined;
}

/**
 * Apple and Android hold no tags, so a copy written there loses the web's; one written to the web gets back each tag
 * its English wraps around a single argument. A tag around words can't be placed in a translation it never saw, so
 * that copy can only come from a web copy. Undefined then.
 */
export function withTagsOf({ message, to }: { message: string; to: Shape }) {
  const elements = parseMessage(message);

  if (!elements) {
    return message;
  }

  const tags: MessageFormatElement[] = [];

  walk(elements, (element) => {
    if (element.type === TYPE.tag) {
      tags.push(element);
    }
  });

  if (to.tags.length === 0) {
    return applyEdits({ edits: tags.flatMap((tag) => tagEdits({ message, tag })), text: message });
  }

  if (tags.length > 0) {
    return message;
  }

  /** A plural repeats a tag in each branch, and each copy of what it wraps gets it once. */
  const unique = [...new Map(to.tags.map((tag) => [`${tag.name}\u{0}${tag.wraps}`, tag])).values()];
  const wraps = unique.map((tag) => wrapEdits({ elements, tag }));

  return wraps.every((edits) => edits !== undefined)
    ? applyEdits({ edits: wraps.flat(), text: message })
    : undefined;
}
