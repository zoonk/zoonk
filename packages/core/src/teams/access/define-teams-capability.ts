import { type TransactionClient } from "@zoonk/db";
import { z } from "zod";
import { type CompanyDb, type PeopleDb } from "./company-db";
import { type OwnDb } from "./own-db";
import { type TeamsActor, type TeamsNeed } from "./teams-actor";
import { type Outcome } from "./teams-answer";

type JsonValue = boolean | number | string | JsonValue[] | { [key: string]: JsonValue } | null;

/** What the history keeps of a change. Never what somebody answered or practiced: the company reads it. */
export type HistoryFields = Record<string, JsonValue>;

type Shape<Input extends z.ZodObject, Output extends z.ZodType> = {
  input: Input;
  /** Kept in the history, and the case it has in the permission test. */
  name: string;
  /** What leaves. Anything `run` returns beyond it is dropped. */
  output: Output;
};

/**
 * Who may, and whose records it opens. `people`: the ones this person reaches, everybody's or their own teams'.
 * `company`: nobody's, for what's about the company itself. Whoever writes courses sees nobody's record, so
 * asking for both doesn't compile. Whoever only works there reaches nobody either: `works` with `people` opens what
 * was sent to them and no more.
 */
type Access =
  | { needs: "leads" | "owns" | "runs" | "works"; reach: "people" }
  | { needs: TeamsNeed; reach: "company" };

type Offered = {
  /** Whether the company's own AI may use it, in the name of whoever connected it. */
  tool: boolean;
};

type DbFor<Reach extends Access["reach"]> = Reach extends "people" ? PeopleDb : CompanyDb;

type Given<Reach extends Access["reach"]> = { actor: TeamsActor; db: DbFor<Reach>; now: Date };

type Changed<Output> = {
  /** The one thing it's about, for the history of a person, a course or a team. */
  aboutId?: string | null;
  after: HistoryFields | null;
  before: HistoryFields | null;
  /** It was so already, by somebody else's press, so the history has its line. */
  isRepeat?: boolean;
  output: Output;
};

/** The same transaction for core's own functions, such as setting money aside. Its tables are the doors'. */
type InWrite = { tx: TransactionClient };

type ReadSpec<
  Reach extends Access["reach"],
  Input extends z.ZodObject,
  Output extends z.ZodType,
> = Offered &
  Shape<Input, Output> &
  Extract<Access, { reach: Reach }> & {
    run: (given: Given<Reach>, input: z.output<Input>) => Promise<z.input<Output>>;
  };

type ChangeSpec<
  Reach extends Access["reach"],
  Input extends z.ZodObject,
  Output extends z.ZodType,
> = Offered &
  Shape<Input, Output> &
  Extract<Access, { reach: Reach }> & {
    /**
     * It changes who works there or who may do what, so nothing else changes in the company while it runs.
     * Every other change runs beside the rest.
     */
    changesPeople?: boolean;
    run: (
      given: Given<Reach> & InWrite,
      input: z.output<Input>,
    ) => Promise<Changed<z.input<Output>>>;
  };

type Invalid = Extract<Outcome, { status: "invalid" }>;
type Prepared<Run> = Invalid | { run: Run; status: "ready" };

type Declared<Input extends z.ZodObject, Output extends z.ZodType> = Shape<Input, Output> &
  Offered & { needs: TeamsNeed; reach: Access["reach"] };

/** `prepare` checks what was sent, and what it returns is all the runner needs. */
export type TeamsRead<
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodType = z.ZodType,
> = Declared<Input, Output> & {
  kind: "read";
  prepare: (sent: unknown) => Prepared<(given: Given<"people">) => Promise<unknown>>;
};

export type TeamsChange<
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodType = z.ZodType,
> = Declared<Input, Output> & {
  changesPeople: boolean;
  kind: "change";
  prepare: (
    sent: unknown,
  ) => Prepared<(given: Given<"people"> & InWrite) => Promise<Changed<unknown>>>;
};

export type TeamsCapability = TeamsChange | TeamsRead;

