import { type GenerationKind, type GenerationPhase } from "./generation-kinds";

export type PhaseCopy = { label: string };

export type KindCopy<TKind extends GenerationKind> = {
  name: string;
  phases: Record<GenerationPhase<TKind>, PhaseCopy>;
};
