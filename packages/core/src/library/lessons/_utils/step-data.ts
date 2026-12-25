import { type StepKind } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { STEP_CONTRACT_VERSION } from "../../steps/contract/step-contract";
import { owedClipsData } from "../screen-clips";

type LibraryStepInput = {
  kind: StepKind;
  content: object;
  skillId?: string | null;
  itemId?: string | null;
  wordId?: string | null;
  sentenceId?: string | null;
  mediaAssetId?: string | null;
  provenance: LibraryProvenance;
};

export function toStepData(step: LibraryStepInput) {
  return {
    content: step.content,
    contractVersion: STEP_CONTRACT_VERSION,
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
