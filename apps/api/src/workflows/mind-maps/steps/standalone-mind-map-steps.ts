import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import {
  type MindMapAdmission,
  type MindMapTarget,
  admitMindMapRequest,
  adoptChapterMindMap,
} from "@zoonk/core/mind-maps/standalone-map-admission";
import {
  type MindMapAnalytics,
  checkStandaloneMindMapImage,
  claimStandaloneMindMapRedraw,
  drawStandaloneMindMap,
  failStandaloneMindMap,
  finishStandaloneMindMap,
  listOwedStandaloneMindMapRedraws,
  removeStandaloneMindMapImage,
  showStandaloneMindMap,
  writeStandaloneMindMapStructure,
} from "@zoonk/core/mind-maps/standalone-map-generation";
import {
  type MindMapMatch,
  type MindMapRequestFacts,
  failMindMapRequest,
  loadMindMapRequest,
  matchMindMapRequest,
  readMindMapRequestFor,
  recordMindMapRequestRun,
} from "@zoonk/core/mind-maps/standalone-map-requests";
import { safeAsync } from "@zoonk/utils/error";
import { FatalError } from "workflow";
import { isRunActive } from "../../_shared/run-activity";

export async function loadMindMapRequestStep(input: {
  learnerMapId: string;
  runId: string;
}): Promise<MindMapRequestFacts | null> {
  "use step";

  await recordMindMapRequestRun(input);
  return loadMindMapRequest(input.learnerMapId);
}

export async function readMindMapRequestStep(input: {
  analytics: MindMapAnalytics;
  request: MindMapRequestFacts;
}): Promise<MindMapRequestReading> {
  "use step";

  return readMindMapRequestFor(input);
}

export async function matchMindMapRequestStep(input: {
  analytics: MindMapAnalytics;
  language: string;
  reading: MindMapRequestReading;
}): Promise<MindMapMatch> {
  "use step";

  return matchMindMapRequest(input);
}

export async function adoptChapterMindMapStep(input: {
  chapterId: string;
  language: string;
  reading: MindMapRequestReading;
}): Promise<string | null> {
  "use step";

  return adoptChapterMindMap(input);
}

export async function admitMindMapRequestStep(input: {
  request: MindMapRequestFacts;
  target: MindMapTarget;
}): Promise<MindMapAdmission> {
  "use step";

  return admitMindMapRequest(input);
}

export async function failMindMapRequestStep(learnerMapId: string): Promise<void> {
  "use step";

  await failMindMapRequest(learnerMapId);
}

export async function writeStandaloneMindMapStructureStep(input: {
  analytics: MindMapAnalytics;
  mindMapId: string;
}): Promise<boolean> {
  "use step";

  return writeStandaloneMindMapStructure(input);
}

export async function claimStandaloneMindMapRedrawStep(input: {
  mindMapId: string;
  runId: string;
}): Promise<boolean> {
  "use step";

  return claimStandaloneMindMapRedraw({ ...input, isRunActive });
}

export async function listOwedStandaloneMindMapRedrawsStep(): Promise<string[]> {
  "use step";

  return listOwedStandaloneMindMapRedraws();
}

/** A drawn picture is paid for, so a failed store fails the run instead of retrying to draw another. */
export async function drawStandaloneMindMapStep(input: {
  analytics: MindMapAnalytics;
  corrections?: string[];
  mindMapId: string;
}): Promise<void> {
  "use step";

  const drawn = await drawStandaloneMindMap(input);

  const { error } = await safeAsync(() =>
    showStandaloneMindMap({ drawn, mindMapId: input.mindMapId, runId: input.analytics.runId }),
  );

  if (error) {
    throw new FatalError(`Mind map ${input.mindMapId} couldn't be stored: ${error.message}`);
  }
}

export async function checkStandaloneMindMapStep(input: {
  analytics: MindMapAnalytics;
  mindMapId: string;
}) {
  "use step";

  return checkStandaloneMindMapImage(input);
}

export async function removeStandaloneMindMapImageStep(input: {
  imageUrl: string;
  mindMapId: string;
  runId: string;
}): Promise<void> {
  "use step";

  await removeStandaloneMindMapImage(input);
}

export async function finishStandaloneMindMapStep(input: {
  mindMapId: string;
  runId: string;
}): Promise<void> {
  "use step";

  await finishStandaloneMindMap(input);
}

export async function failStandaloneMindMapStep(input: {
  mindMapId: string;
  runId: string;
}): Promise<void> {
  "use step";

  await failStandaloneMindMap(input);
}
