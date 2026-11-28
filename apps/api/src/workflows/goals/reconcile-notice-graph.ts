import {
  addNoticeSectionsStep,
  coverNoticeRemainderStep,
  extendNoticeFrameStep,
  placeNoticeSkillsStep,
  writeNoticeSectionsStep,
} from "./steps/notice-graph-steps";

export async function reconcileNoticeGraph(input: Parameters<typeof placeNoticeSkillsStep>[0]) {
  const placed = await placeNoticeSkillsStep(input);

  if (placed.missingSubjects.length === 0) {
    return { ...placed, provenanceByKey: {} };
  }

  const { batches, frame } = await extendNoticeFrameStep({
    ...input,
    graph: placed.graph,
    subjects: placed.missingSubjects,
  });

  const written = await Promise.all(
    batches.map((sections) => writeNoticeSectionsStep({ frame, params: input.params, sections })),
  );

  const added = await addNoticeSectionsStep({
    frame,
    graph: placed.graph,
    needsCoverage: placed.needsCoverage,
    outline: input.params.examBlueprint,
    subjects: placed.missingSubjects,
    written,
  });

  const checked = added.needsCoverage
    ? await coverNoticeRemainderStep({ ...input, graph: added.graph })
    : { graph: added.graph, provenance: placed.provenance };

  return { ...checked, changed: true, provenanceByKey: added.provenanceByKey };
}
