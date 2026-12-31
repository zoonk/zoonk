import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { type CallWait } from "@zoonk/ai/provider-options";
import { type IconNeed } from "@zoonk/ai/tasks/icons/icon-need";
import { type IconClaim } from "@zoonk/core/library/icons/lesson-icon-library";
import { type LessonIconRequest } from "@zoonk/core/library/marks/tag-lesson-marks";
import { type PrivateTo } from "@zoonk/core/library/private-to";
import { uniqueBy } from "@zoonk/utils/unique-by";
import { reportFromWorkflow } from "../_shared/workflow-report";
import {
  claimLessonIconsStep,
  drawLessonIconStep,
  failLessonIconStep,
  pickLessonIconsStep,
} from "./steps/lesson-marks-steps";

async function drawIcon({
  analytics,
  claim: { iconId, need },
}: {
  analytics?: AiGenerationContext;
  claim: IconClaim;
}): Promise<{ iconId: string | null; name: string }> {
  try {
    const isDrawn = await drawLessonIconStep({ analytics, iconId, need });
    return { iconId: isDrawn ? iconId : null, name: need.name };
  } catch (error) {
    // A failed name is never drawn again, so what asked for it goes without an icon.
    await Promise.all([
      failLessonIconStep(iconId),
      reportFromWorkflow("Drawing a lesson icon failed", { error }),
    ]);

    return { iconId: null, name: need.name };
  }
}

/** Draws the names the library lacks, for a lesson that names its icons itself. */
export async function drawMissingIcons({
  analytics,
  needs,
  readers,
  runId,
}: {
  analytics?: AiGenerationContext;
  needs: IconNeed[];
  readers: PrivateTo;
  runId: string;
}): Promise<void> {
  const claims = await claimLessonIconsStep({ needs, readers, runId });

  await Promise.all(
    claims.filter((claim) => claim.claimed).map((claim) => drawIcon({ analytics, claim })),
  );
}

/**
 * An icon for each name asked for: one the library has, one another run is drawing, or one drawn
 * now. Null for a drawing that failed; a name that gets none at all is left out.
 */
export async function findOrDrawIcons({
  analytics,
  readers,
  requests,
  runId,
  wait,
}: {
  analytics?: AiGenerationContext;
  readers: PrivateTo;
  requests: LessonIconRequest[];
  runId: string;
  wait?: CallWait;
}) {
  const picked = await pickLessonIconsStep({ analytics, requests, wait });

  const needs = uniqueBy(
    picked.flatMap(({ iconId, need }) => (iconId ? [] : [need])),
    ({ name }) => name,
  );

  const claims = needs.length > 0 ? await claimLessonIconsStep({ needs, readers, runId }) : [];

  const drawn = await Promise.all(
    claims.filter((claim) => claim.claimed).map((claim) => drawIcon({ analytics, claim })),
  );

  const drawnElsewhere = claims
    .filter((claim) => !claim.claimed)
    .map(({ iconId, need }) => ({ iconId, name: need.name }));

  const idsByName = new Map([...drawn, ...drawnElsewhere].map((icon) => [icon.name, icon.iconId]));

  return {
    drawn: drawn.filter((icon) => icon.iconId).length,
    failed: drawn.filter((icon) => !icon.iconId).length,
    icons: picked.map(({ iconId, name, need }) => ({
      iconId: iconId ?? idsByName.get(need.name) ?? null,
      name,
    })),
  };
}
