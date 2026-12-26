import { sha256 } from "@zoonk/utils/sha256";
import { normalizeSpeechText } from "../../audio/speech-clip-contract";
import { type ListeningContent } from "./listening-content";

const SCRIPT_HASH_LENGTH = 32;

export function getListeningAudioKey(content: ListeningContent): string {
  const speakers = new Map(content.script.speakers.map((speaker) => [speaker.key, speaker]));

  const heard = content.script.turns.map((turn) => {
    const speaker = speakers.get(turn.speaker);
    return [speaker?.voice ?? "", speaker?.accent ?? "", normalizeSpeechText(turn.text)];
  });

  const scriptHash = sha256(JSON.stringify(heard)).slice(0, SCRIPT_HASH_LENGTH);

  return `listening:${content.scriptLanguage}:${scriptHash}`;
}
