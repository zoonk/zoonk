/// Whether Start shows a guest that they need an account for another goal, nil until it's known.
public enum StartAccountGate {
  /// Settled once the summary is read, so the goal a guest makes here never turns Start into the
  /// gate; a guest who signs up from the gate gets the box.
  public static func shown(_ shown: Bool?, reading needsAccount: Bool?) -> Bool? {
    shown == nil || needsAccount == false ? needsAccount : shown
  }
}
