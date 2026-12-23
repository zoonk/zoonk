import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { loginCommand } from "./api-origin.ts";
import { type LoginPlace, type StoredLogin, changeLogin, saveLogin } from "./credentials.ts";
import { CliError } from "./errors.ts";
import { type DeviceCode, exchangeDeviceCode, requestDeviceCode, revokeLogin } from "./oauth.ts";
import { type Program } from "./program.ts";

/** RFC 8628 section 3.5: each slow_down adds 5 seconds to the polling interval. */
const SLOW_DOWN_SECONDS = 5;

type Opener = { args: string[]; command: string };

function browserOpener(url: string): Opener | null {
  if (process.env.SSH_CONNECTION || process.env.SSH_TTY) {
    return null;
  }

  if (process.platform === "darwin") {
    return { args: [url], command: "open" };
  }

  if (process.platform === "linux" && (process.env.DISPLAY || process.env.WAYLAND_DISPLAY)) {
    return { args: [url], command: "xdg-open" };
  }

  if (process.platform === "win32") {
    return { args: ["url.dll,FileProtocolHandler", url], command: "rundll32" };
  }

  return null;
}

function openBrowser(url: string) {
  const opener = browserOpener(url);

  if (!opener) {
    return;
  }

  const child = spawn(opener.command, opener.args, { detached: true, stdio: "ignore" });
  child.on("error", () => null);
  child.unref();
}

async function waitForApproval({
  deadline,
  deviceCode,
  intervalSeconds,
  origin,
  program,
}: {
  deadline: number;
  deviceCode: string;
  intervalSeconds: number;
  origin: string;
  program: Program;
}): Promise<StoredLogin> {
  await delay(intervalSeconds * 1000);

  if (Date.now() > deadline) {
    throw new CliError(`The code expired. Run \`${loginCommand(origin, program)}\` again.`);
  }

  const result = await exchangeDeviceCode({ deviceCode, origin, program });

  if (result.ok) {
    return result.login;
  }

  switch (result.error) {
    case "authorization_pending":
      return waitForApproval({ deadline, deviceCode, intervalSeconds, origin, program });
    // Better Auth's rate limiter answers 429 rather than slow_down.
    case "HTTP 429":
    case "slow_down":
      return waitForApproval({
        deadline,
        deviceCode,
        intervalSeconds: intervalSeconds + SLOW_DOWN_SECONDS,
        origin,
        program,
      });
    case "expired_token":
      throw new CliError(`The code expired. Run \`${loginCommand(origin, program)}\` again.`);
    case "access_denied":
      throw new CliError(
        `The login was denied in the browser. ${program.deniedHint}` +
          `To try again, run \`${loginCommand(origin, program)}\`.`,
      );
    default:
      throw new CliError(`The login failed (${result.error}).`);
  }
}

function showCode(code: DeviceCode) {
  process.stderr.write(
    [
      `Open ${code.verificationUri} and enter the code ${code.userCode}`,
      code.verificationUriComplete && `(or open ${code.verificationUriComplete})`,
      "Waiting for approval…",
      "",
    ]
      .filter((line) => typeof line === "string")
      .join("\n"),
  );
}

export async function logIn({ file, origin, program }: LoginPlace) {
  const code = await requestDeviceCode(origin, program);

  showCode(code);
  openBrowser(code.verificationUriComplete ?? code.verificationUri);

  const login = await waitForApproval({
    deadline: Date.now() + code.expiresInSeconds * 1000,
    deviceCode: code.deviceCode,
    intervalSeconds: code.intervalSeconds,
    origin,
    program,
  });

  await saveLogin({ file, login, origin });
  process.stderr.write(`Logged in to ${origin}.\n`);
}

/** Revokes under the file's lock: revoking a token another command just rotated ends every login. */
export async function logOut({ file, origin, program }: LoginPlace) {
  const revocation = await changeLogin({
    change: async (stored) => {
      if (!stored) {
        return { result: null };
      }

      // Revoking a token the server already rotated would end every CLI login of that person.
      if (stored.maybeRotatedAt !== undefined) {
        return { result: "unconfirmed" as const, save: null };
      }

      return {
        result: await revokeLogin({ origin, program, refreshToken: stored.refreshToken }),
        save: null,
      };
    },
    file,
    origin,
  });

  if (revocation === null) {
    process.stderr.write(`Not logged in to ${origin}, so there was nothing to log out of.\n`);
    return;
  }

  if (revocation === "unconfirmed") {
    throw new CliError(
      `Logged out on this machine, but ${origin} didn't confirm it revoked the login. ${
        program.access === "staff"
          ? "You can revoke it on Admin's CLI logins page."
          : "You can end it in your company's settings, under Your AI tools."
      }`,
    );
  }

  const alreadyRevoked = revocation === "alreadyRevoked" ? " The login was already revoked." : "";
  process.stderr.write(`Logged out of ${origin}.${alreadyRevoked}\n`);
}
