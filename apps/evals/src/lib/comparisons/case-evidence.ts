import { hasCheckFailure } from "./check-policy";
import { acceptedReads, opposite, verifiedClaims } from "./evidence";
import { type Side } from "./labels";
import { ownerPackets } from "./packets";
import { type Comparison, type PacketOutput, type Reader, type SealedPacket } from "./schemas";

type Read = ReturnType<typeof acceptedReads>[number];
type Claim = ReturnType<typeof verifiedClaims>[number];
type Verdict = Read["verdict"];
type Observation = Verdict["observations"][number];
type Choice = Side | "tie";

type CheckResult = Claim["results"][number];

type ObservationView = {
  check: (Pick<Claim, "checked" | "finding" | "source"> & { results: CheckResult[] }) | null;
  observation: Observation;
  side: Side;
};

/** Which side the reader saw as A; its reasons name the outputs by these letters. */
type ReadOrder = { first: Side; paired: boolean };

type ReadView = {
  criteria: { choice: Choice; criterion: string; reason?: string }[];
  key: string;
  observations: ObservationView[];
  order: ReadOrder;
  overall: { choice: Choice; reason?: string } | null;
  reader: Reader;
  reverse: boolean;
};

type FailedCheck = Comparison["checks"][number];

export type RunView = {
  failedChecks: Record<Side, FailedCheck[]>;
  outputs: Record<Side, PacketOutput | null>;
  reads: ReadView[];
  run: number;
};

function sideOf(label: "A" | "B", first: Side): Side {
  return label === "A" ? first : opposite(first);
}

function choiceOf(preference: "A" | "B" | "tie", first: Side): Choice {
  return preference === "tie" ? "tie" : sideOf(preference, first);
}

function observationView({
  claims,
  first,
  observation,
}: {
  claims: Claim[];
  first: Side;
  observation: Observation;
}): ObservationView {
  const claim = claims.find((entry) => entry.observation === observation);

  return {
    check: claim
      ? {
          checked: claim.checked,
          finding: claim.finding,
          results: claim.results,
          source: claim.source,
        }
      : null,
    observation,
    side: sideOf(observation.output, first),
  };
}

function readView(claims: Claim[], read: Read): ReadView {
  const { first } = read.mapping;
  const { verdict } = read;

  return {
    criteria: verdict.criteria.map((entry) => ({
      choice: choiceOf(entry.preference, first),
      criterion: entry.criterion,
      reason: entry.reason,
    })),
    key: `${read.packet.id}-${read.attempt.attempt}`,
    observations: verdict.observations.map((observation) =>
      observationView({ claims, first, observation }),
    ),
    order: { first, paired: read.verdict.overall !== null },
    overall: verdict.overall && {
      choice: choiceOf(verdict.overall.preference, first),
      reason: verdict.overall.reason,
    },
    reader: read.packet.reader,
    reverse: read.packet.reverse,
  };
}

function failedChecks(
  comparison: Comparison,
  { caseId, run }: { caseId: string; run: number },
  side: Side,
): FailedCheck[] {
  return comparison.checks.filter(
    (check) =>
      check.caseId === caseId && check.run === run && check.side === side && hasCheckFailure(check),
  );
}

function sealedOutputs({
  manifest,
  caseId,
  run,
}: {
  manifest: Comparison["manifest"];
  caseId: string;
  run: number;
}) {
  for (const { mapping, packet } of manifest.packets) {
    const real = mapping.find(
      (item) => item.kind === "real" && item.caseId === caseId && item.run === run,
    );

    const pair = real && packet.pairs.find((item) => item.pairId === real.pairId);

    if (real && pair) {
      return real.first === "challenger"
        ? { challenger: pair.A, incumbent: pair.B }
        : { challenger: pair.B, incumbent: pair.A };
    }
  }

  return null;
}

/** Each run of a case: both outputs, and every accepted read of them translated from A and B to sides. */
export function caseRuns(comparison: Comparison, caseId: string): RunView[] {
  const reads = acceptedReads(comparison);
  const claims = verifiedClaims(comparison);

  const output = (slot: { hash: string } | null): PacketOutput | null => {
    const stored = slot ? comparison.outputs[slot.hash] : undefined;

    if (!slot || stored === undefined) {
      return null;
    }

    return typeof stored === "string" ? stored : { image: slot.hash };
  };

  return comparison.manifest.runsCompared
    .filter((run) => run.caseId === caseId)
    .toSorted((left, right) => left.run - right.run)
    .map((run) => ({
      failedChecks: {
        challenger: failedChecks(comparison, run, "challenger"),
        incumbent: failedChecks(comparison, run, "incumbent"),
      },
      outputs: sealedOutputs({ caseId, manifest: comparison.manifest, run: run.run }) ?? {
        challenger: output(run.challenger),
        incumbent: output(run.incumbent),
      },
      reads: reads
        .filter((read) => read.mapping.caseId === caseId && read.mapping.run === run.run)
        .map((read) => readView(claims, read)),
      run: run.run,
    }));
}

function packetCase(packet: SealedPacket): string {
  return packet.mapping[0]?.caseId ?? "";
}

/** The owner reads each case once, blind, in the order the comparison sealed. */
export function ownerReads(comparison: Comparison) {
  const reads = acceptedReads(comparison);

  return ownerPackets(comparison.manifest).flatMap((packet) => {
    const caseId = packetCase(packet);
    const attempt = reads.find((read) => read.packet.id === packet.id)?.attempt ?? null;
    const ruled = comparison.adjudications.some((entry) => entry.caseId === caseId);

    return ruled && !attempt ? [] : [{ attempt, caseId, packet, read: attempt !== null }];
  });
}
