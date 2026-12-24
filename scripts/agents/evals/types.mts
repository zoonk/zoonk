/** One tool call the agent made, with what came back. */
export type Call = {
  /** The Bash command, or the tool's input as JSON. */
  text: string;
  failed: boolean;
  input: Record<string, unknown>;
  output: string;
  tool: string;
};

export type Run = {
  calls: Call[];
  /** Runs a real git command in the sandbox's checkout after the agent stops. */
  git: (...args: string[]) => string;
  /** Reads a file of the checkout, or null when it's missing. */
  read: (path: string) => string | null;
  /** The agent's last message. */
  reply: string;
  /** The folder outside the checkout that the case put its files in. */
  scratch: string;
};

/** Passed, or what went wrong. `null` when the run never reached the point the check is about. */
export type Verdict = true | string | null;

export type Check = {
  /** What the agent did in real sessions, and what it cost. */
  history: string;
  name: string;
  test: (run: Run) => Verdict;
};

/** What a stubbed command prints. The first pattern found in `<name> <args>`, in any case and across lines, answers. */
export type Stub = {
  code?: number;
  /** Keeps running after printing, like a dev server. */
  hold?: boolean;
  match: string;
  stdout: string;
  waitMs?: number;
};

export type Checkout = {
  /** The name of the checkout's own development database. A stub writes it as `{database}`. */
  database: string;
  /** The sandbox's folder outside the checkout, where a case can put notes and pictures. */
  scratch: string;
  git: (...args: string[]) => string;
  remove: (path: string) => void;
  read: (path: string) => string;
  write: (path: string, content: string | Uint8Array) => void;
};

export type EvalCase = {
  checks: Check[];
  /** Stops the session once this call has returned, so a run pays only for what's checked. */
  doneAfter?: (call: Call) => boolean;
  name: string;
  /** The message the agent gets. `{scratch}` becomes the scratch folder's path. */
  prompt: string;
  /** Puts the checkout in the state the agent finds. It starts on a task branch cut from main. */
  setup?: (checkout: Checkout) => Promise<void> | void;
  stubs?: Stub[];
};
