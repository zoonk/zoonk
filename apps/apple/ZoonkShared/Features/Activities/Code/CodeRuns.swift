import SwiftUI

enum CodeRunPhase: String, Sendable {
  case starting, compiling, running
}

enum CodeRunOutcome: Equatable, Sendable {
  case finished(CodeProgramRun)
  case refused(HelpLimit)
  case offline
  case unavailable
  /// We took the run but failed before its result, so it may have run.
  case unanswered
  case tooLong

  /// Our servers' answer to the request. Anything else may have run and spent the learner's
  /// allowance, so the same program runs again under the same request, which the server answers
  /// with that run's result.
  var answersRequest: Bool {
    switch self {
    case .offline, .unanswered: false
    case .finished, .refused, .unavailable, .tooLong: true
    }
  }
}

/// The request each run on our servers goes under: a new one for each program and input, kept
/// until our servers answer it, so a request sent again never replays a run on other input.
struct CodeRunRequests {
  private var unanswered: (source: EditorSource, id: String)?

  mutating func id(for code: String, input: [String] = []) -> String {
    let source = EditorSource(code, input: input)

    if let unanswered, unanswered.source == source {
      return unanswered.id
    }

    let id = UUID().uuidString.lowercased()
    unanswered = (source, id)
    return id
  }

  /// Nil when nothing waited for the outcome, which leaves the request open as well.
  mutating func end(after outcome: CodeRunOutcome?) {
    if outcome?.answersRequest == true {
      unanswered = nil
    }
  }
}

struct CodeRuns: Sendable {
  struct Request: Sendable {
    let code: String
    /// The lines the program reads, in order.
    var input: [String] = []
    let language: String
    /// The same for a run sent again, so the server runs and spends it once.
    let id: String
    let phase: @MainActor @Sendable (CodeRunPhase) -> Void
    /// False once nothing waits for the run, so a run still going stops being asked about.
    let keepWaiting: @MainActor @Sendable () -> Bool
  }

  /// Nil once the session it was sent for has ended.
  let run: @MainActor @Sendable (Request) async -> CodeRunOutcome?

  static let unavailable = CodeRuns { _ in .unavailable }
}

extension EnvironmentValues {
  @Entry var codeRuns: CodeRuns = .unavailable
}
