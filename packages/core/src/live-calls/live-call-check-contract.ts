/**
 * What the call's owner found once an exchange was over. The app only does what it says: whether the
 * character leaves is never the app's to decide.
 */
export type LiveCallCheck = {
  /** Both sides said goodbye, so the app hangs up without another cue, unless the person spoke since. */
  goodbye: boolean;
  /**
   * The character is done with this call, whatever the person says next. `lastWords` is the cue that
   * has it say so, or null when what it just said was the end.
   */
  left?: { lastWords: string | null };
};
