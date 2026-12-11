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

const DOTNET_REF_PACK = `"$(ls -d /usr/lib/dotnet/packs/Microsoft.NETCore.App.Ref/*/ | sort -V | tail -n 1)"`;
const DOTNET_GENERATORS = `${DOTNET_REF_PACK}analyzers/dotnet/cs/System.Text.{RegularExpressions.Generator,Json.SourceGeneration}.dll`;

/**
 * The .NET SDK, plus a stable path to its compilers and response files naming every reference
 * assembly and the regex and JSON source generators a project build would pass, so a run compiles
 * its one file without a project build's restore and MSBuild. The interop generators stay out: a
 * sandboxed lesson has no native library to call, and they add over half a second to every compile.
 */
export const dotnetInstall = `${apt("dotnet-sdk-10.0")} && install -d ${DOTNET_DIR} && ln -sfn "$(ls -d /usr/lib/dotnet/sdk/*/ | sort -V | tail -n 1)" ${DOTNET_DIR}/sdk && for dll in ${DOTNET_REF_PACK}ref/net*/*.dll; do printf -- '-r:%s\\n' "$dll"; done > ${DOTNET_DIR}/references.rsp && ls ${DOTNET_GENERATORS} > /dev/null && printf -- '-analyzer:%s\\n' ${DOTNET_GENERATORS} > ${DOTNET_DIR}/generators.rsp`;

export const dotnetSdk = `${DOTNET_DIR}/sdk`;
export const dotnetReferences = `@${DOTNET_DIR}/references.rsp`;
export const dotnetGenerators = `@${DOTNET_DIR}/generators.rsp`;

/** The symbols a net10.0 project build defines, which `#if NET…` checks in a lesson rely on. */
export const dotnetDefines = [
  "DEBUG",
  "TRACE",
  "NET",
  "NET10_0",
  "NETCOREAPP",
  ...["5", "6", "7", "8", "9", "10"].map((major) => `NET${major}_0_OR_GREATER`),
  ...["1_0", "1_1", "2_0", "2_1", "2_2", "3_0", "3_1"].map(
    (version) => `NETCOREAPP${version}_OR_GREATER`,
  ),
];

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
