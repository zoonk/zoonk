import { type MessageFormatElement, TYPE } from "@formatjs/icu-messageformat-parser";
import { type Edit, applyEdits } from "./edits.ts";
import { isNamed, parseMessage, walk } from "./elements.ts";
import { type Shape } from "./messages.ts";

type TagElement = Extract<MessageFormatElement, { type: TYPE.tag }>;

function tagElements(message: string) {
  const tags: TagElement[] = [];

  walk(parseMessage(message) ?? [], (element) => {
    if (element.type === TYPE.tag) {
      tags.push(element);
    }
  });

  return tags;
}

/** Renames a tag, or removes it and keeps its words when `name` is undefined. */
function tagEdits({
  message,
  tag,
  name,
}: {
  message: string;
  tag: TagElement;
  name: string | undefined;
}): Edit[] {
  if (!tag.location || tag.value === name) {
    return [];
  }

  const first = tag.children.at(0)?.location;
  const last = tag.children.at(-1)?.location;
  const { start, end } = tag.location;
  const openEnd = first ? first.start.offset : message.indexOf(">", start.offset) + 1;
  const closeStart = last ? last.end.offset : end.offset - `</${tag.value}>`.length;

  return [
    { end: openEnd, start: start.offset, text: name ? `<${name}>` : "" },
    { end: end.offset, start: closeStart, text: name ? `</${name}>` : "" },
  ];
}

/** Wraps every place the message shows `shown`, an argument's name or a plural's `#`; undefined when none does. */
function wrapped({ message, name, shown }: { message: string; name: string; shown: string }) {
  const edits: Edit[] = [];

  walk(parseMessage(message) ?? [], (element) => {
    const isShown = shown.startsWith("#")
      ? element.type === TYPE.pound
      : isNamed(element) && "value" in element && element.value === shown;

    if (isShown && element.location) {
      const { start, end } = element.location;

      edits.push(
        { end: start.offset, start: start.offset, text: `<${name}>` },
        { end: end.offset, start: end.offset, text: `</${name}>` },
      );
    }
  });

  return edits.length > 0 ? applyEdits({ edits, text: message }) : undefined;
}

/**
 * Gives a copy the tags its own English writes: one around the same words takes that English's name for it, one its
 * English doesn't have goes, and one only its English has is put back around the single argument it wraps. A tag around
 * words can't be placed in a translation that never had it, so that copy can only come from one that does. Undefined
 * then.
 */
export function withTagsOf({ message, from, to }: { message: string; from: Shape; to: Shape }) {
  if (from.tags.length === 0 && to.tags.length === 0) {
    return message;
  }

  const names = new Map(
    from.tags.flatMap((tag) => {
      const match = to.tags.find(({ words }) => words === tag.words);
      return match ? [[tag.name, match.name] as const] : [];
    }),
  );

  const tags = tagElements(message);
  const written = new Set(tags.map((tag) => names.get(tag.value)));

  const renamed = applyEdits({
    edits: tags.flatMap((tag) => tagEdits({ message, name: names.get(tag.value), tag })),
    text: message,
  });

  /** A plural repeats a tag in each branch, and each copy of what it wraps gets it once. */
  const missing = new Map(
    to.tags
      .filter(({ name }) => !written.has(name))
      .map((tag) => [`${tag.name}\u{0}${tag.shown}`, tag]),
  );

  return [...missing.values()].reduce<string | undefined>((text, { name, shown }) => {
    const argument = shown === undefined ? undefined : to.names[shown];
    return text && argument ? wrapped({ message: text, name, shown: argument }) : undefined;
  }, renamed);
}
