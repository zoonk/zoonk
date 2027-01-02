import { type Reporter } from "@playwright/test/reporter";

/** What `reportRequestError` writes of a request the server couldn't answer. */
const FAILED_REQUEST = /Request failed: .*/gu;

/** A walk doesn't see a page fail when it never looks at it, so a run fails when its server failed a request. */
export default class FailedRequests implements Reporter {
  private said = "";

  onStdErr(chunk: Buffer | string): void {
    this.said += chunk.toString();
  }

  async onEnd(): Promise<{ status: "failed" } | undefined> {
    const failed = new Set(this.said.match(FAILED_REQUEST));

    if (failed.size === 0) {
      return undefined;
    }

    process.stderr.write(
      `\nThe server failed a request, and no test noticed. Its error is above. Fix the page, or a test's made-up rows that no real one looks like:\n${[...failed].join("\n")}\n`,
    );

    return { status: "failed" };
  }
}
