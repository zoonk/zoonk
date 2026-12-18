import SwiftUI

/// Up next's line: the block's stops, the one shown large and how it stands. A stop from outside the
/// block joins them only as that stop. Each screen gives it its own room.
struct UpNextLine: View {
  let next: StudyNext
  /// Nil for what comes next.
  var stopKey: String?
  var state = StopsLine.NextState.ready
  var arrives = false

  var body: some View {
    let key = stopKey ?? next.nextKey
    let inBlock = Set(next.block.stops.map(\.key))
    let stops = next.stops.filter { $0.key == key || inBlock.contains($0.key) }
    let stop = stops.first { $0.key == key }
    let kind = stop?.learnKind.name
    let counted = next.block.stops.filter { $0.status != .skipped }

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
      Text(verbatim: stop?.displayTitle != kind ? kind ?? "" : ""))
  }
}

/// Main's `StopTile`: one stop as a screen's object, its kind's mark large on its hue. It stays as it
/// is while the stop is written, and turns to a warning when that failed.
struct StopTileMark: View {
  @Environment(\.windowHeight) private var windowHeight

  let kind: LearnKind
  var failed = false

  private var isShort: Bool { windowHeight > 0 && windowHeight < 36 * 16 }

  var body: some View {
    let side: CGFloat = isShort ? 64 : 96

    Group {
      if failed {
        Image(systemName: "exclamationmark.circle")
          .font(.system(size: side * 0.42, weight: .regular))
          .foregroundStyle(.warningText)
      } else if kind == .challenge {
        TricksterCharacter(faceOnly: true)
          .frame(width: side * 0.67, height: side * 0.67)
      } else {
        Image(systemName: kind.systemImage)
          .font(.system(size: side * 0.42, weight: .regular))
          .foregroundStyle(kind.color)
      }
    }
    .frame(width: side, height: side)
    .background(tint, in: .rect(cornerRadius: 18, style: .continuous))
    .accessibilityHidden(true)
  }

  /// The Trickster brings his own colors, so he stands on plain ground.
  private var tint: Color {
    if failed { return Color.warning.opacity(0.12) }
    return kind == .challenge ? .muted : kind.color.opacity(0.15)
  }
}

/// Main's `StopWords`: the next stop's mark and its title, then under it a ready stop's one line and
/// its size, or what holds it. Everything under the title takes the room under it, so a wait that
/// ends or a row that opens never moves the mark and the title.
struct UpNextWords: View {
  let stop: GoalStop
  /// What the stop goes by: a practice by what it's on, any other stop by its own name.
  var title: String?
  /// In place of the stop's own line, such as a write that failed.
  var line: String?
  /// In the stop's title's place, such as the words of a cap that holds it, with that cap's line.
  /// Held, its size would belong to a lesson the screen doesn't offer.
  var held: (title: String, line: String?)?
  var isReady = true
  var failed = false

  var body: some View {
    VStack(spacing: 24) {
      StopTileMark(kind: stop.learnKind, failed: failed)

      VStack(spacing: 12) {
        let shown = held?.title ?? title ?? stop.displayTitle

        Text(verbatim: shown)
          .typeStyle(.heroTitle)
          .wholeWords(shown, in: .heroTitle, alignment: .center)
          .accessibilityAddTraits(.isHeader)
          .accessibilityLabel(
            Text(verbatim: [shown, kindName].compactMap(\.self).joinedFacts()))

        if let held {
          if let line = held.line {
            lineText(line, style: .body)
          }
        } else {
          if let line = line ?? ownLine {
            lineText(line)
          }

          if let facts, isReady || stop.kind == .mock {
            Text(verbatim: facts)
              .typeStyle(.data)
              .foregroundStyle(.mutedForeground)
          }
        }
      }
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    // The list sized it short at accessibility sizes and cut the title to one line.
    .fixedSize(horizontal: false, vertical: true)
  }

  private func lineText(_ line: String, style: TypeStyle = .reading) -> some View {
    Text(verbatim: line)
      .typeStyle(style)
      .foregroundStyle(.mutedForeground)
  }

  /// The tile's kind, said where the title doesn't name it.
  private var kindName: String? {
    let name = stop.learnKind.name
    return name == (title ?? stop.displayTitle) ? nil : name
  }

  /// A lesson says what it teaches on the row that led here and on its first screen.
  private var ownLine: String? {
    guard isReady || stop.kind == .mock, stop.kind != .lesson else { return nil }
    return stop.summary
  }

  /// How long it takes and how many questions it asks, once they're known.
  private var facts: String? {
    let parts = [stop.minutes.map { studyDuration(minutes: $0) }, stop.questionCount]
      .compactMap(\.self)
    return parts.isEmpty ? nil : parts.joinedFacts()
  }
}

/// Up next's bar: the way back to the story it ends, then Start, or Continue once the stop began.
/// A call offers its practice beside Start; after a write that failed, Skip and Try again share one
/// row.
struct UpNextActions: View {
  @Environment(\.studySkip) private var skip

  let stop: GoalStop
  var back: (() -> Void)?
  var isBusy = false
  var failed = false
  /// The stop is being written: Start keeps its place, disabled, so nothing moves when it's ready.
  var isWaiting = false
  /// A call's practice in its place, and whether it's the start on its way.
  var instead: (isBusy: Bool, start: () -> Void)?
  let start: () -> Void

  private var isStarting: Bool { isBusy || instead?.isBusy == true }

  var body: some View {
    if let back, !(failed && skip != nil && instead == nil) {
      StepBackButton(
        label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen"),
        action: back
      )
      .disabled(isStarting)
    }

    if let instead {
      BusyButton(isBusy: instead.isBusy, action: instead.start) {
        Text(
          "Practice instead", tableName: "Session",
          comment:
            "A button beside Start on a unit's call: starts the unit's practice in the call's place."
        )
      }
      .buttonStyle(.outline)
      .disabled(isStarting || isWaiting)
    } else if failed, let skip {
      BusyButton(isBusy: skip.isRunning, action: skip.run) {
        Text(
          "Skip", tableName: "Today",
          comment: "Leaves out a long task, such as a mock exam, and goes on to the next lessons.")
      }
      .buttonStyle(.outline)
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
    .disabled(isWaiting || skip?.isRunning == true || instead?.isBusy == true)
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
