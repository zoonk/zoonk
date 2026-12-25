import SwiftUI

enum PracticeLayout {
  static let readableWidth: CGFloat = 680
}

func questionProgressLabel(_ current: Int, of total: Int) -> Text {
  Text(
    "Question \(current) of \(total)", tableName: "Practice",
    comment: "VoiceOver label of a run's progress: the question in view and how many there are.")
}

private enum PracticeTaskKind {
  case spread
  case result
  /// The way on stays with what it acts on: under it, on the page before a hinge, with the page
  /// after it blank.
  case oneDecision
}

struct PracticeTaskLayout<Stimulus: View, Response: View, Actions: View>: View {
  @Environment(\.practiceActionsHidden) private var actionsHidden
  private let kind: PracticeTaskKind
  private var reading = SpreadReading()
  private let segments: [TaskSegment]?
  private let index: Int
  private let fillsHeight: Bool
  private var centersContent = false
  private let stimulus: () -> Stimulus
  private let response: () -> Response
  private let actions: () -> Actions
  /// The bar's note over its buttons, as the bottom bar's, so the buttons never move when it shows.
  private var note: BarNote?
  private var band: BarBand?

  /// `note` is the bar's one line, right over its buttons, as `bottomBar`'s. `fillsHeight`: one
  /// column on a narrow window is at least the screen's height, so a word bank waits at its bottom,
  /// as in a lesson.
  init(
    isResult: Bool = false, isSpread: Bool = true, reading: SpreadReading = .init(),
    segments: [TaskSegment]? = nil, index: Int = 0,
    note: BarNote? = nil, band: BarBand? = nil, fillsHeight: Bool = false,
    @ViewBuilder stimulus: @escaping () -> Stimulus,
    @ViewBuilder response: @escaping () -> Response,
    @ViewBuilder actions: @escaping () -> Actions
  ) {
    self.init(
      kind: isResult ? .result : isSpread ? .spread : .oneDecision,
      segments: segments, index: index, note: note,
      band: band, fillsHeight: fillsHeight, stimulus: stimulus, response: response,
      actions: actions)
    self.reading = reading
  }

  fileprivate init(
    kind: PracticeTaskKind, segments: [TaskSegment]?, index: Int, note: BarNote? = nil,
    band: BarBand? = nil, fillsHeight: Bool = false,
    stimulus: @escaping () -> Stimulus,
    response: @escaping () -> Response,
    actions: @escaping () -> Actions
  ) {
    self.kind = kind
    self.segments = segments
    self.index = index
    self.note = note
    self.band = band
    self.fillsHeight = fillsHeight
    self.stimulus = stimulus
    self.response = response
    self.actions = actions
  }

  var body: some View {
    // A top bar around nothing takes the page's free height, so a screen without segments gets none.
    if let segments, !segments.isEmpty {
      layout.taskProgressBar(segmentsBar(segments))
    } else {
      layout
    }
  }

  private var layout: some View {
    Group {
      if kind == .oneDecision {
        QuestionColumn(
          readableWidth: PracticeLayout.readableWidth, spacing: 20,
          centersContent: centersContent, note: actionsHidden ? nil : note,
          band: actionsHidden ? nil : band, usesPracticeBar: !actionsHidden
        ) {
          EmptyView()
        } content: {
          stimulus()
        } actions: {
          actionsBar
        }
        .lonePage()
      } else {
        QuestionSpread(
          readableWidth: PracticeLayout.readableWidth, spacing: 20, isSpread: kind == .spread,
          atHingeOnly: kind == .result, reading: reading,
          fillsHeight: fillsHeight, centersContent: centersContent,
          note: actionsHidden ? nil : note, band: actionsHidden ? nil : band,
          usesPracticeBar: !actionsHidden
        ) {
          EmptyView()
        } stimulus: {
          stimulus()
        } response: {
          response()
        } actions: {
          actionsBar
        }
      }
    }
    .background(Color(.systemBackground))
    // As the bottom bar: a soft edge would fade the page above the bar's hairline.
    .scrollEdgeEffectStyle(.hard, for: .bottom)
  }

  @ViewBuilder
  private func segmentsBar(_ segments: [TaskSegment]) -> some View {
    let current = min(index + 1, segments.count)
    let label = questionProgressLabel(current, of: segments.count)

    if segments.count > 40 {
      HStack(spacing: 12) {
        Meter(value: Double(index), total: Double(segments.count), height: 4)
        Text(verbatim: "\(current) / \(segments.count)")
          .typeStyle(.data).monospacedDigit().foregroundStyle(.mutedForeground).fixedSize()
      }
      .accessibilityElement()
      .accessibilityLabel(label)
    } else {
      TaskSegments(segments: segments, label: label)
    }
  }

