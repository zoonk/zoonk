import SwiftUI

extension GoalStop {
  var learnKind: LearnKind { kind.learnKind }

  var displayTitle: String { Self.name(kind: kind, title: title, number: number) }

  /// A stop's own title, or the name its kind gives it, a mock's with its number.
  static func name(kind: Kind, title: String?, number: Int?) -> String {
    if let title { return title }

    if kind == .mock, let number {
      return String(
        localized: "Mock exam \(number)", table: "Session",
        comment:
          "The name of a study step: one of the goal's mock exams, numbered in the order the learner gets them, like \"Mock exam 2\"."
      )
    }

    return kind.name
  }

  fileprivate var rowTitle: String {
    kind == .trickster ? [displayTitle, learnKind.name].joinedFacts() : displayTitle
  }

  fileprivate var questionCount: String? {
    questions.map {
      String(
        localized: "\($0) questions", table: "Session", locale: .appLanguage,
        comment: "[assessment-count] How many questions a mock exam, a test or a review asks")
    }
  }

  var tileLine: String? {
    summary ?? (kind == .mock || kind == .test ? nil : questionCount)
  }

  fileprivate var rowDetail: String? {
    guard kind == .review, summary == nil, let questionCount else { return tileLine }
    let scope = String(
      localized: "What you've studied", table: "AboutYou", comment: "About you row")
    return [scope, questionCount].joinedFacts()
  }

  fileprivate var facts: [String] {
    guard kind == .mock || kind == .test else { return [] }

    return [
      questionCount,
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
        comment: "A phase's challenge, named by the character it's against")
    case .call, .essay, .lesson, .mock, .practice, .review, .test:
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
  let isLocked: Bool
  let mission: Bool
  let isBusy: Bool

  var body: some View {
    HStack(spacing: 6) {
      if mission {
        Image(systemName: "checklist")
          .typeStyle(.note)
          .foregroundStyle(.brain)
          .accessibilityRepresentation { EmptyView() }
      }
      if isLocked {
        Image(systemName: "lock")
          .typeStyle(.note)
      } else if let minutes = stop.minutes {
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
        "We couldn't open this step. Try again.", table: "Today",
        comment: "Under a step of the day, or a mission, that didn't open")
    )
    .typeStyle(.note)
  }
}

extension GoalStop {
  fileprivate func spoken(isLocked: Bool, mission: Bool) -> String {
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
          localized: ", skipped", table: "Today", comment: "Said after a skipped block's title")
      case .active, .later, .todo:
        if isLocked {
          String(
            localized: ", locked until more free lessons come back", table: "Today",
            comment:
              "Said after the title of a lesson the learner can't start until more free lessons come back"
          )
        } else if wait == .writing {
          String(
            localized: ", getting ready", table: "Session",
            comment: "Said after the title of a lesson that is being made ready")
        } else {
          nil
        }
      }

    let duration = isOver || isLocked ? nil : minutes.map { studyDuration(minutes: $0) }

    let note =
      mission
      ? String(
        localized: "Counts toward a mission", table: "Today",
        comment: "A block that moves today's missions") : nil

    return [rowTitle + (state ?? ""), note, duration].compactMap(\.self).joinedFacts()
  }
}

/// Main's `StopRow`: one line per stop, its kind's mark, its title and a long task's minutes. A stop gone by
/// keeps its place with its mark and a quiet title. A row's content: whoever lists it puts it in a
/// button where it opens something.
struct StopRow: View {
  let stop: GoalStop
  /// The learner can't start it until more free lessons come back.
  var isLocked = false
  var mission = false
  var isBusy = false
  var failed = false

  var body: some View {
    RowLayout(
      valuePart: isLocked
        ? .glyphs : stop.minutes.map { .text(Text(studyDuration(minutes: $0))) } ?? .inferred
    ) {
      StopMark(stop: stop)
    } words: {
      let title = Text(verbatim: stop.rowTitle)

      title
        .layoutPart(.label, text: title)
        .typeStyle(.rowTitle)
        .foregroundStyle(stop.isOver || isLocked ? Color.mutedForeground : Color(.foreground))

      if failed {
        StopFailure()
          .layoutPart(.note)
      }
    } value: {
      if !stop.isOver && (mission || isLocked || stop.minutes != nil || isBusy) {
        StopValue(stop: stop, isLocked: isLocked, mission: mission, isBusy: isBusy)
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: stop.spoken(isLocked: isLocked, mission: mission)))
  }
}

/// The stop that comes next, as the list's highlighted tile: its title in bold, then one line on
/// what it teaches, or a long task's facts as chips.
struct StopTile: View {
  let stop: GoalStop
  var isLocked = false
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

  private var hasValue: Bool { mission || isLocked || stop.minutes != nil || isBusy }

  var body: some View {
    let capHeight = style.uiFont(dynamicTypeSize, legibility: legibility).capHeight
    let value = StopValue(stop: stop, isLocked: isLocked, mission: mission, isBusy: isBusy)

    VStack(alignment: .leading, spacing: 8) {
      HStack(alignment: .firstTextBaseline, spacing: MarkColumnMetrics.gap) {
        StopMark(stop: stop)
          .markColumn()
          .layoutPart(.mark)
          .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }

        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Text(verbatim: stop.rowTitle)
            .layoutPart(.label, text: Text(verbatim: stop.rowTitle))
            .typeStyle(style)
            .wholeWords(stop.rowTitle, in: style)
            .foregroundStyle(isLocked ? Color.mutedForeground : Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)

          if !isStacked && hasValue {
            valuePart.report(value)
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
        verbatim: ([stop.spoken(isLocked: isLocked, mission: mission)] + stop.facts).joinedFacts())
    )
    .accessibilityHint(Text(verbatim: showsSummary ? stop.rowDetail ?? "" : ""))
    .accessibilityValue(
      Text("Next", tableName: "Today", comment: "[schedule-label] The day's next block"))
  }

  private var valuePart: RowValuePart {
    isLocked ? .glyphs : stop.minutes.map { .text(Text(studyDuration(minutes: $0))) } ?? .inferred
  }

  /// Under the line, from where the title starts: the minutes once content stacks, then the one
  /// line on what it teaches, a long task's facts and a failed open.
  @ViewBuilder private func footer(value: StopValue) -> some View {
    if isStacked && hasValue {
      value
    }

    if showsSummary, let line = stop.rowDetail {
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
  let following: NextSet.Following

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
