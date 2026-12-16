import "server-only";
import { buildMockView, getMock } from "../get-mock";
import { type MockView } from "../mock-contract";
import { type KnownMockReads } from "./mock-view-parts";
import { type MockSitting, type OwnedMock } from "./owned-mock";

/**
 * The mock a hand-in answers with: the sitting it just closed, built from what it already read, or
 * the mock as it stands after a write or a refusal.
 */
export async function readHandInView({
  blockId,
  closed,
  known,
  owned,
}: {
  blockId: string;
  closed?: MockSitting | null;
  known?: KnownMockReads;
  owned?: OwnedMock;
}): Promise<MockView | null> {
  if (closed && owned) {
    return buildMockView({ blockId, known, mock: closed, owned });
  }

  const read = await getMock(blockId);
  return read.status === "ready" ? read.mock : null;
}
