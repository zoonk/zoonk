import childrenRules from "./stages/children.prompt.md";
import firstReadersRules from "./stages/first-readers.prompt.md";
import youngTeensRules from "./stages/young-teens.prompt.md";

/**
 * The age a text is written for. Without one it's for teens and adults, as every prompt says by
 * default. It says who reads, never how hard the idea is: that's the level.
 */
export type ContentStage = "children" | "firstReaders" | "youngTeens";

const STAGE_RULES: Readonly<Record<ContentStage, string>> = {
  children: childrenRules,
  firstReaders: firstReadersRules,
  youngTeens: youngTeensRules,
};

/** Somebody who learns with their hands, a pencil and a crayon, whatever they can read. */
export function isChild(stage: ContentStage | null | undefined): boolean {
  return stage === "children" || stage === "firstReaders";
}

/** A child reads a screen to the end only when it's shorter. */
const READING_SHARE: Readonly<Record<ContentStage, number>> = {
  children: 0.65,
  firstReaders: 0.5,
  youngTeens: 0.85,
};

/** How much of the text an adult gets on a screen fits a reader of this age. */
export function getReadingShare(stage: ContentStage | null | undefined): number {
  return stage ? READING_SHARE[stage] : 1;
}

const SECTIONS = ["READER", "PLAN", "PEOPLE"] as const;

type StageSection = (typeof SECTIONS)[number];

/** Each stage has one file, in sections, so a prompt reads only the part its job needs. */
function readSection({ section, stage }: { section: StageSection; stage: ContentStage }): string {
  const parts = STAGE_RULES[stage].split(/^# (?<name>[A-Z]+)\n/mu);
  const text = parts[parts.indexOf(section) + 1]?.trim();

  if (!text) {
    throw new Error(`The ${stage} rules have no ${section} section`);
  }

  return text;
}

/** Fills the `{{STAGE_…}}` placeholders, which prompts keep inside `{{#stage}}` blocks. */
export function fillStageRules({
  stage,
  template,
}: {
  stage: ContentStage | null | undefined;
  template: string;
}): string {
  if (!stage) {
    return template;
  }

  return SECTIONS.reduce(
    (text, section) =>
      text.replaceAll(`{{STAGE_${section}}}`, () => readSection({ section, stage })),
    template,
  );
}
