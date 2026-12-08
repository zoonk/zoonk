import SwiftUI

/// What the learner opened or closed in the day's session. Kept by the screen above its panes, so
/// folding or unfolding keeps it.
struct TodayDisclosures {
  var planChange = false
  var showsDone = false
  var showsMore = false
  var limit = false
  var missions = false
  var week = false
  /// What a status row's sheet opens over Today, once the sheet is gone.
  var afterSheet: TodayAfterSheet?
}

enum TodayAfterSheet {
  case mission(StudyMission)
  case open(AppRoute)
  case subscribe
}

struct TodaySessionSection: View {
  /// Where VoiceOver lands once a skip or a put-back moves a row: the fold now holding it, or the
  /// restored row's "…".
  private enum SkipFocus: Hashable {
    case doneFold
    case options(position: Int)
  }

  private struct PendingSkip: Equatable {
    let position: Int
    let skipped: Bool
  }

  @Environment(AppRouter.self) private var router
  @AccessibilityFocusState private var skipFocus: SkipFocus?
  @State private var pendingSkip: PendingSkip?

  let view: TodayView
  let busy: TodayDayView.Tap?
  let failed: TodayDayView.Tap?
  let writingStalled: Bool
  @Binding var disclosures: TodayDisclosures
  let open: (StudyBlock, Bool) -> Void
  let prepare: () -> Void
  let setSkipped: (StudyBlock) -> Void

  static let moreFold = "TodaySessionSection.moreFold"

  /// Done blocks shown before folding them into one row.
  private let doneRows = 1

  private var session: StudyDay { view.session }

  var body: some View {
    let status = TodayDayStatus(view: view, writingStalled: writingStalled)

    Section {
      queue

      if let status {
        status
      }
    }
    // Main's status line closes the day's list with a hairline, and opens a day with no list.
    .sectionSeparator(
      status == nil ? .hidden : .visible, edges: session.blocks.isEmpty ? .all : .bottom
    )
    .onChange(of: skippedPositions) { _, skipped in
      guard let pending = pendingSkip, skipped.contains(pending.position) == pending.skipped
      else { return }

      pendingSkip = nil
      skipFocus = pending.skipped ? .doneFold : .options(position: pending.position)
    }
    .onChange(of: failed) { _, failure in
      if let pendingSkip, failure == .skip(pendingSkip.position) {
        self.pendingSkip = nil
      }
    }
  }

  private var skippedPositions: [Int] {
    session.blocks.filter { $0.status == .skipped }.map(\.position)
  }

  @ViewBuilder
  private var queue: some View {
    let next = session.nextBlock
    let done = session.blocks.filter(\.isFinished)
    let (before, upcoming) = session.queue(next: next)
    let foldsDone = done.count > doneRows || done.contains { $0.skip == .putBack }
    let coming = session.comingLessons
    let upcomingCount = upcoming.count + (coming == nil ? 0 : 1)
    let foldedShown = StudyDay.shownUpcomingRows(upcomingCount)
    let shownUpcoming = disclosures.showsMore ? upcomingCount : foldedShown

    if foldsDone {
      DayFoldRow(
        isOpen: $disclosures.showsDone, isDone: true, count: done.count,
        skipped: done.filter { $0.status == .skipped }.count
      )
      // Main's fold row sits above the list, with no hairline between it and the rows it opens.
      .listRowSeparator(.hidden, edges: .bottom)
      .accessibilityFocused($skipFocus, equals: .doneFold)
    }

    if !foldsDone || disclosures.showsDone {
      ForEach(done, id: \.position) { block in
        doneRow(block)
      }
    }

    ForEach(before, id: \.position) { block in
      blockButton(block, isNext: false)
    }

    if let next {
      // The next block grows: its title a size up, what it settles in a narrow goal's question,
      // then its subject and its test on a line of their own.
      UnderBlockTitle(spacing: 10) {
        blockButton(next, isNext: true)
          .contentShape(.rect)

        // A tap on the sentence opens the lesson, as main's lets it through to the row's target;
        // VoiceOver still reads it as its own line after the row.
        NextConnection(block: next, view: view)
          .contentShape(.rect)
          .onTapGesture {
            if opens(next), busy == nil || busy == .block(next.position) {
              open(next, false)
            }
          }

        NextBlockLine(block: next, view: view) { chapterID in
          router.open(.testOut(chapterId: chapterID))
        }
      }
      // A list row with a default-style button sends a tap anywhere in it to one of its buttons,
      // which opened the test from the lesson's title; borderless, each answers only its own area.
      .buttonStyle(.borderless)
      .currentRow()
    }

    ForEach(Array(upcoming.prefix(shownUpcoming)), id: \.position) { block in
      if next == nil {
        rowWithOptions(block) {
          BlockRow(block: block, view: view, isNext: false, tagsExtra: true)
        }
      } else {
        blockButton(block, isNext: false)
      }
    }

    if let coming, upcoming.count < shownUpcoming {
      ComingLessonsRow(
        session: session, coming: coming.asked(writingStalled: writingStalled),
        isBusy: busy == .prepare, failed: failed == .prepare, prepare: prepare
      )
      .disabled(busy != nil && busy != .prepare)
    }

    if upcomingCount > foldedShown {
      DayFoldRow(
        isOpen: $disclosures.showsMore, isDone: false, count: upcomingCount - foldedShown,
        more: StudyDay.moreLabel(
          hidden: Array(upcoming.dropFirst(foldedShown)), lessonsAhead: coming != nil)
      )
      .id(Self.moreFold)
    }
  }

