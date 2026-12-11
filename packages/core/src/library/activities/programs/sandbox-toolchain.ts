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

const DOTNET_DIR = "/opt/zoonk-dotnet";

/**
 * The .NET SDK, plus a stable path to its compilers and a response file naming every reference
 * assembly, so a run compiles its one file without a project build's restore and MSBuild.
 */
export const dotnetInstall = `${apt("dotnet-sdk-10.0")} && install -d ${DOTNET_DIR} && ln -sfn "$(ls -d /usr/lib/dotnet/sdk/*/ | sort -V | tail -n 1)" ${DOTNET_DIR}/sdk && for dll in "$(ls -d /usr/lib/dotnet/packs/Microsoft.NETCore.App.Ref/*/ref/net*/ | sort -V | tail -n 1)"*.dll; do printf -- '-r:%s\\n' "$dll"; done > ${DOTNET_DIR}/references.rsp`;

export const dotnetSdk = `${DOTNET_DIR}/sdk`;
export const dotnetReferences = `@${DOTNET_DIR}/references.rsp`;

export const dotnetFiles = {
  "main.runtimeconfig.json": JSON.stringify({
    runtimeOptions: {
      framework: { name: "Microsoft.NETCore.App", version: "10.0.0" },
      tfm: "net10.0",
    },
  }),
};

export const dotnetRun = ["dotnet", "main.dll"];
export const nativeRun = ["./main"];
export const defaultResources = { vcpus: 1 } as const;
