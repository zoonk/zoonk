import SwiftUI

/// Up next's line: the set's stops, the one shown large and how it stands. The day's review and a
/// dated mock join them only as that stop. Each screen gives it its own room.
struct UpNextLine: View {
  let next: NextSet
  /// Nil for what comes next.
  var stopKey: String?
  var state = StopsLine.NextState.ready
  var arrives = false

  var body: some View {
    let key = stopKey ?? next.nextKey
    let dated = next.datedMock.flatMap { $0.stop.key == key ? $0.stop : nil }
    let stops =
      (dated.map { [$0] } ?? []) + (next.review?.stop.key == key ? next.setStops : next.set.stops)
    let stop = stops.first { $0.key == key }
    let kind = stop?.learnKind.name
    let counted = next.set.stops.filter { $0.status != .skipped }

    StopsLine(
      stops: stops.map(\.lineStop), next: stops.firstIndex { $0.key == key }, state: state,
      runsOn: next.following != nil,
      label: Text(
        "\(counted.count(where: \.isOver)) of \(counted.count) done",
        tableName: "Session",
        comment: "[session-progress] How far the learner is in a few lessons and their practice"),
      arrives: arrives
    )
    .accessibilityValue(
      Text(verbatim: state != .locked && stop?.displayTitle != kind ? kind ?? "" : ""))
  }
}

struct UpNextWords: View {
  let stop: GoalStop
  /// In place of what the stop says of itself, such as what a review is.
  var line: String?
  /// In the stop's title's place, such as the words of a cap that holds it, with that cap's line.
  /// Held, the minutes would belong to a lesson the screen doesn't offer.
  var held: (title: String, line: String?)?
  var isReady = true

  var body: some View {
    if let held {
      StageStartWords(title: held.title, line: held.line)
    } else {
      VStack(alignment: .leading, spacing: 12) {
        StageStartWords(
          value: stop.minutes.map { Text(studyDuration(minutes: $0)) },
          title: stop.displayTitle,
          line: line ?? detail)

        if isReady, stop.kind != .mock { StopFacts(stop: stop) }
      }
    }
  }

  private var detail: String? {
    if stop.kind == .mock {
      let parts = [stop.questionCount, stop.summary].compactMap { $0 }
      return parts.isEmpty ? nil : parts.joinedFacts()
    }
    return isReady ? stop.tileLine : nil
  }
}

/// Up next's bar: the way back to the story it ends, then Start, or Continue once the stop began.
struct UpNextActions: View {
  let stop: GoalStop
  var back: (() -> Void)?
  var isBusy = false
  var failed = false
  let start: () -> Void

  var body: some View {
    if let back {
      StepBackButton(
        label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen"),
        action: back
      )
      .disabled(isBusy)
    }

    BusyButton(isBusy: isBusy, action: start) {
      if failed {
        Text(
          "Try again", tableName: "Session",
          comment: "Starts writing a lesson that didn't finish")
      } else if stop.status == .active {
        Text("Continue", tableName: "Session", comment: "Opens the session's next block")
      } else {
        Text(
          "Start", tableName: "Session",
          comment: "[start-button] Opens the session's next block, not begun yet")
      }
    }
    .buttonStyle(.mainAction)
  }
}

extension GoalStop {
  var lineStop: StopsLine.Stop {
    switch status {
    case .done: StopsLine.Stop(.done, kind: learnKind)
    case .known: StopsLine.Stop(.known, kind: learnKind)
    case .skipped: StopsLine.Stop(.skipped, kind: learnKind)
    case .active, .later, .todo: StopsLine.Stop(.later, kind: learnKind)
    }
  }
}
