import SwiftUI

extension EnterProblem {
  /// What a code's or an address's step says. A step with words of its own says those.
  var words: LocalizedStringResource {
    switch self {
    case .disposableEmail:
      LocalizedStringResource(
        "Temporary email addresses don’t work here. Use another email.", table: "Enter")
    case .failed: LocalizedStringResource("That didn’t work. Try again.", table: "Enter")
    case .gone: LocalizedStringResource("That code no longer works.", table: "Enter")
    case .invalidAddress: LocalizedStringResource("Write an email address.", table: "Enter")
    case .linkGone:
      LocalizedStringResource(
        "This link doesn’t open anything anymore. Ask the school.", table: "Enter")
    case .phoneNotReached:
      LocalizedStringResource(
        "We can’t send a code to that phone. Type your email.", table: "Enter")
    case .slowDown:
      LocalizedStringResource("Too many tries. Try again in a minute.", table: "Enter")
    case .tooMany:
      LocalizedStringResource("Too many tries today. Try again tomorrow.", table: "Enter")
    case .wrong: LocalizedStringResource("That code isn’t right. Try again.", table: "Enter")
    }
  }

  /// Whether typing a code again can help.
  var takesAnother: Bool { self != .gone && self != .tooMany && self != .linkGone }
}

/// A problem's line, in room that's there before it is, so nothing under it moves.
struct ProblemLine: View {
  let problem: EnterProblem?
  var words: LocalizedStringResource?

  var body: some View {
    ZStack(alignment: .topLeading) {
      Text(verbatim: " ").typeStyle(.note).hidden()

      if let problem {
        FailureLine(message: words ?? problem.words, reports: problem == .failed ? .line : nil)
      }
    }
  }
}
