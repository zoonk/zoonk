import { type JsonValue } from "@zoonk/utils/json";
import { z } from "zod";
import { type SchoolAction, type SchoolArea } from "./areas";
import { type SchoolAudience } from "./grants";
import { type SchoolsDb } from "./in-schools";
import { type SchoolReach } from "./reach";
import { type SchoolFacts } from "./school-facts";
import { type FoundTarget, type SchoolTarget } from "./targets";

/** Who is doing it, as they are at the school it's about. */
export type SchoolActor = {
  audience: SchoolAudience;
  /** The role they act with has no last day. */
  isLasting: boolean;
  /** Their id at the school that knows them, which for a town's people is the town. */
  personId: string;
  role: string;
};

/** Plain values a screen can compare, as the history keeps them. What's sealed stays sealed here. */
export type SchoolFields = Record<string, JsonValue>;

type Shape<Area extends SchoolArea, Input extends z.ZodObject, Output extends z.ZodType> = {
  area: Area;
  /** Whom it's for. The staff alone when it's left out, so a child's way in is always written down. */
  audiences?: readonly SchoolAudience[];
  input: Input;
  /**
   * The phone apps call it. Their API answers that anything else isn't there, so never on one whose input only
   * our server may write, such as a stored file's path or a plan a model wrote.
   */
  isOnPhone?: true;
  name: string;
  /**
   * Part of School and lessons only: what we write, and what a student does on a screen or a model does for
   * anyone. A school on the other plan is answered as if it weren't there.
   */
  needsLessons?: true;
  /** What leaves. Anything `run` returns beyond it is dropped, so a test's key never travels. */
  output: Output;
};

type Given = {
  actor: SchoolActor;
  /** Whether they could also do this to the same target, so a screen offers only what they may. */
  may: (action: SchoolAction, area: SchoolArea) => boolean;
  /**
   * The same with no role that ends before then, or null for good. What somebody gives, or makes theirs, never
   * outlasts what they have.
   */
  mayUntil: (until: Date | null) => (action: SchoolAction, area: SchoolArea) => boolean;
  now: Date;
  school: SchoolFacts;
  /** They teach what it's about, and don't only answer for the whole school. */
  teaches: boolean;
};

type LoadSpec<Input extends z.ZodObject, Loaded> = {
  /**
   * What `run` needs from outside a school's records, such as a lesson: they're another connection's, so
   * they're read before the transaction opens. Nobody has been checked yet, so it only reads what everyone
   * may, and `run` makes sure it belongs to the target.
   */
  load?: (input: z.output<Input>) => Promise<Loaded>;
};

type CompleteSpec<Input extends z.ZodObject, Output extends z.ZodType> = {
  /**
   * Fills in what's everyone's and is only known once the school answered, such as a course's title. It's
   * another connection's, so it's read after the transaction, and `run` leaves its place empty.
   */
  complete?: (answer: z.output<Output>, input: z.output<Input>) => Promise<z.output<Output>>;
};

type SeeSpec<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
  Loaded,
> = CompleteSpec<Input, Output> &
  LoadSpec<Input, Loaded> &
  Shape<Area, Input, Output> & {
    /** In a private area, an answer that says nothing about anyone, so asking isn't written down. */
    namesNobody?: true;
    /** Only for whoever may change it too, such as a list of people on its way in. */
    forChangers?: boolean;
    run: (given: AboutOne & { loaded: Loaded }, input: z.output<Input>) => Promise<z.input<Output>>;
    /** Named from the input alone: the runner finds it, and answers the same for one that isn't theirs. */
    target: (input: z.output<Input>) => SchoolTarget;
  };

/** What was there, what's there now, and what the caller gets. The history is written from the first two. */
type Changed<Output> = { after: SchoolFields; before: SchoolFields | null; output: Output };

type ChangeSpec<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
  Loaded,
> = LoadSpec<Input, Loaded> &
  Shape<Area, Input, Output> & {
    /** Other areas whose pages show it, so their reads are read again too. */
    alsoChanges?: readonly SchoolArea[];
    /** Ends the year it's about, so it waits for every change of the year's classes that already began. */
    closesYear?: true;
    /**
     * A phone may send it late, with its key. After its person left, it's kept for the office instead of lost,
     * and something has to show it there, as `late-attendance.ts` does.
     */
    fromQueue?: boolean;
    /**
     * Only what may still be put right after the year ended, or what takes a copy and changes nothing. Every other
     * change to one of its classes is refused.
     */
    inClosedYear?: boolean;
    /**
     * A student doing their own work, whose rows already say who and when. It writes no history, and only
     * that student's reads are read again instead of the whole school's.
     */
    isOwnWork?: true;
    /** What's on a class's board this second: no history, and no page to read again. */
    isPassing?: true;
    /** Beyond what the area asks, such as changing a closed mark. */
    needsSecondStep?: (input: z.output<Input>) => boolean;
    /** For what's harmless in a practice space and not in a school that keeps records. */
    needsSecondStepIn?: (school: SchoolFacts) => boolean;
    /**
     * Gets going now what it just owed, once it's saved, instead of at the next minute's check. It calls
     * `after`, so nobody waits for it, and a change sent twice starts nothing the second time.
     */
    starts?: (done: { now: Date; output: z.output<Output> }, input: z.output<Input>) => void;
    /** Milliseconds it may take, for the few that change a whole school at once. */
    timeout?: number;
    /** The read whose answer goes along when it's refused because someone else changed the same thing. */
    whenChanged?: {
      ask: (input: z.output<Input>) => Record<string, unknown>;
      reason: string;
      see: SeeCapability;
    };
    run: (
      given: AboutOne & { loaded: Loaded },
      input: z.output<Input>,
    ) => Promise<Changed<z.input<Output>>>;
    target: (input: z.output<Input>) => SchoolTarget;
  };

