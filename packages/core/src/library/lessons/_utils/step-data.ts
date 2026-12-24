import { type StepKind, toJson } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { owedClipsData } from "../screen-clips";

type LibraryStepInput = {
  position: number;
  kind: StepKind;
  content: object;
  contractVersion?: number;
  skillId?: string | null;
  itemId?: string | null;
  wordId?: string | null;
  sentenceId?: string | null;
  mediaAssetId?: string | null;
  provenance: LibraryProvenance;
};

export function toStepData(step: LibraryStepInput) {
  return {
    content: toJson(step.content),
    contractVersion: step.contractVersion,
    itemId: step.itemId ?? null,
    kind: step.kind,
    mediaAssetId: step.mediaAssetId ?? null,
    pictureAvailableAt: step.mediaAssetId ? new Date() : null,
    sentenceId: step.sentenceId ?? null,
    skillId: step.skillId ?? null,
    wordId: step.wordId ?? null,
    ...owedClipsData(step.content),
    ...toProvenanceData(step.provenance),
  };
}