  @ViewBuilder private var actionsBar: some View {
    if !actionsHidden {
      VStack(spacing: 10) {
        actions()
      }
    }
  }
}

extension View {
  /// A practice bar's main action: as wide as a narrow bar, and at a wide bar's end at its own
  /// width.
  func practiceMainAction() -> some View {
    modifier(PracticeMainAction())
  }
}

private struct PracticeBar: ViewModifier {
  let readableWidth: CGFloat
  let isWide: Bool
  let hasNote: Bool
  let hasMoreBelow: Bool
  var tone: VerdictTone?

  @Environment(\.passageBeside) private var passageBeside

  func body(content: Content) -> some View {
    let room = passageBeside ? 6 : pageMargin

    content
      // Main's `BottomBar`: wide, the main action sits at the bar's end at its own width.
      .environment(\.practiceBarIsWide, isWide)
      .frame(maxWidth: .infinity)
      .frame(maxWidth: readableWidth)
      // The bottom bar's inset, so a run's actions sit where every screen's do.
      .scenePadding(.horizontal)
      .padding(.top, room)
      .barFootRoom(room)
      .frame(maxWidth: .infinity)
      .barBackdrop(hairline: !hasNote && hasMoreBelow, tone: tone)
  }
}

private struct PracticeMainAction: ViewModifier {
  @Environment(\.practiceBarIsWide) private var isWide
  @Environment(\.isInPracticeActionRow) private var isInRow

  func body(content: Content) -> some View {
    content
      .controlSize(.large)
      .buttonSizing(isWide && !isInRow ? .automatic : .flexible)
      .environment(\.mainActionMinWidth, isWide ? WideBar.mainActionMinWidth : nil)
      .frame(maxWidth: isWide && !isInRow ? .infinity : nil, alignment: .trailing)
      .barMainAction()
  }
}

/// A result, or a screen with one decision, such as an intro, a wait or a note. A run's step that
/// asks nothing keeps the spread init, its way on where each answer's was. `centersContent` is
/// main's stage: one object and its title in the middle of the room.
extension PracticeTaskLayout where Response == EmptyView {
  init(
    isResult: Bool = false,
    note: BarNote? = nil,
    centersContent: Bool = false,
    @ViewBuilder content: @escaping () -> Stimulus,
    @ViewBuilder actions: @escaping () -> Actions
  ) {
    self.init(
      kind: isResult ? .result : .oneDecision, segments: nil, index: 0, stimulus: content,
      response: { EmptyView() }, actions: actions)
    self.note = note
    self.centersContent = centersContent
  }
}

/// A story's screen, in the middle of the room as main's stage unless it `startsAtTop`. On an open
/// book its object takes the page before the hinge, its words and its way on the page after it.
extension PracticeTaskLayout {
  init<Screen: View>(
    note: BarNote? = nil, startsAtTop: Bool = false,
    @ViewBuilder stage: @escaping () -> Screen,
    @ViewBuilder actions: @escaping () -> Actions
  ) where Stimulus == StagePageContent<Screen>, Response == StagePageContent<Screen> {
    self.init(
      kind: .result, segments: nil, index: 0, note: note,
      stimulus: { StagePageContent(page: .object, content: stage) },
      response: { StagePageContent(page: .words, content: stage) }, actions: actions)
    centersContent = !startsAtTop
  }
}

/// Switching between a spread and one column recreates the pages, so the answer lives above the
/// spread.
struct QuestionSpread<Header: View, Stimulus: View, Response: View, Actions: View>: View {
  let readableWidth: CGFloat
  let spacing: CGFloat
  var isSpread = true
  /// A result: its page and its way on get a page each only at a hinge, and one centered column
  /// elsewhere, as main's.
  var atHingeOnly = false
  var reading = SpreadReading()
  /// Only one column fills the height: on a spread, the turn's page leaves its bank under the turn.
  var fillsHeight = false
  var centersContent = false
  /// The bar's one line, over the page with the actions.
  var note: BarNote?
  var band: BarBand?
  var usesPracticeBar = false
  @ViewBuilder let header: () -> Header
  @ViewBuilder let stimulus: () -> Stimulus
  @ViewBuilder let response: () -> Response
  @ViewBuilder let actions: () -> Actions

