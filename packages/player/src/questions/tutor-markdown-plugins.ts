"use client";

import { rehypeEnclosuresAsRows } from "@zoonk/learn/rich-text/math-enclosures";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useMemo } from "react";
import { type MathPlugin, type PluginConfig } from "streamdown";

/** Math in an answer: Streamdown's math plugin reads `$$…$$` only, so single dollars stay text. */
function needsMath(text: string): boolean {
  return text.includes("$$") || text.includes(String.raw`\(`) || text.includes(String.raw`\[`);
}

const MERMAID_FENCE = /(?:`{3,}|~{3,})[ \t]*mermaid/iu;

function needsMermaid(text: string): boolean {
  return MERMAID_FENCE.test(text);
}

// KaTeX's default HTML needs its stylesheet; MathML, which lessons draw too, needs none.
const mathPlugin = createOnDemand(() =>
  Promise.all([import("@streamdown/math"), import("rehype-katex")]).then(
    ([{ math }, { default: rehypeKatex }]): MathPlugin => ({
      ...math,
      rehypePlugin: {
        plugins: [
          [rehypeKatex, { errorColor: "var(--color-muted-foreground)", output: "mathml" }],
          rehypeEnclosuresAsRows,
        ],
      },
    }),
  ),
);

// Mermaid 12's own defaults download a second layout engine, larger than the rest of Mermaid, for a flowchart.
const mermaidPlugin = createOnDemand(() =>
  import("@streamdown/mermaid").then(({ createMermaidPlugin }) =>
    createMermaidPlugin({ config: { layout: "dagre", look: "classic" } }),
  ),
);

export function preloadMarkdownPlugins(texts: readonly string[]) {
  if (texts.some((text) => needsMath(text))) {
    void mathPlugin.load();
  }

  if (texts.some((text) => needsMermaid(text))) {
    void mermaidPlugin.load();
  }
}

export function useMarkdownPlugins({
  isStreaming,
  text,
}: {
  isStreaming: boolean;
  text: string;
}): PluginConfig {
  const wait = isStreaming ? false : undefined;
  const math = mathPlugin.useModule({ enabled: needsMath(text), wait });
  const mermaid = mermaidPlugin.useModule({ enabled: needsMermaid(text), wait });

  return useMemo(() => ({ ...(math && { math }), ...(mermaid && { mermaid }) }), [math, mermaid]);
}