  /// A block still to do opens from its row, in whatever order the learner likes; one waiting for
  /// earlier work or mock supply stays closed.
  @ViewBuilder
  private func blockButton(_ block: StudyBlock, isNext: Bool) -> some View {
    let row = BlockRow(
      block: block, view: view, isNext: isNext, tagsExtra: true,
      isBusy: busy == .block(block.position), failed: failed == .block(block.position))

    rowWithOptions(block) {
      if opens(block) {
        Button {
          open(block, false)
        } label: {
          row.contentShape(.rect)
        }
        .tint(.primary)
        .disabled(busy != nil && busy != .block(block.position))
        .accessibilityBusy(busy == .block(block.position))
      } else {
        row
      }
    }
  }

  private func opens(_ block: StudyBlock) -> Bool {
    block.screen != .unknown && block.waitReason == nil && !block.preparing
      && !view.cappedPositions.contains(block.position)
  }

  private func rowWithOptions<Row: View>(_ block: StudyBlock, @ViewBuilder row: () -> Row)
    -> some View
  {
    VStack(alignment: .blockTitle, spacing: 2) {
      HStack(spacing: 6) {
        row()

        if let skip = block.skip {
          rowMenu(block) {
            StudySkipButton(noun: StudySkipNoun(block), putBack: skip == .putBack) {
              pendingSkip = PendingSkip(position: block.position, skipped: skip == .offer)
              setSkipped(block)
            }
          }
          .accessibilityFocused($skipFocus, equals: .options(position: block.position))
        } else if block.checkpoint?.mock == true, block.status == .pending,
          let itemId = block.planItemId
        {
          rowMenu(block) {
            MockScheduleLink(planItemId: itemId, today: session.localDate)
          }
        } else if !block.isFinished {
          Color.clear.frame(width: 44).accessibilityHidden(true)
        }
      }

      if failed == .skip(block.position) {
        FailureLine(message: TodayMainAction.saveFailure)
          .typeStyle(.note)
      }
    }
    .buttonStyle(.borderless)
  }

  /// Main's row "…": the glyph ends on the row's trailing edge, and its 44pt target reaches into
  /// the row's padding instead of setting the row's height.
  private func rowMenu<Actions: View>(_ block: StudyBlock, @ViewBuilder actions: () -> Actions)
    -> some View
  {
    Menu(content: actions) {
      Image(systemName: "ellipsis")
        .foregroundStyle(.mutedForeground)
        .layoutPart(.end, words: false)
        .frame(width: 44, height: 44, alignment: .trailing)
        .contentShape(.rect)
        .padding(.vertical, -12)
    }
    .accessibilityLabel(studyBlockOptionsLabel(block))
    .disabled(busy != nil)
  }

  @ViewBuilder
  private func doneRow(_ block: StudyBlock) -> some View {
    let row = BlockRow(block: block, view: view, isNext: false, tagsExtra: true)

    rowWithOptions(block) {
      if let route = reopen(block) {
        Button {
          router.open(route)
        } label: {
          row.contentShape(.rect)
        }
        .tint(.primary)
        .disabled(busy != nil)
      } else {
        row
      }
    }
  }

  private func reopen(_ block: StudyBlock) -> AppRoute? {
    if block.status == .completed, let sessionId = session.id,
      let review = MindMapReview(block: block, goalId: view.goal.id, sessionId: sessionId)
    {
      return .mindMapReview(review)
    }

    return block.lessonToReopen.map { .lesson(lessonId: $0) }
  }

}

/// The day's one main action: start or continue the session, get its lessons, its summary, or the
/// Plan once the goal's date passed.
struct TodaySessionAction: View {
  @Environment(AppRouter.self) private var router

