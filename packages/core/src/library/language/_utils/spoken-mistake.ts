import { type MistakeReplay } from "../../../mistakes/mistake-replay";
import { type RecordedMistakeSnapshot } from "../../../mistakes/mistake-snapshot";

/** A line said wrong, as the notebook keeps it. */
export function toSpokenMistake({
  explanation,
  prompt,
  replay,
  targetText,
  transcript,
}: {
  explanation: string | null;
  prompt: string;
  replay: MistakeReplay;
  targetText: string;
  transcript: string;
}): { questionText: string; snapshot: RecordedMistakeSnapshot } {
  const question = `${prompt}\n${targetText}`;

  return {
    questionText: question,
    snapshot: {
      answer: transcript,
      correctAnswer: targetText,
      explanation,
      format: "spoken",
      question,
      replay,
    },
  };
}
