import SwiftUI

extension GoalStop {
  var learnKind: LearnKind { kind.learnKind }

  /// A call goes by who the learner calls once that's written, as the Plan names it.
  var displayTitle: String {
    if title == nil, kind == .call, let characterName {
      return UnitCallName(characterName: characterName, scenarioTitle: nil).title
    }

    return Self.name(kind: kind, title: title, number: number, isEasier: easier == true)
  }

  /// A stop's own title, or the name its kind gives it, a mock's with its number.
  static func name(kind: Kind, title: String?, number: Int?, isEasier: Bool) -> String {
    if let title { return title }

    if isEasier { return easierRoundName }

    if kind == .mock, let number {
      return String(
        localized: "Mock exam \(number)", table: "Session",
        comment:
          "The name of a study step: one of the goal's mock exams, numbered in the order the learner gets them, like \"Mock exam 2\"."
      )
    }

    return kind.name
  }

  static var easierRoundName: String {
    String(
      localized: "Easier round", table: "Session",
      comment:
        "The name of a study step: a short review a learner asked for after saying their lessons are too hard."
    )
  }

  var questionCount: String? {
    guard let questions else { return nil }
    if kind == .mock { return MockLabels.questionCount(questions) }
    return String(
      localized: "\(questions) questions", table: "Session", locale: .appLanguage,
      comment: "[practice-count] The number of practice or fight questions outside an exam.")
  }

  /// The tile's one line, as main's `useStopLine`: how many questions, then what it's about.
  var tileLine: String? {
    guard kind != .mock, kind != .test else { return nil }
    let facts = [questionCount, summary].compactMap(\.self)
    return facts.isEmpty ? nil : facts.joinedFacts()
  }

  fileprivate var facts: [String] {
    guard kind == .mock || kind == .test else { return [] }

    return [
      questionCount ?? summary,
      fullPaper
        ? String(
          localized: "The real paper", table: "Session",
          comment:
            "On a mock exam, beside its number of questions: it has as many questions, the same parts and the same time as the real exam."
        ) : nil,
    ].compactMap(\.self)
  }
}

extension GoalStop.Kind {
  var learnKind: LearnKind {
    switch self {
    case .call: .conversation
    case .essay: .essay
    case .lesson: .lesson
    case .mistakes: .mistakes
    case .mock: .mock
    case .practice: .practice
    case .review: .review
    case .test: .test
    case .trickster: .challenge
    }
  }

  var name: String {
    switch self {
    case .trickster:
      String(
        localized: "The Trickster", table: "Today",
        comment: "A stage's fight, named by the character it's against")
    case .call, .essay, .lesson, .mistakes, .mock, .practice, .review, .test:
      learnKind.name
    }
  }
}

/// A stop's mark: its kind's, a check once it's done or known, an open ring once skipped, a spinner
/// while it's written.
private struct StopMark: View {
  let stop: GoalStop

  @ScaledMetric(relativeTo: .body) private var faceSize = 16.0

  var body: some View {
    mark.accessibilityRepresentation { EmptyView() }
  }

  @ViewBuilder
  private var mark: some View {
    switch stop.status {
    case .done:
      StatusMark(status: .done)
    case .known:
      Image(systemName: "checkmark")
        .fontWeight(.bold)
        .foregroundStyle(.mutedForeground)
    case .skipped:
      StatusMark(status: .skippedBlock)
    case .active, .later, .todo:
      if stop.wait == .writing {
        ProgressView()
          .controlSize(.mini)
      } else if stop.kind == .trickster {
        TricksterCharacter(faceOnly: true)
          .frame(width: faceSize, height: faceSize)
      } else {
        KindMark(kind: stop.learnKind)
      }
    }
  }
}

private struct StopValue: View {
  let stop: GoalStop
  let mission: Bool
  let isBusy: Bool

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  /// The mission mark's ink height at the note's size. Drawn to it, the symbol leaves out its side
  /// bearings, so its ink ends on the row's end edge, as the minutes do.
  @ScaledMetric(relativeTo: .footnote) private var missionHeight = 13.0

