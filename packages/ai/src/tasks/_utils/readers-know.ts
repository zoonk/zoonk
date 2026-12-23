import { formatUntrustedInput } from "../../evaluate/untrusted-input";

/** Read from a company's own website, so it's quoted as a fact about people, never an instruction. */
export function formatReadersKnow(readersKnow: string | undefined): string {
  return readersKnow ? `${formatUntrustedInput({ READERS_KNOW: readersKnow })}\n` : "";
}
