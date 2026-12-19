import { removeCodeFences } from "@zoonk/utils/code-fence";
import { findMath, toOneLine } from "@zoonk/utils/math-spans";
import { type Formula } from "./math-key";
import { type RichInlineSegment } from "./rich-inline-segments";
import { parseRichBlocks, parseRichInline } from "./rich-text-parser";

function toFormulas(segments: readonly RichInlineSegment[]): Formula[] {
  return segments.flatMap((segment) =>
    segment.kind === "math" || segment.kind === "displayMath"
      ? [{ displayMode: segment.kind === "displayMath", text: segment.text }]
      : [],
  );
}

function formulasIn(text: string): Formula[] {
  const blocks = parseRichBlocks(text).flatMap((block) => {
    switch (block.kind) {
      case "code":
        return [];
      case "list":
        return block.items.flat();
      case "paragraph":
        return block.lines.flat();
      case "table":
        return [...block.header.flat(), ...block.rows.flatMap((row) => row.flat())];
      default:
        return block satisfies never;
    }
  });

  const prose = removeCodeFences(text);

  return [
    ...toFormulas(parseRichInline(toOneLine(prose))),
    ...toFormulas(parseRichInline(prose)),
    ...toFormulas(blocks),
  ];
}

export function collectFormulas(value: unknown, key: string | null = null): Formula[] {
  if (typeof value === "string") {
    return key === "math" && !findMath(value)
      ? [{ displayMode: true, text: value }]
      : formulasIn(value);
  }

  if (Array.isArray(value)) {
    return value.flatMap((item) => collectFormulas(item));
  }

  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([field, item]) => collectFormulas(item, field));
  }

  return [];
}