/**
 * The school the page was opened for, a town with the schools it has today, for whoever answers for the town
 * itself, or every school this person is in.
 */
export type ListedFrom = { school: string } | { town: string } | "everySchool";

type ListSpec<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
> = CompleteSpec<Input, Output> &
  Shape<Area, Input, Output> & {
    from: (input: z.output<Input>) => ListedFrom;
    run: (given: AboutMany, input: z.output<Input>) => Promise<z.input<Output>>;
  };

type Invalid = { message: string; status: "invalid" };
type Ready<Work> = Work & { sent: unknown; status: "ready" };
type AboutOne = Given & { db: SchoolsDb; reach: SchoolReach; target: FoundTarget };
/** Everything loaded, it needs only the open transaction. */
type RunOne<Result> = (given: AboutOne) => Promise<Result>;
/** Takes the answer as `output` parsed it. */
type Complete = (answer: unknown) => Promise<unknown>;

type AboutMany = {
  /** Whether they may see this of one of these schools too, for what a list adds from another area. */
  maySee: (area: SchoolArea, schoolId: string) => boolean;
  now: Date;
  /** The ids this person goes by at these schools, for what's theirs and not only within their reach. */
  personIds: readonly string[];
  reach: SchoolReach;
  schools: readonly SchoolFacts[];
  /** Of these schools, the ones this person has all of. Whoever works at a town and not at its office has only the town. */
  wholeIds: readonly string[];
};

type Declared<Area extends SchoolArea, Input extends z.ZodObject, Output extends z.ZodType> = {
  area: Area;
  audiences: readonly SchoolAudience[];
  input: Input;
  isOnPhone: boolean;
  name: string;
  needsLessons: boolean;
  output: Output;
};

/** `prepare` checks what was sent, and what it returns is all the runner needs. */
export type SeeCapability<
  Area extends SchoolArea = SchoolArea,
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodType = z.ZodType,
> = Declared<Area, Input, Output> & {
  action: "see";
  /** What someone must be able to do here to see it. */
  asks: SchoolAction;
  kind: "one";
  namesNobody: boolean;
  prepare: (
    sent: unknown,
  ) =>
    | Invalid
    | Ready<{ complete: Complete; load: () => Promise<RunOne<unknown>>; target: SchoolTarget }>;
};

export type ChangeCapability<
  Area extends SchoolArea = SchoolArea,
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodType = z.ZodType,
> = Declared<Area, Input, Output> & {
  action: "change";
  alsoChanges: readonly SchoolArea[];
  closesYear: boolean;
  fromQueue: boolean;
  inClosedYear: boolean;
  /** Never left out, so a capability that asks for it can't lose it on the way to the runner. */
  needsSecondStepIn: ((school: SchoolFacts) => boolean) | null;
  timeout: number | undefined;
  isOwnWork: boolean;
  isPassing: boolean;
  kind: "one";
  prepare: (sent: unknown) =>
    | Invalid
    | Ready<{
        load: () => Promise<RunOne<Changed<unknown>>>;
        needsSecondStep: boolean;
        starts: (done: { now: Date; output: unknown }) => void;
        target: SchoolTarget;
        /** What to read again when it's refused for this reason. */
        whenChanged: { reason: string; see: SeeCapability; sent: unknown } | null;
      }>;
  /** Whose answer goes along with a refusal, for the contract. */
  whenChanged: SeeCapability | null;
};

export type ListCapability<
  Area extends SchoolArea = SchoolArea,
  Input extends z.ZodObject = z.ZodObject,
  Output extends z.ZodType = z.ZodType,
> = Declared<Area, Input, Output> & {
  action: "see";
  kind: "list";
  prepare: (
    sent: unknown,
  ) =>
    | Invalid
    | Ready<{ complete: Complete; from: ListedFrom; run: (given: AboutMany) => Promise<unknown> }>;
};

