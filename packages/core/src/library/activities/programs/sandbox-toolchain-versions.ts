import { type SandboxLanguage } from "./program-languages";

function githubRelease({ repository, version }: { repository: string; version: string }) {
  return {
    format: "github" as const,
    url: `https://api.github.com/repos/${repository}/releases/latest`,
    version,
  };
}

export const PINNED_SANDBOX_TOOLCHAINS = {
  dart: {
    format: "version",
    url: "https://storage.googleapis.com/dart-archive/channels/stable/release/latest/VERSION",
    version: "3.14.2",
  },
  julia: githubRelease({ repository: "JuliaLang/julia", version: "1.13.4" }),
  kotlin: githubRelease({ repository: "JetBrains/kotlin", version: "2.5.0" }),
  scala: githubRelease({ repository: "scala/scala3", version: "3.10.1" }),
  swift: githubRelease({ repository: "swiftlang/swift", version: "6.4.3" }),
  typescript: {
    format: "version",
    url: "https://registry.npmjs.org/typescript/latest",
    version: "7.0.2",
  },
} satisfies Partial<
  Record<SandboxLanguage, { format: "github" | "version"; url: string; version: string }>
>;
