import {
  type GuideBlock,
  type GuideMove,
  type GuideTurn,
  type PracticeGuide,
} from "./guide-contract";

/** What a learner did on one turn: every press in order, and whether the app did the turn for them. */
export type TurnWork = { presses: readonly string[]; shown: boolean };

type TurnProgress = {
  isDone: boolean;
  /** What the last press says. */
  line: string | null;
  missed: boolean;
  /** What's been pressed and fits: a build's pieces in order, a tap's places. */
  placed: readonly string[];
  scene: GuideBlock[];
  /** What was pressed and didn't fit, out of play until the turn moves on. */
  struck: readonly string[];
};

type MoveOf<TKind extends GuideMove["kind"]> = Extract<GuideMove, { kind: TKind }>;

function readPicked(turn: GuideTurn, move: MoveOf<"pick" | "tap">, { presses }: TurnWork) {
  const isTap = move.kind === "tap";
  const options = isTap ? move.places : move.options;
  const right = new Set(options.flatMap(({ id, isCorrect }) => (isCorrect ? [id] : [])));
  const placed = [...new Set(presses)].filter((id) => right.has(id));
  const last = presses.at(-1);
  const pressed = options.find((option) => option.id === last);

  return {
    isDone: placed.length >= (isTap ? move.need : 1),
    line: pressed || last === undefined || !isTap ? (pressed?.line ?? null) : move.elsewhere,
    missed: last !== undefined && !right.has(last),
    placed,
    scene: pressed?.scene ?? turn.scene,
    struck: presses.filter((id) => !right.has(id)),
  };
}

function readBuilt(turn: GuideTurn, move: MoveOf<"build">, { presses }: TurnWork) {
  const built = presses.reduce<{ placed: string[]; struck: string[] }>(
    ({ placed, struck }, id) =>
      move.order[placed.length]?.id === id
        ? { placed: [...placed, id], struck: [] }
        : { placed, struck: [...struck, id] },
    { placed: [], struck: [] },
  );

  const isDone = built.placed.length === move.order.length;
  const missed = built.struck.at(-1);

  return {
    ...built,
    isDone,
    line: isDone ? move.line : (move.pieces.find((piece) => piece.id === missed)?.line ?? null),
    missed: missed !== undefined,
    scene: move.order[built.placed.length - 1]?.scene ?? turn.scene,
  };
}

/** A blank field holds no number, where `Number("")` says 0. */
function pressedNumber(press: string | undefined): number {
  return press?.trim() ? Number(press) : Number.NaN;
}

function isAccepted({ accepts }: MoveOf<"type">, typed: number) {
  return Math.abs(typed - accepts.value) <= accepts.within || accepts.also.includes(typed);
}

/** A typed number is pressed as its value ("0.5"), whatever the learner's own notation. */
function readTyped(turn: GuideTurn, move: MoveOf<"type">, { presses }: TurnWork) {
  const last = presses.at(-1);
  const isDone = isAccepted(move, pressedNumber(last));

  return {
    isDone,
    line: isDone ? move.line : move.miss,
    missed: last !== undefined && !isDone,
    placed: [],
    scene: (isDone && move.after) || turn.scene,
    struck: [],
  };
}

function reaches(move: MoveOf<"set">, value: number) {
  return value >= move.right.from && value <= move.right.to;
}

export function readTurn(turn: GuideTurn, work: TurnWork): TurnProgress {
  const { move } = turn;

  switch (move.kind) {
    case "pick":
    case "tap":
      return readPicked(turn, move, work);
    case "build":
      return readBuilt(turn, move, work);
    case "type":
      return readTyped(turn, move, work);
    case "set": {
      const isDone = reaches(move, pressedNumber(work.presses.at(-1)));

      return {
        isDone,
        line: isDone ? move.line : null,
        missed: false,
        placed: [],
        scene: turn.scene,
        struck: [],
      };
    }
    case "look":
    case "tool": {
      const isPressed = work.presses.length > 0;

      return {
        isDone: move.kind === "tool" || move.press === "continue" || isPressed,
        line: null,
        missed: false,
        placed: [],
        scene: (move.kind === "look" && isPressed && move.after) || turn.scene,
        struck: [],
      };
    }
    default:
      return move satisfies never;
  }
}

const MAX_PRESSES = 40;

/**
 * The turn's presses with one more. A learner who keeps missing past the most a turn keeps replaces
 * the last miss: the first presses are what's graded, and the last is where the turn stands.
 */
export function addPress(turn: GuideTurn, work: TurnWork, id: string): string[] {
  const isFull = work.presses.length >= MAX_PRESSES && readTurn(turn, work).missed;
  return [...(isFull ? work.presses.slice(0, -1) : work.presses), id];
}

/** The presses that finish a turn from where the learner left it, for "Show me". */
export function finishTurn(turn: GuideTurn, work: TurnWork): string[] {
  const { move } = turn;

  switch (move.kind) {
    case "pick":
      return move.options
        .filter((option) => option.isCorrect)
        .slice(0, 1)
        .map(({ id }) => id);
    case "tap": {
      const { placed } = readTurn(turn, work);
      const left = move.places.filter(({ id, isCorrect }) => isCorrect && !placed.includes(id));
      return left.slice(0, move.need - placed.length).map(({ id }) => id);
    }
    case "build":
      return move.order.slice(readTurn(turn, work).placed.length).map(({ id }) => id);
    case "set":
      return [String(move.answer)];
    case "type":
      return [String(move.accepts.value)];
    case "look":
    case "tool":
      return [];
    default:
      return move satisfies never;
  }
}

const GRADED = new Set<GuideMove["kind"]>(["build", "pick", "tap", "type"]);

/** Looking and moving a control to a goal in sight have no wrong answer. */
export function isGraded({ move }: GuideTurn): boolean {
  return GRADED.has(move.kind);
}

/** Whether "Show me" could end the turn: it has a right answer to give. */
export function canFinish(turn: GuideTurn): boolean {
  const presses = finishTurn(turn, { presses: [], shown: true });
  return !isGraded(turn) || readTurn(turn, { presses, shown: true }).isDone;
}

/** The tool's own answer closes the practice then, instead of its turns. */
export function endsInGoal({ turns }: Pick<PracticeGuide, "turns">): boolean {
  return turns.some(({ move }) => move.kind === "tool" && move.hasGoal);
}

/** The fewest presses that finish a turn. */
function pressesNeeded({ move }: GuideTurn): number {
  if (move.kind === "build") {
    return move.order.length;
  }

  return move.kind === "tap" ? move.need : 1;
}

export function isRightAtOnce(turn: GuideTurn, work: TurnWork): boolean {
  const presses = work.presses.slice(0, pressesNeeded(turn));
  return !work.shown && readTurn(turn, { presses, shown: false }).isDone;
}
