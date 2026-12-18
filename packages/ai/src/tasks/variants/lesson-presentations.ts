import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions, taskServiceTier } from "../../provider-options";
import { type LensForm } from "../profile/lens-catalog";
import formPrompt from "./lesson-form.prompt.md";
import worldPrompt from "./world-take.prompt.md";

const shapes =
  "Draw exactly to scale on 320 × 200. {alt,items:[{kind,x,y,...}]}. Coordinates, sizes and radii are strings. line adds x2,y2; ellipse adds rx,ry; rectangle adds width,height; text adds text,size (14 minimum, y is baseline). Optional tone: accent, ink or secondary. Leave room for labels. No other fields.";

const instructions = {
  chart:
    'Return {kind:"chart",chart:"bar" or "line",title,categoryLabel,valueLabel,unit:string or null,axisStart:null,categories:string[],series:[{name,values:number[]}]}.',
  code: "Return {code:string}. Copy an existing code snippet verbatim from the screen.",
  diagram: `For a displacement with two perpendicular components, return only {alt:string,horizontal:{quote:string,direction:"left" or "right"},vertical:{quote:string,direction:"up" or "down"}}. Copy the short exact phrase with each number, unit and direction into quote (up to 16 characters). East is right and north is up. Code draws this to scale. For other diagrams: ${shapes}`,
  explorable: `Return {variables:[{name,label,min,max,initial,step}],outputs:[{id,label,formula}],shapes}. Use one slider with a positive step and at most 40 reachable positions. Use a simple arithmetic expression over its name. Give each moving mark a description. For shapes use expressions over the slider name. ${
    shapes
  }`,
  scene: "Return {scene:string} with a literal example from this screen.",
  table: "Return {headings:string[],rows:string[][]} with matching columns. Keep cells short.",
  timeline: 'Return {kind:"timeline",title,events:[{date:string,label,detail:string or null}]}.',
  workedSteps:
    "Return {steps:string[]} with at least two short worked steps, one operation per line.",
} satisfies Record<LensForm, string>;

type Options = { analytics?: AiGenerationContext; model?: string; useFallback?: boolean };

async function write<T>({
  analytics,
  // Vectors comparison (2026-12-18): Luna and Haiku passed all three proofs. Luna cost less
  // across the diagram, table and football take. Flash Lite lost the number slots.
  model = "openai/gpt-6-luna",
  useFallback = true,
  schema,
  systemPrompt,
  userPrompt,
  task,
}: Options & {
  schema: z.ZodType<T>;
  systemPrompt: string;
  userPrompt: string;
  task: "lesson-form" | "world-take";
}) {
  const providerOptions = buildProviderOptions({
    fallbackModels: ["anthropic/claude-haiku-5.5"],
    model,
    serviceTier: taskServiceTier(task),
    useFallback,
  });

  const { result, provenance } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
      }),
    systemPrompt,
    task,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}

export function generateLessonForm({
  form,
  brief,
  text,
  ...options
}: Options & { form: LensForm; brief: string; text: string }) {
  return write({
    ...options,
    schema: z.object({ basis: z.string(), content: z.string().nullable() }),
    systemPrompt: `${formPrompt}\n${instructions[form]}`,
    task: "lesson-form",
    userPrompt: JSON.stringify({ brief, form, text }),
  });
}

export function generateWorldTake({
  world,
  text,
  scales,
  ...options
}: Options & { world: string; text: string; scales: number[] }) {
  return write({
    ...options,
    schema: z.object({ line: z.string().nullable(), scale: z.number() }),
    systemPrompt: worldPrompt,
    task: "world-take",
    userPrompt: JSON.stringify({ scales, text, world }),
  });
}
