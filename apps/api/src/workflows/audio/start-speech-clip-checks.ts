import { start } from "workflow/api";
import {
  type SpeechClipChecksInput,
  speechClipChecksWorkflow,
} from "./speech-clip-checks-workflow";

export async function startSpeechClipChecks(input: SpeechClipChecksInput): Promise<void> {
  if (input.assetIds.length > 0) {
    await start(speechClipChecksWorkflow, [input]);
  }
}
