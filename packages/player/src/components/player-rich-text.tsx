"use client";

import { CodeSnippet } from "@zoonk/learn/code/code-listing";
import { RichInlineSegments } from "@zoonk/learn/rich-text/rich-inline-segments";
import { parseRichInline, parseRichLine } from "@zoonk/learn/rich-text/rich-text-parser";
import { readWholeCodeFence } from "@zoonk/utils/code-fence";
import { stripWrappingQuotes } from "@zoonk/utils/string";

export function PlayerRichText({ text }: { text: string }) {
  const code = readWholeCodeFence(text);

  if (code) {
    return <CodeSnippet code={code.code} language={code.language} />;
  }

  return (
    <RichInlineSegments
      segments={parseRichLine({ parseProse: parseRichInline, text: stripWrappingQuotes(text) })}
    />
  );
}
