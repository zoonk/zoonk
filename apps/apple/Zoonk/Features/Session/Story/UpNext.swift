import SwiftUI

/// Up next's line: the block's stops, the one shown large and how it stands. A stop from outside the
/// block joins them only as that stop. Each screen gives it its own room.
struct UpNextLine: View {
  let next: StudyNext
  var state = StopsLine.NextState.ready

  var body: some View {
    let key = next.nextKey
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
        comment: "[session-progress] How far the learner is in a few lessons and their practice")
    )
    .accessibilityValue(
      Text(verbatim: stop?.displayTitle != kind ? kind ?? "" : ""))
  }
}

/// Main's `StopTile`: one stop as a screen's object, its kind's mark large on its hue. While the stop
/// is written (`writing`), a ring fills around the time left, and the mark turns to a warning when that
/// failed.
struct StopTileMark: View {
  @Environment(\.windowHeight) private var windowHeight

  let kind: LearnKind
  var failed = false
  /// The wait for the stop and what it's called.
  var writing: (wait: GenerationWait, name: LocalizedStringResource)?

  private var isShort: Bool { isShortStage(windowHeight) }

  var body: some View {
    if let writing, !failed {
      WritingRing(kind: kind, wait: writing.wait, name: writing.name, isShort: isShort)
    } else {
      tile
    }
  }

