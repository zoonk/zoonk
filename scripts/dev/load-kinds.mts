// The load recorder runs detached from the checkout that started it, so it imports only from Node.

type LoadKind = { id: string; label: string; pattern?: RegExp };

/** First match wins, so a kind whose processes' paths contain another kind's words comes first. */
const LOAD_KINDS: LoadKind[] = [
  {
    id: "browsers",
    label: "Browsers (E2E, browser tests, captures, page checks, videos)",
    pattern: /chrome-headless|Chromium|Google Chrome for Testing|ms-playwright/u,
  },
  {
    id: "render",
    label: "3D renders (Blender)",
    pattern: /(?:^|\/)(?:Blender|blender|MTLCompilerService)(?: |$)/u,
  },
  { id: "video", label: "Video encoding (ffmpeg)", pattern: /(?:^|\/)ffmpeg(?: |$)/u },
  {
    id: "ios-simulator",
    label: "iOS simulators",
    pattern: /CoreSimulator\/Devices|SimulatorRuntime|launchd_sim|SimMetalHost|SimRenderServer/u,
  },
  {
    id: "apple-build",
    label: "Apple builds and tests (Xcode)",
    pattern:
      /swift-frontend|swift-plugin-server|swift-openapi-generator|SWBBuildService|XCBBuildService|xcodebuild|(?:^|\/)(?:clang|ld|ibtoold?|actool|xctest)(?: |$)/u,
  },
  {
    id: "android-emulator",
    label: "Android emulators",
    pattern: /qemu-system|\/emulator\/emulator/u,
  },
  {
    id: "android-build",
    label: "Android builds and tests (Gradle)",
    pattern: /GradleDaemon|GradleWorkerMain|GradleWrapperMain|KotlinCompileDaemon|gradlew/u,
  },
  {
    id: "web-build",
    label: "Web production builds (next build)",
    pattern: /next-build|next build|\/\.next(?:-e2e)?\/build\//u,
  },
  {
    id: "web-server",
    label: "Web servers (pnpm dev, pnpm start)",
    pattern: /next-server|next dev|next start|run-service\.mts|portless/u,
  },
  { id: "tests", label: "Vitest", pattern: /vitest|tinypool/u },
  { id: "typecheck", label: "Type checks", pattern: /tsgo|tsrs|(?:^|\/)tsc(?: |$)/u },
  { id: "lint", label: "Lint and format", pattern: /oxlint|oxfmt|knip|ktlint|swift-format/u },
  { id: "database", label: "PostgreSQL", pattern: /postgres/u },
  {
    id: "agents",
    label: "Agent apps (T3 Code, Claude, Codex)",
    pattern: /T3 Code|(?:^|\/)claude(?: |$)|@anthropic-ai|(?:^|\/)codex(?: |$)|CodexCLI/u,
  },
  { id: "git", label: "Git", pattern: /(?:^|\/)git(?: |$)|git-remote|git-lfs/u },
  {
    id: "file-indexing",
    label: "File events and Spotlight",
    pattern: /fseventsd|(?:^|\/)mds(?:_stores)?(?: |$)|mdworker|corespotlightd/u,
  },
  { id: "agent-commands", label: "Other commands agents run (scripts, pnpm, shells)" },
  { id: "other", label: "Everything else (macOS and other apps)" },
];

const kindLabels = new Map(LOAD_KINDS.map((kind) => [kind.id, kind.label]));

export const SHORT_LIVED_LABEL = "Processes too brief to sample, and the kernel";

export function labelOf(kind: string): string {
  return kindLabels.get(kind) ?? kind;
}

/** The kind a command alone names, or nothing when only its parents can tell. */
export function matchKind(command: string): string | undefined {
  return LOAD_KINDS.find((kind) => kind.pattern?.test(command))?.id;
}
