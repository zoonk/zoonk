import { describeStep } from "@zoonk/ai/provenance/task-provenance";
import { Output, type UserContent, generateText } from "ai";
import z from "zod";
import { askClaudeSeat } from "../claude-seat";
import { getCallCost } from "../cost";
import { assertTakesNewRuns, getModelById } from "../models";
import { toModelCall } from "../types";
import { pricesFor } from "./reader-prices";
import { type Comparison, type PacketOutput, type Reader, blindOutputs } from "./schemas";

async function readSeat<T>({
  model,
  packet,
  protocol,
  schema,
}: {
  model: string;
  packet: string;
  protocol: string;
  schema: z.ZodType<T>;
}) {
  const { seatContext, structured } = await askClaudeSeat({
    // The client's validator rejects the draft 2020-12 meta-schema URL that Zod adds.
    jsonSchema: { ...z.toJSONSchema(schema), $schema: undefined },
    model,
    prompt: packet,
    systemPrompt: protocol,
  });

  const response = schema.safeParse(structured);

  if (!response.success) {
    throw new Error("Claude returned JSON outside the response schema.");
  }

  return { channel: "seat" as const, costUsd: 0, response: response.data, seatContext };
}

function attached(item: PacketOutput) {
  return typeof item === "string" ? item : "See attached image.";
}

export function imageContent<T extends ReturnType<typeof blindOutputs>>({
  entries,
  header,
  identify,
  outputs,
}: {
  entries: T[];
  header?: object;
  identify: (entry: T) => string;
  outputs: Comparison["outputs"];
}): UserContent | undefined {
  const images = entries.flatMap((entry) =>
    (["A", "B"] as const).flatMap((label) => {
      const item = entry[label];

      if (!item || typeof item === "string") {
        return [];
      }

      const bytes = outputs[item.image];

      if (!Buffer.isBuffer(bytes)) {
        throw new TypeError("Missing archived packet image.");
      }

      return [
        { text: `Image ${label} for ${identify(entry)}:`, type: "text" as const },
        { data: bytes, mediaType: "image/webp", type: "file" as const },
      ];
    }),
  );

  if (images.length === 0) {
    return undefined;
  }

  const brief = entries.map((entry) => ({
    ...entry,
    ...blindOutputs(attached(entry.A), entry.B === null ? null : attached(entry.B)),
  }));

  return [
    { text: JSON.stringify(header ? { ...header, pairs: brief } : brief), type: "text" },
    ...images,
  ];
}

export async function readPacket<T>({
  reader,
  protocol,
  packet,
  content,
  schema,
}: {
  reader: Reader;
  protocol: string;
  packet: string;
  content?: UserContent;
  schema: z.ZodType<T>;
}) {
  if (reader.channel === "owner") {
    throw new Error("Import the owner’s blind read.");
  }

  const model = getModelById(reader.model);

  if (model) {
    assertTakesNewRuns(model);
  }

  // A seat read is free, and a failed one isn't paid for again on the gateway: the run stops. Only an
  // image packet, which the subscription client can't read, goes through the gateway as forecast.
  if (reader.channel === "seat" && !content) {
    return readSeat({ model: reader.model, packet, protocol, schema }).catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : "Unknown seat failure.";

      throw new Error(
        `Seat read for ${reader.model} failed: ${reason} Run the comparison again later to resume; it doesn't pay the gateway for a seat's read.`,
        { cause: error },
      );
    });
  }

  const prices = await pricesFor([reader.model]);

  const result = await generateText({
    instructions: protocol,
    maxRetries: 0,
    model: reader.model,
    output: Output.object({ schema }),
    ...(content ? { messages: [{ content, role: "user" as const }] } : { prompt: packet }),
  });

  const calls = result.steps.map((step) => toModelCall(describeStep(step)));

  if (calls.length === 0 || calls.some((call) => call.modelId.split("/")[0] !== reader.family)) {
    throw new Error(`The gateway did not serve the configured reader family (${reader.family}).`);
  }

  const costUsd = calls.reduce((total, call) => total + getCallCost({ ...call, prices }), 0);

  return { channel: "gateway" as const, costUsd, response: result.output, seatContext: undefined };
}