function prepareWith<Input extends z.ZodObject, Run>(
  input: Input,
  toRun: (parsed: z.output<Input>) => Run,
) {
  return (sent: unknown): Prepared<Run> => {
    const parsed = input.safeParse(sent);

    return parsed.success
      ? { run: toRun(parsed.data), status: "ready" }
      : { message: z.prettifyError(parsed.error), status: "invalid" };
  };
}

function toDoor<Reach extends Access["reach"]>(db: PeopleDb): DbFor<Reach> {
  return db;
}

/**
 * One thing somebody who acts for the company can see. Pages, files, emails, the company's AI and the tests that
 * catch a leak all come from what's declared, and only the runner calls `run`.
 */
export function defineTeamsRead<
  Reach extends Access["reach"],
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(spec: ReadSpec<Reach, Input, Output>): TeamsRead<Input, Output> {
  const { input, name, needs, output, reach, run, tool } = spec;

  return {
    input,
    kind: "read",
    name,
    needs,
    output,
    prepare: prepareWith(
      input,
      (parsed) => (given) => run({ ...given, db: toDoor<Reach>(given.db) }, parsed),
    ),
    reach,
    tool,
  };
}

/** One thing they can change. Its history is the runner's, from `before` and `after`. */
export function defineTeamsChange<
  Reach extends Access["reach"],
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(spec: ChangeSpec<Reach, Input, Output>): TeamsChange<Input, Output> {
  const { changesPeople = false, input, name, needs, output, reach, run, tool } = spec;

  return {
    changesPeople,
    input,
    kind: "change",
    name,
    needs,
    output,
    prepare: prepareWith(
      input,
      (parsed) => (given) => run({ ...given, db: toDoor<Reach>(given.db) }, parsed),
    ),
    reach,
    tool,
  };
}

type OwnGiven = { actor: TeamsActor; db: OwnDb; now: Date };

type OwnReadSpec<Input extends z.ZodObject, Output extends z.ZodType> = Shape<Input, Output> & {
  run: (given: OwnGiven, input: z.output<Input>) => Promise<z.input<Output>>;
};

type OwnChangeSpec<Input extends z.ZodObject, Output extends z.ZodType, Loaded> = Shape<
  Input,
  Output
> & {
  /**
   * Reads what's the same for everybody, such as a lesson's screens, before the transaction opens. It runs
   * before anybody is checked, so it holds nothing of a person or a company.
   */
  load?: (input: z.output<Input>) => Promise<Loaded>;
  run: (
    given: InWrite & OwnGiven & { loaded: Loaded },
    input: z.output<Input>,
  ) => Promise<z.input<Output>>;
};

export type OwnRead<
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodType = z.ZodType,
> = Shape<Input, Output> & {
  kind: "read";
  prepare: (sent: unknown) => Prepared<(given: OwnGiven) => Promise<unknown>>;
};

export type OwnChange<
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodType = z.ZodType,
> = Shape<Input, Output> & {
  kind: "change";
  /** What it returns loads first, and then runs in the write. */
  prepare: (
    sent: unknown,
  ) => Prepared<() => Promise<(given: InWrite & OwnGiven) => Promise<unknown>>>;
};

export type OwnCapability = OwnChange | OwnRead;

/** One thing somebody can see of their own: their Today, their lesson, their practice. No AI may use it. */
export function defineOwnRead<Input extends z.ZodObject, Output extends z.ZodType>({
  input,
  name,
  output,
  run,
}: OwnReadSpec<Input, Output>): OwnRead<Input, Output> {
  return {
    input,
    kind: "read",
    name,
    output,
    prepare: prepareWith(input, (parsed) => (given) => run(given, parsed)),
  };
}

/** One thing they can do there. The company's history never hears of it. */
export function defineOwnChange<
  Input extends z.ZodObject,
  Output extends z.ZodType,
  Loaded = undefined,
>({
  input,
  load,
  name,
  output,
  run,
}: OwnChangeSpec<Input, Output, Loaded>): OwnChange<Input, Output> {
  return {
    input,
    kind: "change",
    name,
    output,
    prepare: prepareWith(input, (parsed) => async () => {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Without `load`, `Loaded` is undefined.
      const loaded = (await load?.(parsed)) as Loaded;
      return (given) => run({ ...given, loaded }, parsed);
    }),
  };
}