  let view: TodayView
  let busy: TodayDayView.Tap?
  let failed: TodayDayView.Tap?
  let writingStalled: Bool
  let open: (StudyBlock, Bool) -> Void
  let prepare: () -> Void
  /// Adds the plan's next lessons once the day has nothing of its own left to start.
  let keepLearning: () -> Void
  /// After an exam's date: studies the lessons left after the exam.
  let keepStudying: () -> Void
  /// After an exam's date, once confirmed.
  let archive: () -> Void
  private var session: StudyDay { view.session }

  /// Whether the day has one, so a place that holds it can leave itself out.
  static func offers(_ view: TodayView, writingStalled: Bool) -> Bool {
    if view.isPastDate {
      return true
    }

    if !view.upNextLessons.isEmpty {
      return true
    }

    switch view.shownState(writingStalled: writingStalled) {
    case .underway: return view.session.nextBlock != nil
    case .done: return true
    // A started day asks from its list's row for the lessons to come.
    case .prepare: return view.session.blocks.isEmpty
    case .ahead, .rest: return view.session.extraTime.available
    case .waiting, .unrecognized: return false
    }
  }

  private var asksAfterExam: Bool { view.isPastDate && view.goal.kind == .exam }

  var body: some View {
    if asksAfterExam {
      examOver
    } else {
      let action = action

      action
        .disabled(busy != nil && action?.isBusy != true)
    }
  }

  private var examOver: some View {
    ExamOverButtons(
      pressed: busy == .archive ? .archive : busy == .keepStudying ? .keepStudying : nil,
      archive: archive, keepStudying: keepStudying)
  }

  /// What failed, for the bottom bar's line: in the bar the button can't say it under itself.
  var failure: LocalizedStringResource? {
    if failed == .archive || failed == .keepStudying {
      return TodayMainAction.saveFailure
    }

    return action.flatMap { $0.failed ? $0.failure : nil }
  }

  /// Main's `useContinueLabel`: Continue names a unit's call by who the learner calls, so the
  /// button says what happens next.
  private static func continueKind(_ next: StudyBlock, started: Bool) -> TodayMainAction.Kind {
    if let unitCall = next.challenge?.unitCall, next.checkpoint?.unitCall?.characterName != nil {
      return .call(unitCall.title)
    }

    return started ? .continueSession : .startSession
  }

  private var action: TodayMainAction? {
    let state = view.shownState(writingStalled: writingStalled)

    if view.isPastDate {
      return TodayMainAction(kind: .seePlan, isBusy: false, failed: false) {
        router.select(.plan)
      }
    }

    if !view.upNextLessons.isEmpty, session.nextBlock == nil {
      return TodayMainAction(
        kind: .keepLearning, isBusy: busy == .keepLearning,
        failed: failed == .keepLearning || failed == .upNextLesson, action: keepLearning)
    }

    switch state {
    case .underway:
      guard let next = session.nextBlock else {
        return nil
      }

      return TodayMainAction(
        kind: Self.continueKind(next, started: session.isStarted), isBusy: busy == .main,
        failed: failed == .main
      ) {
        open(next, true)
      }
    // A finished day stays done while its extras play.
    case .done:
      if let next = session.nextBlock {
        return TodayMainAction(
          kind: Self.continueKind(next, started: true), isBusy: busy == .main,
          failed: failed == .main
        ) {
          open(next, true)
        }
      }

      guard let sessionID = session.id else {
        return nil
      }

      return TodayMainAction(kind: .summary, isBusy: false, failed: false) {
        router.open(.sessionSummary(sessionId: sessionID))
      }
    case .prepare:
      guard session.blocks.isEmpty else {
        return nil
      }

      return TodayMainAction(
        kind: .prepareLessons, isBusy: busy == .prepare, failed: failed == .prepare,
        action: prepare)
    // With nothing new on the list, practice is the day's one action; once the day is done it's
    // only an extra, so it stays in the page.
    case .ahead, .rest:
      guard session.extraTime.available else {
        return nil
      }

      return TodayMainAction(
        kind: session.extraTime.maps.map { .reviewMaps(count: $0) }
          ?? .practice(minutes: session.extraTime.minutes),
        isBusy: busy == .keepLearning,
        failed: failed == .keepLearning, action: keepLearning)
    case .waiting, .unrecognized:
      return nil
    }
  }
}

struct TodayMainAction: View {
  enum Kind {
    /// "Call Ana": the next block is a unit's call.
    case call(String)
    case continueSession
    case keepLearning
    case practice(minutes: Int)
    case prepareLessons
    case reviewMaps(count: Int)
    case seePlan
    case startSession
    case summary
  }

  let kind: Kind
  let isBusy: Bool
  let failed: Bool
  let action: () -> Void

  init(kind: Kind, isBusy: Bool, failed: Bool, action: @escaping () -> Void) {
    self.kind = kind
    self.isBusy = isBusy
    self.failed = failed
    self.action = action
  }

