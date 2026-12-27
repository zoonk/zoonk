import "server-only";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { type TransactionClient, db, sql } from "@zoonk/db";
import { getErrorCode } from "@zoonk/db/error-code";
import { type SafeReturn, safeAsync, toError } from "@zoonk/utils/error";
import { logInfo } from "@zoonk/utils/logger";
import { unstable_rethrow } from "next/navigation";
import { type ZodType } from "zod";
import { getStaffActor } from "./get-staff-actor";
import { StaffInputError, parseStaffInput } from "./input";
import { readableFields, readableModels } from "./registry";

/** `error` carries the failure it holds, for the route to report. */
type ReadFailure =
  | { status: "unauthorized" | "forbidden" | "missingScope" }
  | { error?: Error; status: "error" }
  | { status: "invalid" | "timeout" | "notFound"; message: string };
export type StaffResult<T> = ({ status: "ready" } & T) | ReadFailure;
type Call = {
  verb: string;
  model?: string;
  id?: unknown;
  by?: string;
  where?: { field: string; op: string }[];
};

type ReadData<T> =
  | { data: T; rows: number }
  | { status: "notFound"; message: string; rows: number };

type InputRead<T, Input extends object> = {
  call: Call;
  input: unknown;
  schema: ZodType<Input>;
  run: (input: Input) => Promise<ReadData<T>>;
  /** Reading needs no more than a login; what a person does with a lesson needs one that may propose. */
  proposes?: boolean;
};

type ActorRead<T> = {
  call: Call;
  proposes?: false;
  run: (actor: { userId: string }) => Promise<ReadData<T>>;
};

type ReadOptions<T, Input extends object> = InputRead<T, Input> | ActorRead<T>;

function failedRead(error: unknown): ReadFailure {
  if (error instanceof StaffInputError) {
    return { message: error.message, status: "invalid" };
  }

  const code = getErrorCode(error);

  if (code === "57014") {
    return {
      message: "The query exceeded 5 seconds. Use narrower filters and try again.",
      status: "timeout",
    };
  }

  if (code?.startsWith("22")) {
    return { message: "A value in this request doesn't fit its column.", status: "invalid" };
  }

  return { error: toError(error), status: "error" };
}

function logCall({
  actor,
  call,
  result,
  rows,
  started,
}: {
  actor?: { status: string; userId?: string; clientId?: string };
  call: Call;
  result: { status: string };
  rows: number;
  started: number;
}) {
  const model = readableModels.find((entry) => entry.name === call.model);
  const fields = model ? readableFields(model) : [];

  const filters = call.where
    ?.filter((filter) => fields.some((field) => field.name === filter.field))
    .map((filter) => ({ field: filter.field, op: filter.op }));

  logInfo(
    JSON.stringify({
      actorUserId: actor?.userId ?? null,
      by: fields.some((field) => field.name === call.by) ? call.by : undefined,
      clientId: actor?.clientId ?? null,
      durationMs: Math.round(performance.now() - started),
      event: "staff.read",
      filters: filters ?? [],
      model: model?.name ?? null,
      outcome: result.status,
      recordId:
        call.verb === "get" && ["ready", "notFound"].includes(result.status) ? call.id : undefined,
      rowCount: rows,
      verb: call.verb,
    }),
  );
}

export function staffRead<T extends object, Input extends object>(
  options: InputRead<T, Input>,
): Promise<StaffResult<T>>;
export function staffRead<T extends object>(options: ActorRead<T>): Promise<StaffResult<T>>;
export async function staffRead<T extends object, Input extends object>(
  options: ReadOptions<T, Input>,
): Promise<StaffResult<T>> {
  const { call, proposes } = options;
  const started = performance.now();

  const { data: actor, error: actorError } = await safeAsync(() =>
    getStaffActor(proposes ? STAFF_PROPOSE_SCOPE : undefined),
  );

  if (actorError) {
    unstable_rethrow(actorError);
  }

  if (actorError || !actor || actor.status !== "ready") {
    const result = toActorFailure(actor, { error: actorError, proposes });
    logCall({ actor: actor ?? undefined, call, result, rows: 0, started });
    return result;
  }

  const { data, error } = await safeAsync(async () => {
    const prepared = await prepareRead(options);
    return { call: prepared.call, ...(await safeAsync(() => prepared.run(actor))) };
  });

  const result: StaffResult<T> = error ? failedRead(error) : readResult(data);
  logCall({ actor, call: data?.call ?? call, result, rows: data?.data?.rows ?? 0, started });
  return result;
}

function toActorFailure(
  actor: Awaited<ReturnType<typeof getStaffActor>> | null,
  { error, proposes }: { error: Error | null; proposes?: boolean },
): ReadFailure {
  if (!actor) {
    return error ? { error, status: "error" } : { status: "error" };
  }

  if (proposes && actor.status === "missingScope") {
    return { status: "missingScope" };
  }

  return { status: actor.status === "unauthorized" ? "unauthorized" : "forbidden" };
}

async function prepareRead<T, Input extends object>(options: ReadOptions<T, Input>) {
  if (!("schema" in options)) {
    return options;
  }

  const input = await parseStaffInput(options.schema, options.input);
  const call = { ...input, ...options.call };
  return { call, run: () => options.run(input) };
}

export function staffTransaction<T>(
  run: (client: TransactionClient) => Promise<T>,
  { isolationLevel }: { isolationLevel?: "repeatable read" } = {},
): Promise<T> {
  return db.transaction(
    async (client) => {
      await client.execute(sql`SET LOCAL statement_timeout = '5s'`);
      return run(client);
    },
    { isolationLevel, timeoutMs: 10_000 },
  );
}

function readResult<T extends object>({ data, error }: SafeReturn<ReadData<T>>): StaffResult<T> {
  if (error) {
    return failedRead(error);
  }

  return "status" in data
    ? { message: data.message, status: data.status }
    : { ...data.data, status: "ready" };
}
