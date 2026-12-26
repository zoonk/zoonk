import { listMisfits } from "@/_test-utils/schools-contract";
import { POST as askDoor } from "@/app/v1/schools/[operation]/route";
import { httpStatus } from "@/lib/api-errors";
import { MESSAGE_LINK_HEADER } from "@zoonk/core/schools/sessions/message-link-header";
import { expect } from "vitest";
import { z } from "zod";

type Sent = { files?: readonly File[]; input: unknown; key?: string; link?: string };

/** As an iPhone writes it: a field with no value isn't there at all, never `null`. */
function toJson(input: unknown): string {
  return JSON.stringify(input, (_, value: unknown) => value ?? undefined);
}

function toBody({ files, input }: Sent): { body: BodyInit; type?: string } {
  if (!files) {
    return { body: toJson(input), type: "application/json" };
  }

  const form = new FormData();
  form.set("input", toJson(input));
  files.forEach((file) => form.append("file", file));
  return { body: form };
}

/** Asks as a phone app does. Whatever comes back, an app made from the contract can read. */
export async function sendToDoor(name: string, sent: Sent) {
  const { body, type } = toBody(sent);

  const response = await askDoor(
    new Request(`http://localhost/v1/schools/${name}`, {
      body,
      headers: {
        ...(type && { "Content-Type": type }),
        ...(sent.key && { "Idempotency-Key": sent.key }),
        ...(sent.link !== undefined && { [MESSAGE_LINK_HEADER]: sent.link }),
      },
      method: "POST",
    }),
    { params: Promise.resolve({ operation: name }) },
  );

  const answered: unknown = await response.json();

  if (response.status === httpStatus.ok) {
    const { data } = z.object({ data: z.unknown() }).parse(answered);

    expect({ misfits: listMisfits(name, data), name }).toStrictEqual({ misfits: [], name });
  }

  return { body: answered, status: response.status };
}