  var body: some View {
    BusyButton(isBusy: isBusy, icon: icon, action: action) {
      title
    }
    .buttonStyle(.mainAction)
  }

  static let saveFailure = LocalizedStringResource(
    "That didn't save. Try again.", table: "Today", comment: "A change couldn't be saved")

  var failure: LocalizedStringResource {
    switch kind {
    case .prepareLessons, .practice, .reviewMaps:
      Self.saveFailure
    case .keepLearning:
      LocalizedStringResource(
        "We couldn't open your next lessons. Try again.", table: "Today",
        comment: "Adding the plan's next lessons to the day failed")
    case .call, .continueSession, .seePlan, .startSession, .summary:
      LocalizedStringResource(
        "We couldn't open the next step. Try again.", table: "Today",
        comment: "Opening the day's next step failed")
    }
  }

  private var title: Text {
    switch kind {
    case .call(let name):
      Text(verbatim: name)
    case .continueSession:
      Text("Continue", tableName: "Today", comment: "Continues today's session")
    case .keepLearning:
      Text("Keep learning", tableName: "Today")
    case .practice(let minutes):
      Text(
        "Practice \(minutes) min", tableName: "Today",
        comment: "Adds practice on a day with nothing new; the number is minutes")
    case .prepareLessons:
      Text(
        "Get lessons", tableName: "Today",
        comment: "Asks for the day's lessons, which aren't written yet")
    case .reviewMaps(let count):
      Text(MindMapReviewCopy.offer(count))
    case .seePlan:
      Text("See plan", tableName: "Today", comment: "Opens the Plan")
    case .startSession:
      Text("Start", tableName: "Today", comment: "[start-button] Starts today's session")
    case .summary:
      Text("See summary", tableName: "Today", comment: "Opens today's summary")
    }
  }

  private var icon: ActionIcon? {
    if case .reviewMaps = kind { return .mindMap }
    return nil
  }
}

/// What opens main's `TodaySession` before its queue: why the day is as it is, then its meter.
struct TodayDayLead: View {
  let view: TodayView
  let writingStalled: Bool

  private var session: StudyDay { view.session }

  var isEmpty: Bool { !session.showsDayProgress }

  var body: some View {
    if session.showsDayProgress {
      DayProgressRow(view: view, writingStalled: writingStalled)
    }
  }
}

extension TodayView {
  /// The day is shorter to keep time for a mock exam on this day, like "May 5".
  var mockDay: String? {
    guard let funding = mockFunding, session.state != .done, session.state != .rest else {
      return nil
    }

    return PlanDate.text(funding.mockDate, today: session.localDate)
  }
}

extension HorizontalAlignment {
  private enum BlockTitle: AlignmentID {
    static func defaultValue(in context: ViewDimensions) -> CGFloat { context[.leading] }
  }

  /// Where a `BlockRow`'s words start after its mark, for a line under them.
  fileprivate static let blockTitle = HorizontalAlignment(BlockTitle.self)
}

/// Main's `BlockRow`: one line per block, its kind's mark, its title with why it's back or a
/// draft waiting in it, and its minutes, or a lock where it can't start today. The next block's
/// title is a size up. A finished row shows no minutes: they were the plan's estimate, not time
/// studied.
struct BlockRow: View {
  @Environment(TodayStore.self) private var today
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  let block: StudyBlock
  let view: TodayView?
  let isNext: Bool
  /// Today's list tags work past the day's own, which never counts toward it.
  var tagsExtra = false
  var isBusy = false
  var failed = false

