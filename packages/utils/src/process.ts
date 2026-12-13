/**
 * Whether a process with this ID exists. Signal 0 only checks: `EPERM` means it exists but belongs to another
 * user, so only `ESRCH` (or an ID that isn't one) reads as gone. Reading `EPERM` as gone would let a lock,
 * queue or cleanup take over from a process that's still working.
 */
export function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && "code" in error && error.code === "EPERM";
  }
}
