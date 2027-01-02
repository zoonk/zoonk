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
  /// The title says what failed, so VoiceOver reads it out as it shows.
  var isAlert = false

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      Text(title).typeStyle(.heroTitle)
        .announcesAlert(isAlert ? String(localized: title) : nil)
      if let detail {
        Text(detail).foregroundStyle(.mutedForeground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct PracticeResultNumbers: View {
  let correct: Int?
  let total: Int
  let facts: [String]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if let correct, total > 0 {
        ScoreReadout(correct: correct, total: total)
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
  let total: Int

  var body: some View {
    let number = Text(correct, format: .number)
      .font(TypeStyle.readout.font(in: environment))
      .foregroundStyle(Color(.foreground))

    Text(
      "\(number) of \(total) right", tableName: "Practice",
      comment: "A task's score: right answers, the first number shown large, out of all asked."
    )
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
