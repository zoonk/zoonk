/**
 * Workflow SDK `console.error` lines for conditions a run recovers from: `startOnce` catches the
 * conflict its `start()` step throws to join the run holding the token, and a run-ahead stop hands
 * the run to a delivery that decides from its log (one it can't replay fails the run).
 */
export const HANDLED_WORKFLOW_LOGS = [
  /^\[workflow-sdk\] Encountered FatalError while executing step, bubbling up to parent workflow\n[\s\S]*?\nHookConflictError: /u,
  /^\[workflow-sdk\] Run-ahead stopped: an event that could change the workflow landed below a speculative write/u,
];
