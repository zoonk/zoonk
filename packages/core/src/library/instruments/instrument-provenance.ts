import { type InstrumentId } from "./play-contract";

export function instrumentProvenance({
  instrument,
  version,
}: {
  instrument: InstrumentId;
  version: string;
}) {
  return {
    generatedAt: new Date(),
    model: "code",
    promptVersion: version,
    runId: `instrument:${instrument}`,
  };
}
