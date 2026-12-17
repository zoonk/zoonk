/// Whether Start shows a guest that they need an account for another goal, nil until it's known.
public enum StartAccountGate {
  /// Follows the summary until Start shows the box, so the goal a guest makes here never turns it
  /// into the gate, while a guest who signs up from the gate gets the box.
  public static func shown(_ shown: Bool?, reading needsAccount: Bool?) -> Bool? {
    shown == false ? false : needsAccount
  }
}