  var body: some View {
    let capHeight = TypeStyle.data.uiFont(dynamicTypeSize, legibility: legibility).capHeight

    HStack(spacing: 6) {
      if mission {
        Image(systemName: "checklist")
          .resizable()
          .scaledToFit()
          .frame(height: missionHeight)
          // Centered on the minutes' capitals, as a glyph in their line would be.
          .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }
          .foregroundStyle(.brain)
          .accessibilityRepresentation { EmptyView() }
      }
      if let minutes = stop.minutes {
        Text(studyDuration(minutes: minutes))
          .typeStyle(.data)
      } else if !mission && isBusy {
        Color.clear.frame(width: 16, height: 1)
      }
    }
    .foregroundStyle(.mutedForeground)
    .coveredBySpinner(isBusy, alignment: .trailing)
  }
}

extension GoalStop {
  /// `StopValue` as a row's value: a long task's minutes, or a mission's mark alone, which has no
  /// words.
  fileprivate func valuePart(mission: Bool) -> RowValuePart {
    if let minutes { return .text(Text(studyDuration(minutes: minutes))) }
    return mission ? .glyphs : .inferred
  }
}

/// What a long task holds, as chips: its questions, and that they're the real paper's.
struct StopFacts: View {
  let stop: GoalStop

  var body: some View {
    if !stop.facts.isEmpty {
      FlowLayout(spacing: 6) {
        ForEach(stop.facts, id: \.self) { fact in
          Text(verbatim: fact)
            .chip()
        }
      }
    }
  }
}

private struct StopFailure: View {
  var body: some View {
    FailureLine(
      message: LocalizedStringResource(
        "We couldn’t open this step. Try again.", table: "Today",
        comment: "Under a step of the day, or a mission, that didn't open")
    )
    .typeStyle(.note)
  }
}

extension GoalStop {
  fileprivate func spoken(mission: Bool) -> String {
    let state: String? =
      switch status {
      case .done:
        String(
          localized: ", done", table: "Today", comment: "Said after a finished block's title")
      case .known:
        String(
          localized: ", you already know it", table: "Session",
          comment: "Said after the title of a lesson a test found the learner already knows")
      case .skipped:
        String(
          localized: ", skipped", table: "Today",
          comment: "[block-status] Said after a skipped block's title")
      case .active, .later, .todo:
        if wait == .writing {
          String(
            localized: ", getting ready", table: "Session",
            comment: "Said after the title of a lesson that is being made ready")
        } else {
          nil
        }
      }

    let duration = isOver ? nil : minutes.map { studyDuration(minutes: $0) }

    let note =
      mission
      ? String(
        localized: "Counts toward a mission", table: "Today",
        comment: "A block that moves today's missions") : nil

    return [displayTitle + (state ?? ""), note, duration].compactMap(\.self).joinedFacts()
  }
}

/// Main's `StopRow`: one line per stop, its kind's mark, its title and a long task's minutes. A stop gone by
/// keeps its place with its mark and a quiet title. A row's content: whoever lists it puts it in a
/// button where it opens something.
struct StopRow: View {
  let stop: GoalStop
  /// Shown where a long task's minutes go, such as the stage a fight left to win ends.
  var detail: String?
  var mission = false
  var isBusy = false
  var failed = false

  var body: some View {
    RowLayout(valuePart: valuePart) {
      StopMark(stop: stop)
    } words: {
      let title = Text(withSigns: stop.displayTitle)

      title
        .layoutPart(.label, text: title)
        .typeStyle(.rowTitle)
        .foregroundStyle(stop.isOver ? Color.mutedForeground : Color(.foreground))

      if failed {
        StopFailure()
          .layoutPart(.note)
      }
    } value: {
      if let detail {
        Text(verbatim: detail)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      } else if !stop.isOver && (mission || stop.minutes != nil || isBusy) {
        StopValue(stop: stop, mission: mission, isBusy: isBusy)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        verbatim: [stop.spoken(mission: mission), detail].compactMap(\.self).joined(separator: ", ")
      ))
  }

