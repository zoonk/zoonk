import { existsSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { arch, homedir, platform } from "node:os";
import path from "node:path";

const DEFAULT_MAX_CORES = 2;
const DEFAULT_GPU_MODE = "host";

function getAvdHomeDirectory(environment: Record<string, string | undefined>): string {
  const avdHome = environment.ANDROID_AVD_HOME?.trim();

  if (avdHome) {
    return path.resolve(avdHome);
  }

  const userHome = environment.ANDROID_USER_HOME?.trim();

  if (userHome) {
    return path.join(path.resolve(userHome), "avd");
  }

  return path.join(homedir(), ".android", "avd");
}

function getNextValue({
  currentValue,
  gpuMode,
  key,
  maxCores,
}: {
  currentValue: string;
  gpuMode: string;
  key: string;
  maxCores: number;
}): string | undefined {
  if (key === "hw.gpu.enabled") {
    return "yes";
  }

  if (key === "hw.gpu.mode") {
    return gpuMode;
  }

  if (key === "hw.cpu.ncore") {
    const parsed = Math.trunc(Number(currentValue));
    return Number.isNaN(parsed) || parsed > maxCores ? String(maxCores) : currentValue;
  }

  return undefined;
}

export function tuneAvdConfigContent({
  content,
  gpuMode = DEFAULT_GPU_MODE,
  maxCores = DEFAULT_MAX_CORES,
}: {
  content: string;
  gpuMode?: string;
  maxCores?: number;
}): { changed: boolean; content: string } {
  const lines = content.length > 0 ? content.replace(/\r?\n$/u, "").split(/\r?\n/u) : [];
  const seen = new Set<string>();
  let changed = false;

  const updated = lines.map((line) => {
    const separator = line.indexOf("=");

    if (separator <= 0) {
      return line;
    }

    const key = line.slice(0, separator).trim();
    const currentValue = line.slice(separator + 1).trim();
    const nextValue = getNextValue({ currentValue, gpuMode, key, maxCores });

    if (nextValue === undefined) {
      return line;
    }

    seen.add(key);

    if (currentValue !== nextValue) {
      changed = true;
      return `${key}=${nextValue}`;
    }

    return line;
  });

  const requiredDefaults: readonly [string, string][] = [
    ["hw.gpu.enabled", "yes"],
    ["hw.gpu.mode", gpuMode],
    ["hw.cpu.ncore", String(maxCores)],
  ];

  for (const [key, value] of requiredDefaults) {
    if (!seen.has(key)) {
      updated.push(`${key}=${value}`);
      changed = true;
    }
  }

  return { changed, content: `${updated.join("\n")}\n` };
}

/**
 * Ensures Apple Silicon AVD `config.ini` files request Metal host GPU and at most 2 vCPUs so
 * emulators booted directly by `agent-device` or Android Studio avoid API 37's software-GPU fallback.
 */
export function tuneInstalledAvdConfigs({
  avdHome,
  environment = process.env,
  osArch = arch(),
  osPlatform = platform(),
  report = (line) => {
    process.stdout.write(`${line}\n`);
  },
}: {
  avdHome?: string;
  environment?: Record<string, string | undefined>;
  osArch?: NodeJS.Architecture;
  osPlatform?: NodeJS.Platform;
  report?: (line: string) => void;
} = {}): string[] {
  if (
    environment.CI ||
    environment.ZOONK_EMULATOR_TUNE_AVDS === "0" ||
    osPlatform !== "darwin" ||
    osArch !== "arm64"
  ) {
    return [];
  }

  const directory = avdHome ?? getAvdHomeDirectory(environment);

  if (!existsSync(directory)) {
    return [];
  }

  const gpuMode = environment.ZOONK_EMULATOR_GPU?.trim() || DEFAULT_GPU_MODE;
  const configFiles = globSync("*.avd/config.ini", { cwd: directory }).toSorted();
  const tuned: string[] = [];

  for (const relativeConfigPath of configFiles) {
    const configPath = path.join(directory, relativeConfigPath);
    const original = readFileSync(configPath, "utf8");
    const result = tuneAvdConfigContent({ content: original, gpuMode });

    if (result.changed) {
      writeFileSync(configPath, result.content, "utf8");
      const avdName = path.dirname(relativeConfigPath).replace(/\.avd$/u, "");
      tuned.push(avdName);

      report(
        `Tuned AVD ${avdName} config.ini (hw.gpu.mode=${gpuMode}, hw.cpu.ncore<=${DEFAULT_MAX_CORES}).`,
      );
    }
  }

  return tuned;
}