export type SchoolCapability = ChangeCapability | ListCapability | SeeCapability;

const STAFF: readonly SchoolAudience[] = ["staff"];

function prepareWith<Input extends z.ZodObject, Work>(
  input: Input,
  toWork: (parsed: z.output<Input>) => Work,
) {
  return (sent: unknown): Invalid | Ready<Work> => {
    const parsed = input.safeParse(sent);

    return parsed.success
      ? { ...toWork(parsed.data), sent: parsed.data, status: "ready" }
      : { message: z.prettifyError(parsed.error), status: "invalid" };
  };
}

async function loadWith<Input extends z.ZodObject, Loaded, Result>(
  spec: LoadSpec<Input, Loaded> & {
    run: (given: AboutOne & { loaded: Loaded }, input: z.output<Input>) => Promise<Result>;
  },
  input: z.output<Input>,
): Promise<RunOne<Result>> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Without a `load`, `Loaded` is unknown.
  const loaded = (await spec.load?.(input)) as Loaded;
  return (given) => spec.run({ ...given, loaded }, input);
}

function completeWith<Input extends z.ZodObject, Output extends z.ZodType>(
  { complete }: CompleteSpec<Input, Output>,
  input: z.output<Input>,
): Complete {
  return async (answer) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The runner parsed it with this very `output`.
    complete ? complete(answer as z.output<Output>, input) : answer;
}

function declare<Area extends SchoolArea, Input extends z.ZodObject, Output extends z.ZodType>({
  area,
  audiences = STAFF,
  input,
  isOnPhone,
  name,
  needsLessons,
  output,
}: Shape<Area, Input, Output>): Declared<Area, Input, Output> {
  return {
    area,
    audiences,
    input,
    isOnPhone: isOnPhone ?? false,
    name,
    needsLessons: needsLessons ?? false,
    output,
  };
}

/**
 * One thing a person can see about one school, class or person. The screen, the API, the phone apps, the
 * search box and the permission test all come from what's declared, and only the runner calls `run`.
 */
export function defineSchoolRead<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
  Loaded,
>(spec: SeeSpec<Area, Input, Output, Loaded>): SeeCapability<Area, Input, Output> {
  return {
    ...declare(spec),
    action: "see",
    asks: spec.forChangers ? "change" : "see",
    kind: "one",
    namesNobody: spec.namesNobody ?? false,
    prepare: prepareWith(spec.input, (input) => ({
      complete: completeWith(spec, input),
      load: () => loadWith(spec, input),
      target: spec.target(input),
    })),
  };
}

/** One thing a person can change. Its history, its receipt and its cleared reads are the runner's. */
export function defineSchoolChange<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
  Loaded,
>(spec: ChangeSpec<Area, Input, Output, Loaded>): ChangeCapability<Area, Input, Output> {
  return {
    ...declare(spec),
    action: "change",
    alsoChanges: spec.alsoChanges ?? [],
    closesYear: spec.closesYear ?? false,
    fromQueue: spec.fromQueue ?? false,
    inClosedYear: spec.inClosedYear ?? false,
    isOwnWork: spec.isOwnWork ?? false,
    isPassing: spec.isPassing ?? false,
    kind: "one",
    needsSecondStepIn: spec.needsSecondStepIn ?? null,
    prepare: prepareWith(spec.input, (input) => ({
      load: () => loadWith(spec, input),
      needsSecondStep: spec.needsSecondStep?.(input) ?? false,
      starts: ({ now, output }: { now: Date; output: unknown }) =>
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- As in `completeWith`.
        spec.starts?.({ now, output: output as z.output<Output> }, input),
      target: spec.target(input),
      whenChanged: spec.whenChanged
        ? {
            reason: spec.whenChanged.reason,
            see: spec.whenChanged.see,
            sent: spec.whenChanged.ask(input),
          }
        : null,
    })),
    timeout: spec.timeout,
    whenChanged: spec.whenChanged?.see ?? null,
  };
}

/** A list of whatever this person reaches. It gets tables already cut to that, and no database. */
export function defineSchoolList<
  Area extends SchoolArea,
  Input extends z.ZodObject,
  Output extends z.ZodType,
>(spec: ListSpec<Area, Input, Output>): ListCapability<Area, Input, Output> {
  return {
    ...declare(spec),
    action: "see",
    kind: "list",
    prepare: prepareWith(spec.input, (input) => ({
      complete: completeWith(spec, input),
      from: spec.from(input),
      run: (given: AboutMany) => spec.run(given, input),
    })),
  };
}

/** Ends a change with nothing saved, and says why in a word the screen knows. */
export class SchoolRefusalError extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(`Refused: ${reason}`);
    this.name = "SchoolRefusalError";
    this.reason = reason;
  }
}

export function refuse(reason: string): never {
  throw new SchoolRefusalError(reason);
}
