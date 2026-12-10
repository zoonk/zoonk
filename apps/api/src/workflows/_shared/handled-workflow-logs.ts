/**
 * Workflow SDK `console.error` lines for outcomes a run handles or reports on its own: a step's
 * error goes back to its workflow, which may catch it (as `startOnce` does), and a run that fails
 * or can't replay its log reaches `onRunFailed`, which reports it once.
 */
export const HANDLED_WORKFLOW_LOGS = [
  /^\[workflow-sdk\] Encountered FatalError while executing step, bubbling up to parent workflow/u,
  /^\[workflow-sdk\] Max retries reached, bubbling error to parent workflow/u,
  /^\[workflow-sdk\] Error while running workflow/u,
  /^\[workflow-sdk\] Run-ahead stopped: an event that could change the workflow landed below a speculative write/u,
];