  var body: some View {
    let title = BlockRowTitle(
      words: block.displayTitle, aside: block.unitCallSituation, marks: titleMarks)
    let titleStyle: TypeStyle = isNext ? .nextBlockTitle : .rowTitle

    // The next row is a title, its sentence and its chip line, so its mark keeps to the title's
    // first line when the title wraps, as main's does (craft E5).
    RowLayout(
      alignment: failed || isNext ? .firstTextBaseline : .center,
      valuePart: isLocked ? .glyphs : .text(Text(studyDuration(minutes: block.estimatedMinutes)))
    ) {
      if isNext {
        let capHeight = titleStyle.uiFont(dynamicTypeSize, legibility: legibility).capHeight
        mark.alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }
      } else {
        mark
      }
    } words: {
      VStack(alignment: .leading, spacing: 2) {
        title
          .typeStyle(titleStyle)
          .wholeWords(block.displayTitle, in: titleStyle, trailingWidth: title.trailingWidth)
          .foregroundStyle(block.isFinished || isLocked ? .mutedForeground : .primary)

        if failed {
          FailureLine(
            message: LocalizedStringResource(
              "We couldn't open this step. Try again.", table: "Today",
              comment: "Under a step of the day, or a mission, that didn't open")
          )
          .typeStyle(.note)
        }
      }
      .alignmentGuide(.blockTitle) { $0[.leading] }
    } value: {
      trailing
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        verbatim: [block.displayTitle, block.unitCallSituation].compactMap(\.self).joinedFacts()
          + spokenState)
    )
    .accessibilityHint(block.remedialLine.map { Text($0) } ?? Text(verbatim: ""))
    .accessibilityValue(
      isNext
        ? Text("Next", tableName: "Today", comment: "[schedule-label] The day's next block")
        : Text(verbatim: ""))
  }

  private var titleMarks: [String] {
    [block.remedialLine == nil ? nil : "repeat", block.hasWritingDraft == true ? "doc.text" : nil]
      .compactMap { $0 }
  }

  private var isLocked: Bool {
    view?.cappedPositions.contains(block.position) == true
      || block.writingAvailability?.isTomorrow == true
  }

  /// What the title leaves out that VoiceOver says after it.
  private var spokenState: String {
    let draft =
      block.hasWritingDraft == true
      ? String(
        localized: ", draft saved", table: "Today",
        comment:
          "Read after a writing block's title on Today when the learner has a draft saved, as in “Write the 30-line question, draft saved”."
      ) : ""

    switch block.status {
    case .completed:
      return draft
        + String(
          localized: ", done", table: "Today", comment: "Said after a finished block's title")
    case .skipped:
      return draft
        + String(
          localized: ", skipped", table: "Today", comment: "Said after a skipped block's title")
    case .active, .pending:
      if view?.cappedPositions.contains(block.position) == true {
        return draft
          + String(
            localized: ", locked until more free lessons come back", table: "Today",
            comment:
              "Said after the title of a lesson the learner can't start until more free lessons come back"
          )
      }

      return draft
    }
  }

  @ViewBuilder
  private var trailing: some View {
    if tagsExtra && block.extra && block.isFinished {
      extraTag
    } else if !block.isFinished {
      HStack(spacing: 6) {
        if tagsExtra && block.extra {
          extraTag
        }

        if isLocked {
          Image(systemName: "lock")
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .offset(x: 1.5)
            .accessibilityHidden(true)
        } else if !block.isAlreadyFixed {
          Text(studyDuration(minutes: block.estimatedMinutes))
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }
      }
      .coveredBySpinner(isBusy, alignment: .trailing)
    }
  }

  private var extraTag: some View {
    Text(
      "Extra", tableName: "Today",
      comment:
        "Tags a row of today's study list the learner added after the day's list, which doesn't count toward the day's progress."
    )
    .chip()
  }

  /// A block still being written wears the wait as its mark.
  @ViewBuilder
  private var mark: some View {
    switch block.status {
    case .completed:
      StatusMark(status: .done)
    case .skipped:
      StatusMark(status: .skippedBlock)
    case .active, .pending:
      if today.isGettingReady(block, in: view) {
        ProgressView()
          .controlSize(.mini)
          .frame(minWidth: 20)
          .accessibilityLabel(Text("Getting ready…", tableName: "Today"))
      } else {
        KindMark(kind: block.learnKind)
          .frame(minWidth: 20)
      }
    }
  }
}

private struct BlockRowTitle: View {
  @Environment(\.typeStyle) private var style
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  let words: String
  /// Main's unit call situation: after the title, quiet, as "Call Ana · Ordering lunch".
  var aside: String?
  let marks: [String]

  private static let gap = "\u{00A0}\u{2060}"

  var body: some View {
    let label = Text(verbatim: words)
    let named = aside.map { aside in
      let rest = Text(verbatim: "\u{00A0}· \(aside)")
        .fontWeight(.regular)
        .foregroundStyle(.mutedForeground)
      return Text("\(label)\(rest)")
    }
    let font = style.uiFont(dynamicTypeSize: dynamicTypeSize, legibility: legibility)
    let gap = Text(verbatim: Self.gap).layoutDecoration()
    let title = symbols(for: font).reduce(named ?? label) { title, image in
      let insets = image.alignmentRectInsets
      let centerFromBottom = (image.size.height - insets.top + insets.bottom) / 2
      let centered = image.withBaselineOffset(fromBottom: centerFromBottom - font.xHeight / 2)
      let mark = Text(Image(uiImage: centered).renderingMode(.template))
        .layoutDecoration()
        .foregroundStyle(.mutedForeground)
      return Text("\(title)\(gap)\(mark)")
    }

    title.layoutPart(.label, text: label)
  }

  func trailingWidth(_ font: UIFont) -> CGFloat {
    let gap = (Self.gap as NSString).size(withAttributes: [.font: font]).width
    return symbols(for: font).reduce(0) { $0 + gap + $1.size.width }
  }

