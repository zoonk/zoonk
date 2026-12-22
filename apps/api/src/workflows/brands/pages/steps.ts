import { runUnderHold } from "@zoonk/ai/provenance/hold";
import {
  assessPage,
  beginPage,
  checkPiece,
  closePage,
  publishWords,
  saveIdentity,
  searchPage,
  writePage,
  writePiece,
} from "@zoonk/core/brands/pages/generation";

/** Null while nobody pays for the page, so it's Zoonk's. */
type Held<Input> = Input & { holdId: string | null };

export async function assessPageStep({ holdId, ...input }: Held<Parameters<typeof assessPage>[0]>) {
  "use step";
  return runUnderHold(holdId, () => assessPage(input));
}
export async function beginPageStep(input: Parameters<typeof beginPage>[0]) {
  "use step";
  return beginPage(input);
}
export async function checkPieceStep({ holdId, ...input }: Held<Parameters<typeof checkPiece>[0]>) {
  "use step";
  return runUnderHold(holdId, () => checkPiece(input));
}
export async function closePageStep(input: Parameters<typeof closePage>[0]) {
  "use step";
  return closePage(input);
}
export async function publishWordsStep(input: Parameters<typeof publishWords>[0]) {
  "use step";
  return publishWords(input);
}
export async function saveIdentityStep(input: Parameters<typeof saveIdentity>[0]) {
  "use step";
  return saveIdentity(input);
}
export async function searchPageStep({ holdId, ...input }: Held<Parameters<typeof searchPage>[0]>) {
  "use step";
  return runUnderHold(holdId, () => searchPage(input));
}
export async function writePageStep({ holdId, ...input }: Held<Parameters<typeof writePage>[0]>) {
  "use step";
  return runUnderHold(holdId, () => writePage(input));
}
export async function writePieceStep({ holdId, ...input }: Held<Parameters<typeof writePiece>[0]>) {
  "use step";
  return runUnderHold(holdId, () => writePiece(input));
}
