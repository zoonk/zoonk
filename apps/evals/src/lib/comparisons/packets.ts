import { randomInt, randomUUID } from "node:crypto";
import path from "node:path";
import { sha256 } from "@zoonk/utils/sha256";
import { type RegisteredTask } from "../types";
import { containsExcerpt, matchingControls } from "./controls";
import { hashJson } from "./identity";
import {
  type Attempt,
  type Comparison,
  type FailureCode,
  type Manifest,
  type PacketOutput,
  type Reader,
  type SealedPacket,
  adjudicationSchema,
  attemptSchema,
  blindOutputs,
  identifier,
  manifestSchema,
  ownerResponseSchema,
  responseSchema,
  type runSchema,
} from "./schemas";
import { directory, readOptional, writeRecord } from "./storage";
import type z from "zod";

type PacketInput = Pick<
  Manifest,
  | "priorities"
  | "criteria"
  | "controls"
  | "cases"
  | "id"
  | "runsCompared"
  | "readers"
  | "variants"
  | "protocols"
>;

function ownerPacket({
  selection,
  run,
  testCase,
  challenger,
  incumbent,
  reader,
}: {
  selection: PacketInput;
  run: PacketInput["runsCompared"][number];
  testCase: PacketInput["cases"][number];
  challenger: PacketOutput;
  incumbent: PacketOutput | null;
  reader: Reader;
}): SealedPacket {
  const incumbentFirst = incumbent !== null && randomInt(2) === 0;
  const pairId = randomUUID();

  const packet = {
    criteria: selection.criteria,
    pairs: [
      {
        ...blindOutputs(
          incumbentFirst ? incumbent : challenger,
          incumbentFirst ? challenger : incumbent,
        ),
        expectations: testCase.expectations,
        input: testCase.input,
        pairId,
      },
    ],
    reads: selection.priorities.reads,
  };

  return {
    id: hashJson([packet, reader, selection.protocols.reader]),
    mapping: [
      {
        caseId: testCase.id,
        clean: null,
        criterion: null,
        first: incumbentFirst ? "incumbent" : "challenger",
        kind: "real",
        pairId,
        run: run.run,
      },
    ],
    packet,
    reader,
    reverse: false,
  };
}

function withoutControls(sealed: SealedPacket): SealedPacket {
  const mapping = sealed.mapping.filter((entry) => entry.kind === "real");

  const pairs = sealed.packet.pairs.filter((pair) =>
    mapping.some((entry) => entry.pairId === pair.pairId),
  );

  return { ...sealed, mapping, packet: { ...sealed.packet, pairs } };
}

export function ownerPackets(manifest: Manifest): SealedPacket[] {
  const packets = manifest.packets
    .filter((packet) => packet.reader.channel === "owner" && !packet.reverse)
    .map((packet) => withoutControls(packet));

  return manifest.cases.flatMap(({ id }) => {
    const first = packets
      .filter((packet) => packet.mapping[0]?.caseId === id)
      .toSorted((left, right) => (left.mapping[0]?.run ?? 0) - (right.mapping[0]?.run ?? 0))[0];

    return first ? [first] : [];
  });
}

function toPacketOutput(
  slot: z.infer<typeof runSchema>["challenger"],
  outputs: Comparison["outputs"],
): PacketOutput | null {
  if (!slot) {
    return null;
  }

  const output = outputs[slot.hash];
  return Buffer.isBuffer(output) ? { image: slot.hash } : (output ?? null);
}

