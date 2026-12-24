import SwiftUI

struct PracticeCloseButton: View {
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Label {
        Text("Leave", tableName: "Practice")
      } icon: {
        Image(systemName: "xmark")
      }
    }
    .leavesOnEscape()
  }
}

struct PracticeResultTitle: View {
  let title: LocalizedStringResource
  var detail: LocalizedStringResource?

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title).typeStyle(.heroTitle)
      if let detail {
        Text(detail).foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Readouts never say "+0".
struct PracticeResultNumbers: View {
  var correct: Int?
  var total: Int?
  var brainPower = 0
  var facts: [String] = []

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      // Main's `MomentReadouts`: the score and what it earned on one line, the same at every
      // task's end (B2's R1).
      FlowLayout(spacing: 32, alignment: .firstTextBaseline) {
        // With no total, a count alone: a duel stops once it's decided, so a total reads wrong.
        if let correct, total.map({ $0 > 0 }) ?? true {
          ScoreReadout(correct: correct, total: total)
        }

        if brainPower > 0 {
          EarnedBrainPower(points: brainPower)
        }
      }

      if !facts.isEmpty {
        FactSegments(facts).typeStyle(.data).foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

/// Main's `ScoreWords`: "3 of 4 right", its number in the readout's type.
private struct ScoreReadout: View {
  @Environment(\.self) private var environment
  let correct: Int
  let total: Int?

  var body: some View {
    let number = Text(correct, format: .number)
      .font(TypeStyle.readout.font(in: environment))
      .foregroundStyle(Color(.foreground))

    Group {
      if let total {
        Text(
          "\(number) of \(total) right", tableName: "Practice",
          comment: "A task's score: right answers, the first number shown large, out of all asked.")
      } else {
        Text(
          "\(number) right", tableName: "Practice",
          comment: "How many answers the learner got right in a fight, shown large.")
      }
    }
    .typeStyle(.note.weight(.medium))
    .foregroundStyle(.mutedForeground)
  }
}

/// Failures say so with a retry, never as stuck.
enum PracticeLoad<Value> {
  case failed(APIError)
  case loaded(Value)
  case loading
}

/// Opens another place instead of a screen with nothing to show, as main redirects. Only while it's
/// on screen, so a read that ends after the learner left never moves them.
struct PracticeRedirect: View {
  let open: () -> Void

  var body: some View {
    PageLoading()
      .onAppear(perform: open)
  }
}

/// Reports a read that failed on our side once it shows, as `.loads` does for a resource.
struct PracticeLoadFailureView: View {
  let error: APIError
  /// False inside a screen whose own main action stays, such as the notebook's list.
  var inBar = true
  /// Nil for a resource's failure, which `.loads` already reported.
  var reports: ShownFailure? = .page
  let retry: () -> Void

  var body: some View {
    if error == .notFound {
      NotFoundView()
    } else {
      PageLoadFailure(inBar: inBar) {
        Label {
          if error == .network {
            Text(
              "You’re offline", tableName: "Practice",
              comment: "Title when a practice screen can't load offline.")
          } else {
            Text(
              "This didn’t load", tableName: "Practice",
              comment: "Title when a practice screen can't load.")
          }
        } icon: {
          Image(systemName: error == .network ? "wifi.slash" : "exclamationmark.triangle")
        }
      } description: {
        Text(
          "Check your connection and try again.", tableName: "Practice",
          comment: "Description when a practice screen can't load.")
      } retry: {
        retry()
      }
      .reportsShownFailure(error == .unavailable ? reports : nil)
      .transformEnvironment(\.needsLatestApp) { needs in
        if error == .updateNeeded { needs = true }
      }
    }
  }
}
