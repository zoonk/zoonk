import "server-only";

export type SandboxToolchain = {
  compile?: readonly string[];
  errorLine: RegExp;
  errorMessage?: RegExp;
  install: string;
  run: readonly string[];
  smoke: { hello: string; invalid: string; message: string };
  files?: Record<string, string>;
  /** The runtime's own start-up on a fresh fork, added to the run limit so learner code keeps its full time. */
  startSeconds?: number;
  vcpus: 1 | 2;
  /** Fills the learner's caches in the base, for work too slow to fit a learner's first compile. */
  warm?: string;
};

export function apt(packages: string): string {
  return `apt-get -q update && DEBIAN_FRONTEND=noninteractive apt-get -q install -y --no-install-recommends ${packages} && rm -rf /var/lib/apt/lists/*`;
}

export const nativeRun = ["./main"];
export const defaultResources = { vcpus: 1 } as const;
