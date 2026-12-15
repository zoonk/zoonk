import { saveEvalAudio } from "@/lib/audio-files";
import { type Task } from "@/lib/types";
import { generateLanguageAudio } from "@zoonk/ai/tasks/audio/generate-language-audio";
import { type SpeechModelName, isSpeechModelName } from "@zoonk/ai/tasks/audio/speech-models";
import { voiceClipWithModel } from "@zoonk/ai/tasks/audio/voice-clip-with-model";
import { type LanguageAudioOutput, scoreLanguageAudio } from "./scorer";
import { type LanguageAudioInput, TEST_CASES } from "./test-cases";

const TASK_ID = "language-audio";

async function candidate({
  language,
  model,
  reading,
  text,
}: Pick<LanguageAudioInput, "language" | "reading" | "text"> & { model: SpeechModelName }) {
  if (reading) {
    const result = await voiceClipWithModel({
      language,
      lookAlike: null,
      model,
      reading,
      requestedModel: model,
      text,
    });

    if (result.status !== "voiced") {
      throw new Error(result.reason);
    }

    return result.clip;
  }

  const { data, error } = await generateLanguageAudio({ language, model, text });

  if (error) {
    throw error;
  }

  return data;
}

/** Named by run, so a case's second run doesn't overwrite the first run's clip before scoring. */
async function voiceText({
  language,
  model,
  reading,
  runId,
  text,
}: LanguageAudioInput & { model: string; runId: string }) {
  if (!isSpeechModelName(model)) {
    throw new Error(`${model} is not a speech model.`);
  }

  const data = await candidate({ language, model, reading, text });

  const audioPath = await saveEvalAudio({
    audio: data.audio,
    modelId: model,
    name: runId,
    taskId: TASK_ID,
  });

  const output: LanguageAudioOutput = {
    audioPath,
    costUsd: data.provenance.costUsd ?? null,
    durationMs: data.durationMs,
  };

  return {
    data: output,
    systemPrompt: "",
    usage: { inputTokens: 0, outputTokens: 0 },
    userPrompt: text,
  };
}

export const languageAudioTask: Task<LanguageAudioInput, LanguageAudioOutput> = {
  description:
    "Read a word, sentence or short passage aloud in its language so that two listeners from different providers hear every word as written (the clips lessons play)",
  generate: voiceText,
  id: TASK_ID,
  name: "Language audio",
  output: "speech",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "A learner hears word and sentence clips",
    reason: "Clips are stored on shared words; a wrong reading teaches the wrong sound",
    waits: "Prepared ahead in a workflow, before a learner needs it",
  },
  score: scoreLanguageAudio,
  testCases: TEST_CASES,
};
