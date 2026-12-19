import {
  addNoticeSectionsStep,
  coverNoticeRemainderStep,
  extendNoticeFrameStep,
  placeNoticeSkillsStep,
  writeNoticeSectionsStep,
} from "./steps/notice-graph-steps";
import { nameTopicSkills } from "./topic-skill-names";

export async function reconcileNoticeGraph(input: Parameters<typeof placeNoticeSkillsStep>[0]) {
  const placed = await placeNoticeSkillsStep(input);
  const { analytics, language } = input.params;

  if (placed.missingSubjects.length === 0) {
    const graph = await nameTopicSkills({ analytics, graph: placed.graph, language });
    return { ...placed, graph, provenanceByKey: {} };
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
    written,
  });

  const checked = added.needsCoverage
    ? await coverNoticeRemainderStep({ ...input, graph: added.graph })
    : { graph: added.graph, provenance: placed.provenance };

  const graph = await nameTopicSkills({ analytics, graph: checked.graph, language });
  return { ...checked, changed: true, graph, provenanceByKey: added.provenanceByKey };
}