  private func symbols(for font: UIFont) -> [UIImage] {
    let configuration = UIImage.SymbolConfiguration(pointSize: font.pointSize, weight: .regular)
    return marks.compactMap { UIImage(systemName: $0, withConfiguration: configuration) }
  }
}

/// Main's `NextConnection`: a narrow goal's next lesson says what it settles in the learner's
/// question before they start it, since the lesson itself was written for everyone who needs that
/// skill.
private struct NextConnection: View {
  @Environment(TodayStore.self) private var today

  let block: StudyBlock
  let view: TodayView

  var body: some View {
    if block.kind == .learn, !block.reinforcement, let goalConnection = block.goalConnection,
      !today.isGettingReady(block, in: view)
    {
      Text(goalConnection)
        .typeStyle(.meta)
        .foregroundStyle(.mutedForeground)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

/// Main's `NextLine`: the next block's second line, its subject where the day mixes subjects, why
/// its writing can't start today, and its test.
struct NextBlockLine: View {
  let block: StudyBlock
  let view: TodayView
  let takeTest: (String) -> Void

  @ScaledMetric(relativeTo: .footnote) private var testIcon: CGFloat = 14

  var body: some View {
    if subject != nil || refusal != nil || testChapter != nil {
      // Main's wrapping line: the test keeps to the end, on a line of its own when there's no room.
      ViewThatFits(in: .horizontal) {
        HStack(spacing: 8) {
          facts
          Spacer(minLength: 0)
          test
        }

        VStack(alignment: .leading, spacing: 8) {
          facts
          test.frame(maxWidth: .infinity, alignment: .trailing)
        }
      }
    }
  }

  @ViewBuilder private var facts: some View {
    if subject != nil || refusal != nil {
      HStack(spacing: 8) {
        if let subject {
          Text(subject)
            .chip(filled: true, fill: .surface3, foreground: Color(.foreground))
        }

        if let refusal {
          Text(refusal)
            .typeStyle(.meta)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
  }

  @ViewBuilder private var test: some View {
    if let testChapter {
      Button {
        takeTest(testChapter)
      } label: {
        Label {
          Text("Take the test", tableName: "Today")
        } icon: {
          // The button keeps 16pt for its icon, and this glyph runs wider, so it's drawn square.
          Image(systemName: "forward")
            .resizable()
            .scaledToFit()
            .frame(width: testIcon, height: testIcon)
        }
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    }
  }

  private var subject: String? {
    guard view.session.showsSubjects || block.subjectExtra != nil else {
      return nil
    }

    return block.subjectLine(document: view.goal.examDocument ?? .notice)
  }

  private var refusal: String? {
    if case .tomorrow(let returnsOn) = block.writingAvailability {
      return WritingLabels.gradingReturns(returnsOn)
    }

    return nil
  }

  private var testChapter: String? {
    block.canTestOut ? block.chapterId : nil
  }
}

/// A row over lines that start where the row's title does and end where the row does, so a line
/// never pushes the row wider than its cell. A line with nothing to show takes no room. The row
/// keeps its own height whatever height the list offers, since it would grow to fill it and push
/// its lines past the cell.
private struct UnderBlockTitle: Layout {
  var spacing: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let row = subviews.first else { return .zero }

    let rowSize = row.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil))
    let width = proposal.width ?? rowSize.width
    let lines = lineHeights(subviews, proposal: lineProposal(row: row, width: width))

    return CGSize(
      width: width, height: lines.reduce(rowSize.height) { $0 + spacing + $1 })
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    guard let row = subviews.first else { return }

    let rowProposal = ProposedViewSize(width: bounds.width, height: nil)
    row.place(at: bounds.origin, proposal: rowProposal)

    let proposal = lineProposal(row: row, width: bounds.width)
    let inset = bounds.width - (proposal.width ?? bounds.width)
    var top = bounds.minY + row.dimensions(in: rowProposal).height

    for line in subviews.dropFirst() {
      let height = line.sizeThatFits(proposal).height

      guard height > 0 else { continue }

      line.place(at: CGPoint(x: bounds.minX + inset, y: top + spacing), proposal: proposal)
      top += spacing + height
    }
  }

  /// The room from the row's title to its end.
  private func lineProposal(row: LayoutSubview, width: CGFloat) -> ProposedViewSize {
    let inset = min(
      max(0, row.dimensions(in: ProposedViewSize(width: width, height: nil))[.blockTitle]), width)
    return ProposedViewSize(width: width - inset, height: nil)
  }

  private func lineHeights(_ subviews: Subviews, proposal: ProposedViewSize) -> [CGFloat] {
    subviews.dropFirst().map { $0.sizeThatFits(proposal).height }.filter { $0 > 0 }
  }
}

extension WritingAvailability {
  var isTomorrow: Bool {
    if case .tomorrow = self {
      return true
    }

    return false
  }
}

extension TodayView {
  /// Main's `getCappedPositions`: the blocks a learner can't start at the cap. Next skips them, so
  /// the next block is one the learner can start, unless nothing else is left: then it's capped too.
  var cappedPositions: Set<Int> {
    guard allowance?.shown("lessonStart")?.limit != nil else {
      return []
    }

    return Set(
      session.blocks.filter {
        $0.kind == .learn && $0.status == .pending
          && ($0.position != session.nextPosition || session.held != nil)
      }.map(\.position))
  }
}

/// Mirrors main's `ComingLessonsRow`: holds the place of the day's lessons that aren't written yet,
/// named by their plan topic, with their time, or the ask for them while nobody is writing them.
private struct ComingLessonsRow: View {
  let session: StudyDay
  let coming: ComingLessons
  let isBusy: Bool
  let failed: Bool
  let prepare: () -> Void

  var body: some View {
    RowLayout {
      KindMark(kind: .lesson)
        .frame(minWidth: 20)
    } words: {
      VStack(alignment: .leading, spacing: 2) {
        Text(session.comingLessonsTitle)
          .typeStyle(.rowTitle)

        Text(coming.note)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)

        if failed {
          FailureLine(message: TodayMainAction.saveFailure)
            .typeStyle(.meta)
        }
      }
    } value: {
      switch coming {
      case .toPrepare:
        BusyButton(isBusy: isBusy, action: prepare) {
          Text(
            "Get lessons", tableName: "Today",
            comment: "Asks for the day's lessons, which aren't written yet")
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      case .beingWritten:
        let minutes = session.foldedMinutes(showing: session.blocks)

        if minutes > 0 {
          Text(studyDuration(minutes: minutes))
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
    .accessibilityElement(children: coming == .toPrepare ? .contain : .combine)
  }
}

extension StudyDay {
  /// Main's `getFoldedRows`: the later rows a fold hides, named lessons only when every one is.
  static func moreLabel(hidden: [StudyBlock], lessonsAhead: Bool) -> String {
    let count = hidden.count + (lessonsAhead ? 1 : 0)

    return !lessonsAhead && hidden.allSatisfy({ $0.kind == .learn })
      ? String(
        localized: "\(count) more lessons", table: "Today", locale: .appLanguage,
        comment: "[fold-row] Counts the additional lessons in today's collapsed list.")
      : String(localized: "\(count) more", table: "Plan", locale: .appLanguage)
  }
}

struct DayFoldRow: View {
  @Binding var isOpen: Bool
  let isDone: Bool
  let count: Int
  var more: String?
  var skipped = 0

  private var onlySkipped: Bool { skipped > 0 && skipped == count }

  var body: some View {
    Button {
      isOpen.toggle()
    } label: {
      HStack(spacing: 12) {
        if onlySkipped {
          StatusMark(status: .skippedBlock)
        } else if isDone {
          Image(systemName: "checkmark")
            .foregroundStyle(.success)
            .frame(minWidth: 20)
            .accessibilityHidden(true)
        } else {
          chevron.frame(minWidth: 20)
        }

        HStack(spacing: 6) {
          Group {
            if isDone, skipped > 0 {
              let facts = doneAndSkipped
              FactSegments(facts)
                .layoutPart(.label, text: Text(verbatim: facts.joinedFacts()))
            } else if let foldTitle {
              foldTitle.layoutPart(.label, text: foldTitle)
            }
          }
          .typeStyle(.rowTitle)

          if isDone {
            chevron
          }
        }

        Spacer()
      }
      .foregroundStyle(.mutedForeground)
      .layoutRow(.listGroup)
    }
    .tint(.primary)
  }

  private var chevron: some View {
    Image(systemName: "chevron.down")
      .rotationEffect(.degrees(isOpen ? 180 : 0))
      .typeStyle(.note)
      .accessibilityHidden(true)
  }

  private var foldTitle: Text? {
    if isDone {
      return Text(
        "\(count) done", tableName: "Today", comment: "[session-step-count] Folded done blocks")
    }

    if isOpen {
      return Text("Show less", tableName: "Today", comment: "Folds the day's later blocks")
    }

    return more.map { Text($0) }
  }

  /// Skipped blocks fold with the done ones, but never count as done.
  private var doneAndSkipped: [String] {
    let skippedFact = String(
      localized: "\(skipped) skipped", table: "Today", locale: .appLanguage,
      comment: "Folded skipped blocks")

    guard !onlySkipped else { return [skippedFact] }

    return [
      String(
        localized: "\(count - skipped) done", table: "Today", locale: .appLanguage,
        comment: "[session-step-count] Folded done blocks"),
      skippedFact,
    ]
  }
}

struct TodayDayStatus: View {
  private enum Link {
    case summary(sessionID: String)
  }

  @Environment(AppRouter.self) private var router
  @Environment(\.legibilityWeight) private var legibilityWeight

  let view: TodayView
  private let sentence: String
  private let clause: String?
  private let systemImage: String
  private var link: Link?

  init?(view: TodayView, writingStalled: Bool) {
    guard !view.hasOnlySkippedBlocks else { return nil }

    self.view = view
    let session = view.session

    if view.isPastDate {
      let lessons = view.progress?.status?.lessons ?? 0
      systemImage = "calendar.badge.clock"

      // As the Plan's notice reads: its title, then what's left and the question.
      if view.goal.kind == .exam {
        sentence = String(
          localized: "Your exam date has passed", table: "Today",
          comment: "Title of Today's notice once the exam's date passed with lessons left")
        clause = String(
          localized: "You have \(lessons) lessons left. Keep studying them, or archive this goal?",
          table: "Today",
          locale: .appLanguage,
          comment:
            "After an exam's date: the lessons left, and whether to study them or archive the goal")
      } else {
        sentence = String(
          localized: "Your end date has passed with \(lessons) lessons left.", table: "Today",
          locale: .appLanguage,
          comment: "A goal's end date passed with lessons left; the number is the lessons")
        clause = nil
      }

      return
    }

    let keepLearning = !view.upNextLessons.isEmpty
    // A started day's lessons to come have their own row in its list, which says how they're doing.
    let listHolds = !session.blocks.isEmpty

    switch view.shownState(writingStalled: writingStalled) {
    case .done:
      systemImage = "checkmark.circle"
      sentence =
        session.minutes.dailyGoal == 0
        ? String(
          localized: "You studied on your day off.", table: "Today", comment: "Rest day studied")
        : String(
          localized: "You're done for today.", table: "Today", comment: "Day done")
      clause = nil
      // The summary has its link here while the main action is another.
      if keepLearning || session.nextBlock != nil {
        link = session.id.map { .summary(sessionID: $0) }
      }
    case .waiting where listHolds, .prepare where listHolds:
      return nil
    case .waiting:
      systemImage = "hourglass"
      sentence = String(
        localized: "Getting today's lessons ready…", table: "Today",
        comment: "The day's lessons are being outlined")
      clause = nil
    case .prepare:
      systemImage = "clock"
      sentence = String(
        localized: "Today's lessons aren't ready yet.", table: "Today",
        comment: "The day's lessons wait for the learner to ask for them")
      clause = nil
    case .rest:
      systemImage = "moon"
      sentence = String(
        localized: "No study planned today.", table: "Today", comment: "A rest day")
      clause =
        keepLearning
        ? String(
          localized: "Your next lessons are below if you want to study.", table: "Today",
          comment: "A rest day, over the plan's next lessons")
        : String(localized: "Enjoy your day off!", table: "Today", comment: "A rest day")
    case .ahead:
      systemImage = "sparkles"
      clause = nil

      if view.progress?.status?.kind == "finished" {
        sentence = String(
          localized: "You finished your plan.", table: "Today", comment: "The plan is finished")
      } else {
        sentence = String(
          localized: "You're all caught up.", table: "Today", comment: "Nothing new today")
      }
    case .underway, .unrecognized:
      return nil
    }
  }

  var announcement: String {
    [sentence, clause].compactMap(\.self).joinedSentences()
  }

  /// Main's `TodayStatusLine`: the sentence in medium, its clause muted after it on the same line.
  private var words: AttributedString {
    var lead = AttributedString(sentence)
    lead.inlinePresentationIntent = .stronglyEmphasized

    guard let clause else { return lead }

    var rest = AttributedString(
      String([sentence, clause].joinedSentences().dropFirst(sentence.count)))
    rest.foregroundColor = .mutedForeground
    return lead + rest
  }

  var body: some View {
    Label {
      VStack(alignment: .leading, spacing: 2) {
        Text(words, strong: .medium, legibility: legibilityWeight)

        switch link {
        case .summary(let sessionID):
          Button {
            router.open(.sessionSummary(sessionId: sessionID))
          } label: {
            Text("See summary", tableName: "Today", comment: "Opens today's summary")
              .typeWeight(.semibold)
              .underline()
              .multilineTextAlignment(.leading)
          }
          .buttonStyle(.borderless)
        case nil:
          EmptyView()
        }
      }
    } icon: {
      Image(systemName: systemImage)
        .foregroundStyle(.mutedForeground)
    }
    .layoutBlock(.readout, text: Text(verbatim: announcement))
    .typeStyle(.body)
  }

}