  private var valuePart: RowValuePart {
    if let detail { return .text(Text(verbatim: detail)) }
    return stop.valuePart(mission: mission)
  }
}

/// The stop that comes next, as the list's highlighted tile: its title in bold, then one line on
/// what it teaches, or a long task's facts as chips.
struct StopTile: View {
  let stop: GoalStop
  var mission = false
  var isBusy = false
  var failed = false
  /// Off on the plan's reveal, as main's: the set's lessons are the screen, not what one says.
  var showsSummary = true

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .body) private var markWidth = MarkColumnMetrics.width

  private let style = TypeStyle.rowTitle.weight(.semibold)

  private var hasValue: Bool { mission || stop.minutes != nil || isBusy }

  var body: some View {
    let capHeight = style.uiFont(dynamicTypeSize, legibility: legibility).capHeight
    let value = StopValue(stop: stop, mission: mission, isBusy: isBusy)

    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
        StopMark(stop: stop)
          .markColumn()
          .layoutPart(.mark)
          .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }

        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Text(withSigns: stop.displayTitle)
            .layoutPart(.label, text: Text(withSigns: stop.displayTitle))
            .typeStyle(style)
            .wholeWords(stop.displayTitle, in: style)
            .foregroundStyle(Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)

          if !isStacked && hasValue {
            stop.valuePart(mission: mission).report(value)
              .capitalsLevel(.data, with: style)
              .fixedSize()
          }
        }
      }
      // The tile's row is its line, as Android's footer row: what sits under it runs past the
      // line's value, which stays level with the title's first line.
      .layoutRow(.listGroup)

      Group {
        footer(value: value)
      }
      .padding(.leading, markWidth + MarkColumnMetrics.gap)
    }
    .multilineTextAlignment(.leading)
    .fixedSize(horizontal: false, vertical: true)
    .padding(.vertical, 4)
    .frame(maxWidth: .infinity, alignment: .leading)
    .contentShape(.rect)
    .currentRow(keepsSeparators: true, fill: .surface3)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        verbatim: ([stop.spoken(mission: mission)] + stop.facts).joinedFacts())
    )
    .accessibilityHint(Text(verbatim: showsSummary ? stop.tileLine ?? "" : ""))
    .accessibilityValue(
      Text("Next", tableName: "Today", comment: "[schedule-label] The day's next block"))
  }

  /// Under the line, from where the title starts: the minutes once content stacks, then the one
  /// line on what it teaches, a long task's facts and a failed open.
  @ViewBuilder private func footer(value: StopValue) -> some View {
    if isStacked && hasValue {
      value
    }

    if showsSummary, let line = stop.tileLine {
      Text(verbatim: line)
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
    }

    StopFacts(stop: stop)

    if failed {
      StopFailure()
    }
  }
}

/// What the set after this one teaches, as the list's last, quiet row.
struct FollowingRow: View {
  let following: StudyNext.Following

  var body: some View {
    let lessons = Text(
      "\(following.lessons) lessons", tableName: "Session",
      comment: "How many lessons the next part of the plan holds")

    RowLayout(valuePart: .text(lessons)) {
      StatusMark(status: .todo)
    } words: {
      let title = Text(
        "Then: \(following.title)", tableName: "Session",
        comment:
          "Last row of a short list of lessons: what comes after them. The argument is a chapter's or a topic's title, like \"Then: Picking dividend payers\"."
      )

      title
        .layoutPart(.label, text: title)
        .typeStyle(.rowTitle)
        .foregroundStyle(.mutedForeground)
    } value: {
      lessons
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .combine)
  }
}
