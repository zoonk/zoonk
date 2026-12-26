import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import path from "node:path";

const LABEL = "com.zoonk.machine-guard";
const GIGABYTE = 1000 ** 3;
const ULIMIT_BLOCK_BYTES = 512;
// Twice what the watcher allows, so the watcher, which says why, comes first.
const LARGEST_FILE_GB = 200;
const LARGEST_FILE_BLOCKS = (LARGEST_FILE_GB * GIGABYTE) / ULIMIT_BLOCK_BYTES;
// macOS allows about 10,000 per person, and the apps a person opens need some of them.
const MAX_PROGRAMS = 5000;

const directory = path.join(homedir(), ".cache", "zoonk", "machine-guard");
const binary = path.join(directory, "machine-guard");
const agentPath = path.join(homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);
const shellPath = path.join(homedir(), ".zshenv");
const domain = `gui/${userInfo().uid}`;

const SHELL_LIMITS = `# >>> zoonk machine guard >>>
# No program started from a shell may write one file over ${LARGEST_FILE_GB} GB. For one that has to: ulimit -S -f unlimited
ulimit -S -f ${LARGEST_FILE_BLOCKS} -u ${MAX_PROGRAMS}
# <<< zoonk machine guard <<<
`;

const agent = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array><string>${binary}</string></array>
  <key>KeepAlive</key><true/>
  <key>RunAtLoad</key><true/>
  <key>ProcessType</key><string>Interactive</string>
</dict>
</plist>
`;

function run(command: string, args: string[]): void {
  const { error, status, stderr } = spawnSync(command, args, { encoding: "utf8" });

  if (error || status !== 0) {
    throw new Error(`${command} ${args[0]} failed: ${error?.message ?? stderr.trim()}`);
  }
}

function isRunning(): boolean {
  return spawnSync("launchctl", ["print", `${domain}/${LABEL}`]).status === 0;
}

function writeShellLimits(limits: string): void {
  const current = existsSync(shellPath) ? readFileSync(shellPath, "utf8") : "";

  const own = current.replace(
    /# >>> zoonk machine guard >>>[\s\S]*?# <<< zoonk machine guard <<<\n/u,
    "",
  );

  const separator = own === "" || own.endsWith("\n") || limits === "" ? "" : "\n";
  writeFileSync(shellPath, own + separator + limits);
}

function stop(): void {
  if (isRunning()) {
    run("launchctl", ["bootout", `${domain}/${LABEL}`]);
  }
}

function install(): void {
  mkdirSync(path.join(directory, "notices"), { recursive: true });
  mkdirSync(path.dirname(agentPath), { recursive: true });
  run("swiftc", ["-O", path.join(import.meta.dirname, "machine-guard.swift"), "-o", binary]);
  stop();
  writeFileSync(agentPath, agent);
  run("launchctl", ["bootstrap", domain, agentPath]);
  writeShellLimits(SHELL_LIMITS);
  process.stdout.write("The machine guard is running, and starts again with the Mac.\n");
}

function uninstall(): void {
  stop();
  rmSync(agentPath, { force: true });
  rmSync(directory, { force: true, recursive: true });
  writeShellLimits("");
  process.stdout.write("The machine guard is gone, and shells have no limits again.\n");
}

const [action] = process.argv.slice(2);

if (process.platform !== "darwin") {
  process.stdout.write("The machine guard runs on macOS only.\n");
} else if (action === "install") {
  install();
} else if (action === "uninstall") {
  uninstall();
} else {
  process.stdout.write(
    `The machine guard is ${isRunning() ? "running" : "not running"}. \`pnpm dev:guard install\` starts or updates it, \`pnpm dev:guard uninstall\` removes it.\n`,
  );
}
