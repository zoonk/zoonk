import { type PacketOutput, type SealedPacket } from "@/lib/comparisons/schemas";
import z from "zod";

const problemSchema = z.object({
  claim: z.string().trim().min(1),
  criterion: z.string().min(1),
  serious: z.boolean(),
  side: z.enum(["A", "B"]),
  where: z.string().trim(),
});

const pastedVerdictSchema = z.object({
  choice: z.enum(["A", "B", "tie"]).nullable(),
  packet: z.string(),
  pair: z.string(),
  problems: z.array(problemSchema),
  reason: z.string().trim(),
});

const pastedResultSchema = z.object({ read: z.literal(1), verdicts: z.array(pastedVerdictSchema) });

type PastedVerdict = z.infer<typeof pastedVerdictSchema>;

/** The result box's JSON, found inside whatever the owner pasted around it. */
export function parsePastedResult(text: string) {
  const start = text.indexOf('{"read"');
  const end = text.lastIndexOf("}");

  if (start === -1 || end < start) {
    throw new Error('No blind-read result found: it starts with {"read":1.');
  }

  return pastedResultSchema.parse(JSON.parse(text.slice(start, end + 1)));
}

/** Quoted words count as a quote; any other place, such as "Screen 3", is a range. */
function location(where: string, output: PacketOutput | null) {
  if (!where) {
    return { detail: "The whole answer.", kind: "whole" as const };
  }

  const quoted = typeof output === "string" && output.includes(where);
  return { detail: where, kind: quoted ? ("quote" as const) : ("range" as const) };
}

/** The owner's choice and flags in the verdict shape every reader's read is saved in. */
export function toOwnerResponse({
  packet,
  verdict,
}: {
  packet: SealedPacket;
  verdict: PastedVerdict;
}) {
  const pair = packet.packet.pairs.find((entry) => entry.pairId === verdict.pair);

  if (!pair) {
    throw new Error("A pasted case doesn't belong to its page.");
  }

  const audit = pair.B === null;

  if (!audit && verdict.choice === null) {
    throw new Error("A pasted case has no choice.");
  }

  return {
    verdicts: [
      {
        criteria: [],
        observations: verdict.problems.map((problem) => ({
          claim: problem.claim,
          criterion: problem.criterion,
          location: location(problem.where, problem.side === "B" ? pair.B : pair.A),
          output: problem.side,
          severity: problem.serious ? ("major" as const) : ("minor" as const),
        })),
        overall:
          audit || verdict.choice === null
            ? null
            : { preference: verdict.choice, ...(verdict.reason && { reason: verdict.reason }) },
        pairId: pair.pairId,
      },
    ],
  };
}
