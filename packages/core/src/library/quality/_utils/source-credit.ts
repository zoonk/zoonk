import { type LessonVisual, type WrittenVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { collectJsonStrings } from "@zoonk/utils/json";

const SOURCE_LINE =
  /(?:^|[|([.,;:!?“"—–]|\s-\s)\s*[-*>_#`]*\s*(?:fontes?|sources?|fuentes?|quellen?|data source|adaptado de|adapted from)[*_\s]*:/iu;

const PUBLISHER_PREFIX =
  /^(?:\p{Lu}{2,}|\p{Lu}[\p{L}\s]*(?:Agency|Bank|Bureau|Institute|Office|Organization|Service))\s*(?:[,—–:]|\s-\s)/u;

const PUBLICATION =
  /\b(?:census|censo|survey|enquête|encuesta|erhebung|report|relatório|bulletin|boletim|dataset)\b/iu;

type Visual = LessonVisual | WrittenVisual;

function visualTexts(visual: Visual | null): string[] {
  if (!visual || !("source" in visual)) {
    return collectJsonStrings(visual);
  }

  const { drawnFrom: _drawnFrom, source: _source, sourceUrl: _sourceUrl, ...visible } = visual;
  return collectJsonStrings(visible);
}

export function findUnboundSourceCredit({
  texts,
  visual = null,
}: {
  texts: readonly string[];
  visual?: Visual | null;
}): string | null {
  const line = [...texts, ...visualTexts(visual)]
    .flatMap((text) => text.split("\n"))
    .find((text) => SOURCE_LINE.test(text));

  const title = visual?.title.trim();
  const publisher = title?.match(PUBLISHER_PREFIX)?.[0];

  const credit =
    line ?? (publisher && title && PUBLICATION.test(title.slice(publisher.length)) ? title : null);

  return credit
    ? `The content credits a source ("${credit.trim()}"): draw published numbers from a \`DATA\` table, which names its source itself, or use a made-up example without a credit.`
    : null;
}