  private var tile: some View {
    let side: CGFloat = isShort ? 64 : 96

    return Group {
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

/// Main's `WritingTile`: a stop being written, about how long is left inside a ring that fills as the
/// writing goes, and its mark for the last seconds. It stands on the tile's floor, so the tile that
/// replaces it stands where it did.
private struct WritingRing: View {
  let kind: LearnKind
  let wait: GenerationWait
  let name: LocalizedStringResource
  let isShort: Bool

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.layoutDirection) private var layoutDirection

  var body: some View {
    let side: CGFloat = isShort ? 64 : 88
    let mark = side * 0.36

    TimelineView(.periodic(from: .now, by: 1)) { context in
      let share = wait.shownShare(at: context.date)
      let left = waitTimeLeft(weights: wait.visiblePhases.map(\.seconds), share: share)

      ZStack {
        Circle().stroke(.surface3, lineWidth: 3)
        Circle()
          .trim(from: 0, to: share)
          .stroke(.success, style: StrokeStyle(lineWidth: 3, lineCap: .round))
          .rotationEffect(.degrees(-90))
          .scaleEffect(x: layoutDirection == .rightToLeft ? -1 : 1)
          .animation(reduceMotion ? nil : .easeOut(duration: 0.7), value: share)

        if let left {
          BigQuantity(left.duration, style: isShort ? .section : .readout)
            .lineLimit(1)
            .minimumScaleFactor(0.5)
            .padding(.horizontal, 8)
        } else if kind == .challenge {
          TricksterCharacter(faceOnly: true).frame(width: side * 0.55, height: side * 0.55)
        } else {
          Image(systemName: kind.systemImage)
            .font(.system(size: mark, weight: .regular))
            .foregroundStyle(kind.color)
        }
      }
      .padding(1.5)
      .frame(width: side, height: side)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(name))
      .accessibilityValue(
        left.map { Text(verbatim: $0.words) } ?? Text(share, format: .share()))
    }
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
  /// The wait for the stop while it's written, which its mark shows as a ring.
  var writing: (wait: GenerationWait, name: LocalizedStringResource)?

  var body: some View {
    let shown = title ?? stop.displayTitle

    if isReady, !failed, held == nil, writing == nil {
      UpNextCover(cover: stop.cover(title: title, line: line))
    } else {
      StopStageWords(
        kind: stop.learnKind, title: held?.title ?? shown,
        line: held == nil ? line ?? ownLine : nil, heldLine: held?.line,
        facts: held == nil && (isReady || stop.kind == .mock) ? facts : nil,
        leadsToRow: held == nil && stop.explainsReviews,
        namesKind: stop.learnKind.name != shown, failed: failed, writing: writing)
    }
  }

  /// A lesson says what it teaches on the row that led here and on its first screen.
  private var ownLine: String? {
    guard isReady || stop.kind == .mock, stop.kind != .lesson else { return nil }
    return stop.summary
  }

  /// How long it takes and how many questions it asks, once they're known.
  private var facts: String? {
    let parts = [
      stop.kind == .lesson ? nil : stop.minutes.map { studyDuration(minutes: $0) },
      stop.questionCount,
    ]
    .compactMap(\.self)
    return parts.isEmpty ? nil : parts.joinedFacts()
  }
}

/// Main's stage for one activity: its kind's mark, its title and what's under it. Up next draws a
/// stop with it, and a lesson's own page the lesson while nobody has written it.
struct StopStageWords: View {
  let kind: LearnKind
  let title: String
  var line: String?
  /// The line of a cap that took the title's place.
  var heldLine: String?
  var facts: String?
  /// A row to tap follows, whose own room is no part of the gap over it.
  var leadsToRow = false
  /// Says the mark's kind where the title doesn't.
  var namesKind = true
  var failed = false
  /// The wait while it's written, which its mark shows as a ring.
  var writing: (wait: GenerationWait, name: LocalizedStringResource)?

  var body: some View {
    CenteredStage {
      StopTileMark(kind: kind, failed: failed, writing: writing)
    } title: {
      Text(verbatim: title)
        .stageTitle(title, alignment: .center)
        .accessibilityAddTraits(.isHeader)
        .accessibilityLabel(
          Text(
            verbatim: [title, namesKind ? kind.name : nil].compactMap(\.self).joinedFacts()))
    } under: {
      if let heldLine {
        Text(verbatim: heldLine)
          .stageSmallLabel()
          .foregroundStyle(.mutedForeground)
          .balancedLines()
      }

      if let line {
        Text(verbatim: line)
          .stageLabel()
          .foregroundStyle(.mutedForeground)
          .balancedLines()
      }

      if let facts {
        let words = Text(verbatim: facts)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
          .padding(.bottom, leadsToRow ? 12 : 0)

        if line == nil, heldLine == nil {
          words.stageReadoutRoom()
        } else {
          words
        }
      }
    }
  }
}

/// Up next's bar: the way back to the story it ends, then Start, or Continue once the stop began.
/// After a write that failed, Skip and Try again share one row.
struct UpNextActions: View {
  @Environment(\.studySkip) private var skip

  let stop: GoalStop
  var back: (() -> Void)?
  var isBusy = false
  var failed = false
  /// The stop is being written: Start keeps its place, disabled, so nothing moves when it's ready.
  var isWaiting = false
  /// When these took the place of another button, whose late press must not land on them.
  var arrivedAt: ContinuousClock.Instant?
  let start: () -> Void

  var body: some View {
    if let back, !(failed && skip != nil) {
      StepBackButton(
        label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen"),
        action: back
      )
      .disabled(isBusy)
    }

    if failed, let skip {
      BusyButton(isBusy: skip.isRunning, action: { press(skip.run) }) {
        Text(
          "Skip", tableName: "Home",
          comment: "Leaves out a long task, such as a mock exam, and goes on to the next lessons.")
      }
      .buttonStyle(.outline)
      .disabled(isBusy)
    }

    BusyButton(isBusy: isBusy, action: { press(start) }) {
      if failed {
        Text(
          "Try again", tableName: "Session",
          comment: "Starts writing a lesson that didn't finish")
      } else if stop.kind == .trickster {
        Text("Fight", tableName: "Session", comment: "Starts a fight with the Trickster")
      } else if stop.status == .active {
        Text("Continue", tableName: "Session", comment: "Opens the session's next block")
      } else {
        Text(
          "Start", tableName: "Session",
          comment: "[start-button] Opens the session's next block, not begun yet")
      }
    }
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
    .disabled(isWaiting || skip?.isRunning == true)
  }

  private func press(_ action: () -> Void) {
    if !SecondTap.cameUnseen(at: arrivedAt) { action() }
  }
}

extension GoalStop {
  /// An instrument's Review is a set to play, which has no questions to explain, and an easier round
  /// isn't timed by what fades.
  var explainsReviews: Bool { kind == .review && questions != nil && easier != true }

  var lineStop: StopsLine.Stop {
    switch status {
    case .done: StopsLine.Stop(.done, kind: learnKind)
    case .known: StopsLine.Stop(.known, kind: learnKind)
    case .skipped: StopsLine.Stop(.skipped, kind: learnKind)
    case .active, .later, .todo: StopsLine.Stop(.later, kind: learnKind)
    }
  }
}

struct UpNextCover: View {
  let cover: StudyCover
  @ScaledMetric(relativeTo: .body) private var lineWidth = 320.0

  var body: some View {
    Stage(title: cover.title) {
      cover.art.tile(height: 176, rounded: true, side: 128)
        .frame(maxWidth: 256)
    } readouts: {
      Text(verbatim: cover.line)
        .stageLabel()
        .foregroundStyle(.mutedForeground)
        .balancedLines()
        .frame(maxWidth: lineWidth)
    }
  }
}