export function buildPackets(
  selection: PacketInput,
  outputs: Comparison["outputs"],
  readerOutput?: RegisteredTask["readerOutput"],
): SealedPacket[] {
  return selection.runsCompared.flatMap((run, index) => {
    const testCase = selection.cases.find((criterion) => criterion.id === run.caseId);

    const read = (slot: typeof run.challenger) => {
      const output = toPacketOutput(slot, outputs);

      return readerOutput && testCase && typeof output === "string"
        ? readerOutput({ input: testCase.input, output })
        : output;
    };

    const challenger = read(run.challenger);
    const incumbent = read(run.incumbent);

    if (!testCase || !challenger || (selection.variants.incumbent && !incumbent)) {
      return [];
    }

    return selection.readers.flatMap((reader, readerIndex) => {
      if (reader.channel === "owner") {
        const earlier = selection.runsCompared.some(
          (entry) =>
            entry.caseId === run.caseId &&
            entry.run < run.run &&
            toPacketOutput(entry.challenger, outputs) &&
            (!selection.variants.incumbent || toPacketOutput(entry.incumbent, outputs)),
        );

        return earlier
          ? []
          : [ownerPacket({ challenger, incumbent, reader, run, selection, testCase })];
      }

      return (incumbent ? [false, true] : [false]).map((reverse) => {
        const familyIndex = ["anthropic", "openai", "google"].indexOf(reader.family);
        const flip = Boolean((run.run - 1 + familyIndex + Number(reverse)) % 2);
        const first = incumbent && !flip ? "incumbent" : "challenger";
        const controlIndex = index + readerIndex + Number(reverse);
        const seed = hashJson([selection.id, run.caseId, run.run, reader.model, "identical"]);
        const seededIncumbent = seed.slice(0, 1) < "8";
        const repeatIncumbent = incumbent !== null && seededIncumbent !== reverse;
        const repeated = repeatIncumbent ? incumbent : challenger;
        const repeatedSide = repeatIncumbent ? "incumbent" : "challenger";

        const sameLanguage = matchingControls({
          controls: selection.controls,
          language: testCase.language,
        });

        const bank = sameLanguage[controlIndex % sameLanguage.length];

        if (!bank) {
          throw new Error("Missing sealed control.");
        }

        const cleanFirst = Boolean(controlIndex % 2);

        const cleanLabel = cleanFirst ? ("A" as const) : ("B" as const);

        const entries = (
          [
            {
              ...blindOutputs(
                first === "incumbent" && incumbent ? incumbent : challenger,
                (incumbent && (flip ? incumbent : challenger)) ?? null,
              ),
              expectations: testCase.expectations,
              input: testCase.input,
              kind: "real",
            },
            {
              ...blindOutputs(repeated, repeated),
              expectations: testCase.expectations,
              input: testCase.input,
              kind: "identical",
            },
            {
              ...blindOutputs(
                cleanFirst ? bank.clean : bank.flawed,
                cleanFirst ? bank.flawed : bank.clean,
              ),
              expectations: bank.expectations,
              input: bank.input,
              kind: "defect",
            },
          ] as const
        )
          .map((entry) => ({ ...entry, pairId: randomUUID() }))
          .toSorted((left, right) => left.pairId.localeCompare(right.pairId));

        const packet = {
          criteria: selection.criteria,
          pairs: entries.map((entry) => ({
            ...blindOutputs(entry.A, entry.B),
            expectations: entry.expectations,
            input: entry.input,
            pairId: entry.pairId,
          })),
          reads: selection.priorities.reads,
        };

        return {
          id: hashJson([packet, reader, selection.protocols.reader]),
          mapping: entries.map(({ kind, pairId }) => ({
            caseId: run.caseId,
            clean: kind === "defect" ? cleanLabel : null,
            criterion: kind === "defect" ? bank.criterion : null,
            first: kind === "identical" ? repeatedSide : first,
            kind,
            pairId,
            run: run.run,
          })),
          packet,
          reader,
          reverse,
        };
      });
    });
  });
}
type PacketFailure = { code: FailureCode; reason: string };

/** A model reader votes on every criterion; the owner may vote on some, none or all. */
function coversCriteria({
  audit,
  keys,
  owner,
  voted,
}: {
  audit: boolean;
  keys: string[];
  owner: boolean;
  voted: string[];
}): boolean {
  if (owner) {
    return new Set(voted).size === voted.length && voted.every((id) => !audit && keys.includes(id));
  }

  return JSON.stringify(voted.toSorted()) === JSON.stringify(audit ? [] : keys);
}

