import { execFileSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { MCP_URL } from "./mcp-url.ts";
import { getOpenAIUpload, readAuthServer } from "./openai-upload.ts";
import { readPluginFiles } from "./plugin-folder.ts";

const to = process.argv[2];
const video = process.argv[3];

if (!to?.endsWith(".zip")) {
  throw new Error("Name the file to write, such as zoonk.zip, then the video's address");
}

const zip = resolve(process.env.INIT_CWD ?? ".", to);
const metadata = new URL("/.well-known/oauth-authorization-server/v1/auth", MCP_URL);

const [files, toolsGuide, authServer] = await Promise.all([
  readPluginFiles(),
  readFile(join(import.meta.dirname, "../../public/docs/tools.md"), "utf8"),
  fetch(metadata).then(async (response) => readAuthServer(await response.json())),
]);

const upload = getOpenAIUpload({ authServer, files, toolsGuide, video });
const temporary = await mkdtemp(join(tmpdir(), "zoonk-plugin-"));
const folder = join(temporary, "plugin");

try {
  await Promise.all(
    Object.entries(upload).map(async ([path, text]) => {
      await mkdir(dirname(join(folder, path)), { recursive: true });
      await writeFile(join(folder, path), text);
    }),
  );

  execFileSync("zip", ["-qr", "../plugin.zip", "."], { cwd: folder });
  await copyFile(join(temporary, "plugin.zip"), zip);
} finally {
  await rm(temporary, { recursive: true });
}

process.stdout.write(`${zip}\n`);