  var body: some View {
    PaneSplit(isSpread: isSpread, atHingeOnly: atHingeOnly, reading: reading) {
      ScrollingPage(
        readableWidth: readableWidth, spacing: spacing, centersContent: centersContent,
        content: stimulus
      )
      .pageHeader(header)
    } secondary: {
      QuestionColumn(
        readableWidth: readableWidth, spacing: spacing, centersContent: centersContent,
        centersOnPage: true, note: note, band: band, usesPracticeBar: usesPracticeBar,
        header: { EmptyView() }, content: response,
        actions: actions)
    } single: {
      QuestionColumn(
        readableWidth: readableWidth, spacing: spacing, fillsHeight: fillsHeight,
        centersContent: centersContent, note: note, band: band, usesPracticeBar: usesPracticeBar,
        header: header
      ) {
        stimulus()
        response()
      } actions: {
        actions()
      }
      // So a question drawn in two parts draws itself whole, even inside another split's pane.
      .environment(\.isPaneSplit, false)
    }
  }
}

struct QuestionColumn<Header: View, Content: View, Actions: View>: View {
  @Environment(\.isWideBar) private var isWide
  @State private var hasMoreBelow = false

  let readableWidth: CGFloat
  let spacing: CGFloat
  var fillsHeight = false
  var centersContent = false
  var centersOnPage = false
  var note: BarNote?
  var band: BarBand?
  var usesPracticeBar = false
  @ViewBuilder let header: () -> Header
  @ViewBuilder let content: () -> Content
  @ViewBuilder let actions: () -> Actions

  var body: some View {
    ScrollingPage(
      readableWidth: readableWidth, spacing: spacing, fillsHeight: fillsHeight && !isWide,
      centersContent: centersContent, centersOnPage: centersContent && centersOnPage,
      content: content
    )
    .pageHeader(header)
    .barNote(note, inBar: usesPracticeBar && band != nil, hairline: hasMoreBelow) {
      noteLines($0)
    }
    .bottomSafeAreaBar {
      if usesPracticeBar {
        VStack(spacing: 0) {
          if band != nil, let note {
            noteLines(note)
              .cappedBarNote()
              .barNoteBackdrop(overVerdict: true, hairline: hasMoreBelow)
          }

          VStack(spacing: 16) {
            if let band {
              BarBandView(band: band)
            }

            actions()
          }
          .modifier(
            PracticeBar(
              readableWidth: readableWidth, isWide: isWide, hasNote: note != nil,
              hasMoreBelow: hasMoreBelow, tone: band?.tone)
          )
          .bandArrival(band)
        }
      } else {
        actions()
      }
    }
    .scrollEdgeEffectHidden(band != nil, for: .bottom)
    .modifier(MoreBelow { hasMoreBelow = $0 })
  }

  private func noteLines(_ note: BarNote) -> some View {
    note.barNoteLines(isWide: isWide)
      .frame(maxWidth: readableWidth)
      .scenePadding(.horizontal)
      .frame(maxWidth: .infinity)
  }
}

extension View {
  /// A page without a header gets no bar: a top bar around an empty view takes the page's free
  /// height and pushes its content down out of sight.
  @ViewBuilder
  fileprivate func pageHeader<Header: View>(_ header: () -> Header) -> some View {
    if Header.self == EmptyView.self {
      self
    } else {
      safeAreaBar(edge: .top, content: header)
    }
  }
}

private struct ScrollingPage<Content: View>: View {
  @Environment(\.passageBeside) private var passageBeside
  let readableWidth: CGFloat
  let spacing: CGFloat
  var fillsHeight = false
  var centersContent = false
  var centersOnPage = false
  @ViewBuilder let content: () -> Content

  var body: some View {
    FillingScrollView(
      fillsHeight: fillsHeight, centersContent: centersContent, centersOnPage: centersOnPage
    ) {
      VStack(alignment: .leading, spacing: passageBeside ? 8 : spacing) {
        content()
      }
      .frame(maxWidth: readableWidth, alignment: .leading)
      .frame(maxWidth: .infinity)
      .modifier(QuestionPageInsets())
    }
    .scrollDismissesKeyboard(.interactively)
  }
}

extension EnvironmentValues {
  @Entry var practiceActionsHidden = false
}

extension View {
  func practiceActionsHidden(_ hidden: Bool) -> some View {
    environment(\.practiceActionsHidden, hidden)
  }
}

/// A task's main action, which Return presses, as on main. While
/// busy it ignores `isDisabled`: the button that sent the request keeps its look and its focus.
struct PracticeMainButton: View {
  @Environment(\.practiceFocus) private var focus
  let title: LocalizedStringResource
  var isBusy = false
  var isDisabled = false
  let action: () -> Void

