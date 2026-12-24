import SwiftUI

/// Why a code didn't let somebody in.
enum CodeProblem: Error {
  case failed
  /// It was right once: only a new one helps.
  case gone
  case tooMany
  case wrong

  init(_ error: any Error) {
    let refusal = error as? SchoolRefusal

    self =
      switch refusal?.reason {
      case "wrong": .wrong
      case "gone": .gone
      default: refusal?.isTooManyTries == true ? .tooMany : .failed
      }
  }

  var words: LocalizedStringResource {
    switch self {
    case .failed: LocalizedStringResource("That didn’t work. Try again.", table: "Enter")
    case .gone: LocalizedStringResource("That code no longer works.", table: "Enter")
    case .tooMany:
      LocalizedStringResource("Too many tries today. Try again tomorrow.", table: "Enter")
    case .wrong: LocalizedStringResource("That code isn’t right. Try again.", table: "Enter")
    }
  }

  /// Whether typing again can help.
  var takesAnother: Bool { self == .failed || self == .wrong }
}