function gradePacket(
  sealed: SealedPacket,
  response: z.infer<typeof ownerResponseSchema>,
  checkQuotes: boolean,
) {
  const failures: PacketFailure[] = [];
  const keys = sealed.packet.criteria.map((criterion) => criterion.id).toSorted();
  const owner = sealed.reader.channel === "owner";

  if (response.verdicts.length !== sealed.mapping.length) {
    failures.push({ code: "missing_verdicts", reason: "Unexpected verdict count." });
  }

  sealed.mapping.forEach((mapping) => {
    const votes = response.verdicts.filter((verdict) => verdict.pairId === mapping.pairId);
    const verdict = votes[0];

    if (votes.length !== 1 || !verdict) {
      failures.push({ code: "missing_verdicts", reason: "Missing or repeated pair." });
      return;
    }

    const pair = sealed.packet.pairs.find((item) => item.pairId === mapping.pairId);
    const audit = pair?.B === null;

    if (
      checkQuotes &&
      verdict.observations.some(({ location, output }) => {
        const source = pair?.[output];

        return (
          location.kind === "quote" &&
          typeof source === "string" &&
          !containsExcerpt(source, location.detail)
        );
      })
    ) {
      failures.push({
        code: "invalid_response",
        reason: "A quote does not appear in the named output.",
      });
    }

    if (
      audit !== (verdict.overall === null) ||
      !coversCriteria({
        audit,
        keys,
        owner,
        voted: verdict.criteria.map((entry) => entry.criterion),
      }) ||
      verdict.observations.some(
        (observation) =>
          !keys.includes(observation.criterion) || (audit && observation.output === "B"),
      )
    ) {
      failures.push({
        code: "invalid_response",
        reason: "Verdict does not cover the sealed criteria or outputs.",
      });
    }

    if (
      mapping.kind === "identical" &&
      (verdict.overall?.preference !== "tie" ||
        verdict.criteria.some((criterion) => criterion.preference !== "tie"))
    ) {
      failures.push({ code: "failed_controls", reason: "Preferred one of two identical outputs." });
    }

    if (
      mapping.kind === "defect" &&
      (verdict.overall?.preference !== mapping.clean ||
        !verdict.observations.some(
          (observation) =>
            observation.output !== mapping.clean &&
            observation.severity === "major" &&
            observation.criterion === mapping.criterion,
        ))
    ) {
      failures.push({ code: "failed_controls", reason: "Missed the control bank defect." });
    }
  });

  return failures;
}

type ImportArgs = {
  taskId: string;
  id: string;
  packetId: string;
  attempt: string;
  response: unknown;
};

function ownerTimestamp(channel: Reader["channel"]) {
  return channel === "owner" ? new Date().toISOString() : undefined;
}

async function ownerPacketToRead({
  dir,
  manifest,
  packetId,
}: {
  dir: string;
  manifest: Manifest;
  packetId: string;
}) {
  const packet = ownerPackets(manifest).find((entry) => entry.id === packetId);
  const caseId = packet?.mapping[0]?.caseId;

  if (!packet || !caseId) {
    throw new Error("Unknown owner packet.");
  }

  if (
    await readOptional(
      path.join(dir, "adjudications", `${sha256(caseId)}.json`),
      adjudicationSchema,
    )
  ) {
    throw new Error("The owner has already ruled on this case.");
  }

  return packet;
}

export async function saveResponse(
  args: ImportArgs,
  receipt: { channel: Reader["channel"] } & Pick<Attempt, "costUsd" | "seatContext">,
) {
  const { channel, costUsd, seatContext } = receipt;
  const dir = directory(args.taskId, args.id);
  const manifest = await readOptional(path.join(dir, "manifest.json"), manifestSchema);
  const sealed = manifest?.packets.find((item) => item.id === args.packetId);

  if (
    !manifest ||
    !sealed ||
    (sealed.reader.channel !== channel &&
      !(sealed.reader.channel === "seat" && channel === "gateway"))
  ) {
    throw new Error("Unknown packet or reader channel.");
  }

  const file = path.join(dir, "verdicts", `${sealed.id}-${identifier.parse(args.attempt)}.json`);
  const previous = await readOptional(file, attemptSchema);
  const owner = channel === "owner";
  const parsed = (owner ? ownerResponseSchema : responseSchema).safeParse(args.response);
  const response = parsed.success ? parsed.data : { verdicts: [] };

  if (
    parsed.success &&
    previous?.reader.channel === channel &&
    hashJson({
      costUsd: previous.costUsd,
      response: previous.response,
      seatContext: previous.seatContext,
    }) === hashJson({ costUsd, response, seatContext })
  ) {
    return previous;
  }

  const packet = owner ? await ownerPacketToRead({ dir, manifest, packetId: sealed.id }) : sealed;

  const failures = parsed.success
    ? gradePacket(packet, response, !owner && Boolean(manifest.protocols.checkQuotes))
    : [{ code: "invalid_response", reason: "Response does not match the verdict schema." }];

  if (owner && failures.length > 0) {
    throw new Error(failures.map(({ reason }) => reason).join(" "));
  }

  return writeRecord(file, attemptSchema, {
    attempt: args.attempt,
    costUsd,
    ...(failures.length > 0 && { failureCodes: failures.map(({ code }) => code) }),
    failures: failures.map(({ reason }) => reason),
    packetId: sealed.id,
    passed: failures.length === 0,
    protocolHash: sha256(manifest.protocols.reader),
    reader: { ...sealed.reader, channel },
    recordedAt: ownerTimestamp(channel),
    response,
    seatContext,
  });
}
export function importVerdicts(args: ImportArgs) {
  return saveResponse(args, { channel: "owner", costUsd: 0 });
}