  var body: some View {
    BusyButton(isBusy: isBusy, action: action) {
      TaskActionLabel(title: title)
    }
    .buttonStyle(.mainAction)
    .disabled(isDisabled && !isBusy)
    .keyboardShortcut(focus?.keyboard.wrappedValue == .retry ? nil : .defaultAction)
    .practiceMainAction()
  }
}

/// Main's `QuestionActions`: on a wide bar the buttons keep their own width at its end, wrapping
/// once they don't fit; on a phone they share lines (`BarLines`), in onboarding too.
struct PracticeActionRow<Content: View>: View {
  @Environment(\.practiceBarIsWide) private var isWide
  @ViewBuilder let content: Content

  var body: some View {
    BarLines(spacing: 8, isWide: isWide) {
      content
    }
    .environment(\.isInPracticeActionRow, true)
  }
}

extension EnvironmentValues {
  /// A practice button takes the width its row (`BarLines`) gives it.
  @Entry var isInPracticeActionRow = false
  @Entry var practiceBarIsWide = false
}

enum PracticeFocus: Hashable {
  case answer
  case check
  case finish
  case idea
  case next
  case notSure
  case retry
  case start
}

struct PracticeFocusState {
  let keyboard: FocusState<PracticeFocus?>.Binding
  let voiceOver: AccessibilityFocusState<PracticeFocus?>.Binding
}

private struct PracticeFocusFlow: ViewModifier {
  let destination: PracticeFocus?
  let itemID: String?
  let prompt: String?
  @Environment(\.isCoveredByTask) private var isCovered
  @FocusState private var keyboard: PracticeFocus?
  @AccessibilityFocusState private var voiceOver: PracticeFocus?

  private struct Target: Equatable {
    let control: PracticeFocus?
    let itemID: String?
  }

  func body(content: Content) -> some View {
    content
      .environment(\.practiceFocus, PracticeFocusState(keyboard: $keyboard, voiceOver: $voiceOver))
      .onChange(of: Target(control: destination, itemID: itemID), initial: true) {
        old, new in
        guard let destination = new.control, !isCovered else { return }
        let previous = old.control

        // A slow save can finish while the learner is elsewhere, such as the question menu.
        if (previous == .check || previous == .notSure)
          && (destination == .retry || destination == .next)
        {
          guard keyboard == previous || voiceOver == previous else { return }
        }

        if old != new || destination != .start {
          keyboard = destination
        }
        voiceOver = destination == .start ? .idea : destination
        if destination == .answer, let prompt, !prompt.isEmpty {
          announcePolitely(LessonRichText.spoken(prompt))
        }
      }
  }
}

extension EnvironmentValues {
  @Entry var practiceFocus: PracticeFocusState?
}

extension View {
  func practiceFlow(
    _ destination: PracticeFocus?, question: PracticeQuestion? = nil, lessonPrompt: String? = nil
  ) -> some View {
    modifier(
      PracticeFocusFlow(
        destination: destination, itemID: question?.itemId,
        prompt: question?.question ?? lessonPrompt))
  }

  func practiceFocus(_ control: PracticeFocus?) -> some View {
    modifier(PracticeFocusTag(control: control))
  }
}

private struct PracticeFocusTag: ViewModifier {
  let control: PracticeFocus?
  @Environment(\.practiceFocus) private var focus

  func body(content: Content) -> some View {
    if let control, let focus {
      content
        .focused(focus.keyboard, equals: control)
        .accessibilityFocused(focus.voiceOver, equals: control)
    } else {
      content
    }
  }
}

struct PracticeRetryButton: View {
  private static let tryAgain = LocalizedStringResource(
    "Try again", table: "Player",
    comment: "Repeat a completed practice without changing the original answer")

  let action: () -> Void

  var body: some View {
    PracticeSecondaryButton(title: Self.tryAgain, icon: nil, isTight: true, action: action)
      .containerValue(\.isBarOwnLine, true)
  }
}

struct PracticeSecondaryButton: View {
  @Environment(\.practiceBarIsWide) private var isWide
  @Environment(\.isInPracticeActionRow) private var isInRow

  let title: LocalizedStringResource
  let icon: ActionIcon?
  /// Every label the button shows in turn, so it keeps the widest one's width.
  var steadyAmong: [LocalizedStringResource] = []
  var isTight = false
  var isBusy = false
  var isDisabled = false
  let action: () -> Void

  var body: some View {
    BusyButton(isBusy: isBusy, icon: icon, action: action) {
      SteadyLabel(title, among: steadyAmong)
    }
    .buttonStyle(isTight && !isWide ? .outline.tight : .outline)
    .controlSize(.large)
    .buttonSizing(isWide && !isInRow ? .fitted : .flexible)
    .disabled(isDisabled && !isBusy)
    .frame(maxWidth: isWide && !isInRow ? .infinity : nil, alignment: .trailing)
  }
}

struct PracticeNotSureButton: View {
  let drill: PracticeDrill?
  var question: PracticeQuestion?
  var netScored = false
  var freeResponse = false
  let isBusy: Bool
  let isDisabled: Bool
  let action: () -> Void

  private var title: LocalizedStringResource {
    if drill?.kind == .noGuessing {
      return LocalizedStringResource("I’m not sure", table: "Practice")
    }
    if netScored { return LocalizedStringResource("Leave blank", table: "Practice") }
    return LocalizedStringResource("I don’t know yet", table: "Practice")
  }

  var body: some View {
    let noGuessing = drill?.kind == .noGuessing
    let canLeaveBlank = netScored && question?.format != .trueFalse
    if noGuessing || canLeaveBlank || question?.format == .typed || question?.checksEachPair == true
      || freeResponse
    {
      QuestionDontKnowButton(
        title: title,
        isBusy: isBusy, isDisabled: isDisabled, action: action
      )
      .practiceFocus(.notSure)
    }
  }
}

/// Main's `QuestionDontKnow`: the quieter of a question's two answers, its words alone and, on a
/// phone's bar, with tighter padding, so the main action beside it keeps the larger part of the row.
struct QuestionDontKnowButton: View {
  let title: LocalizedStringResource
  /// Every label it shows in turn, as a listening question's.
  var steadyAmong: [LocalizedStringResource] = []
  var isBusy = false
  var isDisabled = false
  let action: () -> Void

  var body: some View {
    PracticeSecondaryButton(
      title: title, icon: nil, steadyAmong: steadyAmong, isTight: true, isBusy: isBusy,
      isDisabled: isDisabled, action: action
    )
  }
}

/// Main's `AnswersSaveError`: what didn't go through, with its Try again closing the sentence as a
/// link, so the bar keeps one button, its main action.
struct PracticeSaveError: View {
  let failures: Int
  let onReport: () -> Void
  let retry: () -> Void

  @Environment(\.practiceFocus) private var focus

  var body: some View {
    SaveFailureNotice(
      failures: failures, firstMessage: SaveFailureNotice<Text>.answersKept, onReport: onReport
    ) { message in
      SentenceWithAction(
        AttributedString(localized: message),
        action: String(
          localized: "Try again", table: "Practice",
          comment: "Sends an answer that didn't save again."),
        asButton: true, perform: retry
      )
      .foregroundStyle(.destructiveText)
      .practiceFocus(.retry)
      .keyboardShortcut(focus?.keyboard.wrappedValue == .retry ? .defaultAction : nil)
      .announcesAlert(String(AttributedString(localized: message).characters))
    }
    .typeStyle(.body)
    .frame(maxWidth: .infinity, alignment: .leading)
    .onReconnect(retry)
  }
}

struct SaveFailureNotice<Line: View>: View {
  let failures: Int
  let firstMessage: LocalizedStringResource
  let onReport: () -> Void
  @ViewBuilder var line: (LocalizedStringResource) -> Line

  var body: some View {
    let online = DeviceConnection.shared.online
    let isRepeated = online && failures > 1
    VStack(alignment: .leading, spacing: 4) {
      line(
        isRepeated
          ? LocalizedStringResource(
            "Still not going through. You can come back later.", table: "Practice")
          : online ? firstMessage : LocalizedStringResource("Connection lost", table: "Onboarding"))

      if isRepeated {
        ReportProblemItem(action: onReport)
          .buttonStyle(.ghost.onEdge(.leading))
          .controlSize(.small)
      }
    }
    .reportsShownFailure(.answers)
  }
}

extension SaveFailureNotice {
  static var answersKept: LocalizedStringResource {
    LocalizedStringResource(
      "Not saved yet", table: "Player"
    )
  }
}

extension SaveFailureNotice where Line == FailureLine {
  init(
    failures: Int, firstMessage: LocalizedStringResource = Self.answersKept,
    onReport: @escaping () -> Void
  ) {
    self.init(failures: failures, firstMessage: firstMessage, onReport: onReport) {
      FailureLine(message: $0, reports: nil)
    }
  }
}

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
