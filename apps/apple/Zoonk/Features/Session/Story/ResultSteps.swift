import SwiftUI

/// One of a result's steps (main's `StepsItem`).
@MainActor
struct ResultStep: Identifiable {
  enum Layout {
    /// Main's stage: one object and its title in the middle of the room, as the story's screens.
    case stage
    /// Sections down the page, as a page's list.
    case list
    /// A page that brings its own scrolling list, such as one that keeps its place through a fold.
    case page
  }

  let id: String
  /// The step's name, which the step before it says on its way on; without one it says Continue.
  var title: LocalizedStringResource?
  /// Drawn beside the steps where the screen has room for two panes (main's `beside`), so it isn't a
  /// step there.
  var beside = false
  /// The step's own action in the bar, before its way on (main's `action`).
  var action: AnyView?
  let skipLabel: LocalizedStringResource?
  /// The last step's own actions in place of the steps' final one while it asks something.
  var finalAction: AnyView?
  /// Steps of its own, which its main action (`label`) opens in its place with their own dots; the
  /// way on stays beside that action, quiet, and the last of them goes on as this step's Continue
  /// would (main's `inner`).
  var inner: Inner?
  let content: AnyView

  struct Inner {
    let label: LocalizedStringResource
    let steps: [ResultStep]
  }

  init(
    id: String, title: LocalizedStringResource? = nil, beside: Bool = false,
    layout: Layout = .list, action: AnyView? = nil, skipLabel: LocalizedStringResource? = nil,
    finalAction: AnyView? = nil, inner: Inner? = nil,
    @ViewBuilder content: () -> some View
  ) {
    self.id = id
    self.title = title
    self.beside = beside
    self.action = action
    self.skipLabel = skipLabel
    self.finalAction = finalAction
    self.inner = inner

    switch layout {
    case .stage:
      self.content = AnyView(
        FillingScrollView(centersContent: true) {
          VStack(spacing: 24) {
            content()
          }
          .frame(maxWidth: PracticeLayout.readableWidth)
          .frame(maxWidth: .infinity)
          .scenePadding()
        })
    case .list:
      // Built here, so the list sees the step's sections themselves.
      self.content = AnyView(ZoonkList { content() })
    case .page:
      self.content = AnyView(content())
    }
  }
}

/// Where Back and the way on lead among a result's steps, and the dot that's lit. Where the screen
/// has two panes (`wide`), steps drawn beside them aren't steps.
struct ResultStepMoves: Equatable {
  /// The step shown, the last step before the one reached that's a step here.
  let current: Int
  let back: Int?
  let next: Int?
  /// From 0, among the steps here.
  let position: Int
  let total: Int

  init(reached: Int, beside: [Bool], wide: Bool) {
    let isShown = { (index: Int) in !wide || !beside[index] }
    let reached = min(max(reached, 0), max(beside.count - 1, 0))
    let current =
      beside.indices.contains(reached) && !isShown(reached)
      ? beside.indices.last { $0 < reached && isShown($0) } ?? 0 : reached

    self.current = current
    back = beside.indices.last { $0 < current && isShown($0) }
    next = beside.indices.first { $0 > current && isShown($0) }
    position = beside.indices.filter { $0 < current && isShown($0) }.count
    total = beside.indices.filter(isShown).count
  }

  var isLast: Bool { next == nil }
}

/// Where the learner is: a step, and inside it one of its own steps while they're open. Back from
/// the step after one whose own steps were walked goes back into the last of them, so it retraces
/// the way the learner came (main's `useStepsPlace`).
struct ResultStepsPlace: Equatable {
  /// What a place needs of each step.
  struct Step: Equatable {
    let id: String
    var beside = false
    var inner: [String] = []
  }

  private(set) var reached: Int
  private var openedInner: Int?
  /// The own step each step was left from on its way on.
  private var leftFrom: [String: Int] = [:]

  init(reached: Int) {
    self.reached = reached
  }

  func moves(_ steps: [Step], wide: Bool) -> ResultStepMoves {
    ResultStepMoves(reached: reached, beside: steps.map(\.beside), wide: wide)
  }

  /// The own step shown, while the current step's own steps are open.
  func inner(_ steps: [Step], wide: Bool) -> Int? {
    let own = ownSteps(steps, wide: wide)
    return openedInner.map { min($0, own.count - 1) }.flatMap { $0 >= 0 ? $0 : nil }
  }

  /// The current step's own steps are there and still closed.
  func opens(_ steps: [Step], wide: Bool) -> Bool {
    openedInner == nil && !ownSteps(steps, wide: wide).isEmpty
  }

  /// Nothing follows here: the last step, past its own steps if they're open.
  func isLast(_ steps: [Step], wide: Bool) -> Bool {
    moves(steps, wide: wide).isLast && isInnerLast(steps, wide: wide)
  }

  /// The step or own step shown, which a move leaves.
  func shownKey(_ steps: [Step], wide: Bool) -> String? {
    let current = moves(steps, wide: wide).current
    guard steps.indices.contains(current) else { return nil }
    let own = steps[current].inner

    if let inner = inner(steps, wide: wide) {
      return "\(steps[current].id)/\(own[inner])"
    }

    return steps[current].id
  }

  /// The dots: the steps', or the own steps' while they're open.
  func dots(_ steps: [Step], wide: Bool) -> (position: Int, total: Int, isOwn: Bool) {
    if let inner = inner(steps, wide: wide) {
      return (inner, ownSteps(steps, wide: wide).count, true)
    }

    let moves = moves(steps, wide: wide)
    return (moves.position, moves.total, false)
  }

  /// On through the own steps, then to the next step; false where nothing follows.
  mutating func next(_ steps: [Step], wide: Bool) -> Bool {
    let current = moves(steps, wide: wide).current

    if let inner = inner(steps, wide: wide), !isInnerLast(steps, wide: wide) {
      openedInner = inner + 1
      return true
    }

    guard let next = moves(steps, wide: wide).next else { return false }

    if steps.indices.contains(current) {
      leftFrom[steps[current].id] = inner(steps, wide: wide)
    }

    reached = next
    openedInner = nil
    return true
  }

  mutating func back(_ steps: [Step], wide: Bool) {
    if let inner = inner(steps, wide: wide) {
      openedInner = inner > 0 ? inner - 1 : nil
      return
    }

    guard let back = moves(steps, wide: wide).back else { return }
    reached = back
    openedInner = leftFrom[steps[back].id]
  }

  mutating func open() {
    openedInner = 0
  }

  /// To a step by its id: one of the current step's own first, so a menu can jump to the end of
  /// the steps it sits over.
  mutating func go(to id: String, _ steps: [Step], wide: Bool) {
    if let own = ownSteps(steps, wide: wide).firstIndex(of: id) {
      openedInner = own
    } else if let index = steps.firstIndex(where: { $0.id == id }) {
      reached = index
      openedInner = nil
    }
  }

  /// Can Back move from here.
  func hasBack(_ steps: [Step], wide: Bool) -> Bool {
    inner(steps, wide: wide) != nil || moves(steps, wide: wide).back != nil
  }

  private func ownSteps(_ steps: [Step], wide: Bool) -> [String] {
    let current = moves(steps, wide: wide).current
    return steps.indices.contains(current) ? steps[current].inner : []
  }

  private func isInnerLast(_ steps: [Step], wide: Bool) -> Bool {
    guard let inner = inner(steps, wide: wide) else { return true }
    return inner == ownSteps(steps, wide: wide).count - 1
  }
}

/// Main's `Steps` on a result's own page: one step at a time, the bar Back · the next step's name
/// (or the way on, on the last) · the buddy, and the steps counted in the story's dots with what
/// the result earned after them. With an `aside`, where the screen has two panes, the steps take
/// the leading one and the trailing one holds it with the bar; without one they're one column, as
/// main's. The place is kept above the panes, so sheets, folding and resizing keep it; coming back
/// from what was earned opens on the last step. A step with steps of its own opens them in its
/// place (`ResultStep.inner`), and `resultStepsGoTo` jumps to a step by its id.
struct ResultSteps<FinalAction: View, FinalOptions: View>: View {
  let page: ResultPage
  let steps: [ResultStep]
  var ask: TutorScope?
  /// What the bar says over its buttons on every step, such as a save that didn't go through.
  var note: BarNote?
  /// What fills the trailing pane over the bar, where there are two.
  var aside: AnyView?
  /// Whether the dots count what was earned after the steps. A result whose earned screens arrive
  /// while it's read leaves them out, so its dots never change under the learner.
  var countsEarned = true
  /// What the result earned is still on its way: the last step's Continue, pressed, waits busy and
  /// goes on by itself once it's in, into what was earned or else `leave`. A step with its own
  /// actions has no Continue to press, and one that gains them meanwhile keeps the learner on it.
  var waits = false
  var leave: (() -> Void)?
  /// The last step's way on, drawn quiet and named by its label: "Skip" past a step still waiting,
  /// or "Continue" beside a step's own main action (main's `renderQuietFinal`).
  var quietFinal: ((LocalizedStringResource) -> AnyView)?
  /// The last step's way on when nothing was earned after it.
  @ViewBuilder let finalAction: () -> FinalAction
  /// The last step's other choices, such as trying again.
  @ViewBuilder var finalOptions: () -> FinalOptions

  @Environment(\.celebrates) private var celebrates
  @Environment(\.keptResultStepsPlace) private var kept
  @State private var place: ResultStepsPlace?
  /// Steps the learner moved on from, which stay still when shown again.
  @State private var left: Set<String> = []
  @State private var isWide = false
  /// Continue was pressed while `waits`, and the learner stayed on the last step.
  @State private var continues = false
  @AccessibilityFocusState private var heading: String?

  var body: some View {
    let shownKey = current.shownKey(shapes, wide: isWide)

    panes
      .taskProgressBar(dots(wide: isWide))
      .environment(\.resultStepHeading, $heading)
      .environment(
        \.resultStepsGoTo,
        ResultStepsGoTo { id in leaving(wide: isWide) { $0.go(to: id, shapes, wide: isWide) } }
      )
      // VoiceOver starts each step at its title, once the step has drawn it.
      .task(id: shownKey) {
        guard place != nil, let shownKey else { return }
        try? await Task.sleep(for: .milliseconds(100))
        if !Task.isCancelled { heading = shownKey }
      }
      .onChange(of: waits) { _, waits in
        guard !waits, continues else { return }
        continues = false
        let moves = current.moves(shapes, wide: isWide)
        guard !steps.indices.contains(moves.current) || steps[moves.current].finalAction == nil
        else { return }
        goOn(from: moves)
      }
  }

  @ViewBuilder
  private var panes: some View {
    if let aside {
      PaneSplit {
        stepPage(wide: true)
      } secondary: {
        aside
          .bottomBar(note: note, ask: ask) { bar(wide: true) }
      } single: {
        column
      }
      .onPreferenceChange(PaneSplitKey.self) { isWide = $0 }
    } else {
      column
    }
  }

  private var column: some View {
    stepPage(wide: false)
      .bottomBar(note: note, ask: ask) { bar(wide: false) }
  }

  private var shapes: [ResultStepsPlace.Step] {
    steps.map { .init(id: $0.id, beside: $0.beside, inner: $0.inner?.steps.map(\.id) ?? []) }
  }

  private var current: ResultStepsPlace {
    place ?? kept?.wrappedValue ?? ResultStepsPlace(reached: page.returned ? steps.count - 1 : 0)
  }

  private func dots(wide: Bool) -> StepDots? {
    let dots = current.dots(shapes, wide: wide)
    let total = dots.total + (countsEarned && !dots.isOwn ? page.after : 0)
    return total > 1 ? StepDots(current: dots.position, total: total) : nil
  }

  /// The step shown: the current one, or one of its own steps while they're open.
  private func shown(wide: Bool) -> ResultStep? {
    let current = current.moves(shapes, wide: wide).current
    guard steps.indices.contains(current) else { return nil }
    let step = steps[current]

    if let inner = self.current.inner(shapes, wide: wide), let own = step.inner?.steps,
      own.indices.contains(inner)
    {
      return own[inner]
    }

    return step
  }

  @ViewBuilder
  private func stepPage(wide: Bool) -> some View {
    if let step = shown(wide: wide), let key = current.shownKey(shapes, wide: wide) {
      step.content
        .environment(\.celebrates, celebrates && !left.contains(key))
        .environment(\.resultStepID, key)
        .id(key)
    }
  }

  /// Back, the step's own action, then the next step's name or, on the last, its way on with its
  /// other choices on the lines above. A step whose own steps are still closed has the action that
  /// opens them, with the way on quiet beside it.
  @ViewBuilder
  private func bar(wide: Bool) -> some View {
    let moves = current.moves(shapes, wide: wide)
    let isLast = current.isLast(shapes, wide: wide)

    if steps.indices.contains(moves.current), let shown = shown(wide: wide) {
      let step = steps[moves.current]

      StepBackButton(
        label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen")
      ) {
        leaving(wide: wide) { $0.back(shapes, wide: wide) }
      }
      .disabled(!current.hasBack(shapes, wide: wide))
      .background { forwardKey(step: step, shown: shown, isLast: isLast, wide: wide) }

      if let inner = step.inner, current.opens(shapes, wide: wide) {
        if isLast {
          quietWayOn(
            LocalizedStringResource(
              "Continue", table: "Session", comment: "Moves to the story's next screen"),
            total: moves.total)
        } else {
          Button {
            moveOn(wide: wide)
          } label: {
            Text("Continue", tableName: "Session", comment: "Moves to the story's next screen")
          }
          .buttonStyle(.outline)
        }

        PracticeMainButton(title: inner.label) {
          leaving(wide: wide) { $0.open() }
        }
      } else {
        if isLast { finalOptions() }

        if let action = shown.action {
          action
        }

        if !isLast {
          if let skip = shown.skipLabel {
            Button {
              moveOn(wide: wide)
            } label: {
              Text(skip)
            }.buttonStyle(.outline)
          } else {
            PracticeMainButton(
              title: nextTitle(wide: wide)
                ?? LocalizedStringResource(
                  "Continue", table: "Session", comment: "Moves to the story's next screen")
            ) {
              moveOn(wide: wide)
            }
          }
        } else if let skip = shown.skipLabel {
          quietWayOn(skip, total: moves.total)
        } else if let own = shown.finalAction {
          own
        } else if waits || continues {
          ResultContinueButton(isBusy: continues) {
            continues = true
          }
        } else if let into = page.into {
          ResultContinueButton {
            left.insert(current.shownKey(shapes, wide: wide) ?? step.id)
            into(moves.total)
          }
        } else {
          finalAction()
        }
      }
    }
  }

  /// Main's Right Arrow on a keyboard: into a step's own steps, or on to the next screen. What ends
  /// the steps, skips, sends or rewrites stays a press.
  @ViewBuilder
  private func forwardKey(step: ResultStep, shown: ResultStep, isLast: Bool, wide: Bool)
    -> some View
  {
    let opens = step.inner != nil && current.opens(shapes, wide: wide)

    if (opens || !isLast) && shown.skipLabel == nil {
      Button {
        if opens {
          leaving(wide: wide) { $0.open() }
        } else {
          moveOn(wide: wide)
        }
      } label: {
        EmptyView()
      }
      .keyboardShortcut(.rightArrow, modifiers: [])
      // Only a key: no size to tap behind Back, and nothing to see or read.
      .frame(width: 0, height: 0)
      .opacity(0)
      .accessibilityHidden(true)
    }
  }

  /// The last step's way on, quiet: into what was earned, or the host's own; while what was earned
  /// is on its way, a press waits for it.
  @ViewBuilder
  private func quietWayOn(_ label: LocalizedStringResource, total: Int) -> some View {
    if waits || continues {
      // Pressed before what was earned is in, it goes on by itself once it is, as Continue does.
      BusyButton(isBusy: continues) {
        continues = true
      } label: {
        Text(label)
      }
      .buttonStyle(.outline)
    } else if let into = page.into {
      Button {
        if let key = current.shownKey(shapes, wide: isWide) { left.insert(key) }
        into(total)
      } label: {
        Text(label)
      }
      .buttonStyle(.outline)
    } else if let quietFinal {
      quietFinal(label)
    }
  }

  /// The name of what Continue leads to: the next own step's, or the next step's.
  private func nextTitle(wide: Bool) -> LocalizedStringResource? {
    var next = current
    guard next.next(shapes, wide: wide) else { return nil }
    let moves = next.moves(shapes, wide: wide)
    guard steps.indices.contains(moves.current) else { return nil }

    if let inner = next.inner(shapes, wide: wide), let own = steps[moves.current].inner?.steps,
      own.indices.contains(inner)
    {
      return own[inner].title
    }

    return steps[moves.current].title
  }

  private func moveOn(wide: Bool) {
    leaving(wide: wide) { _ = $0.next(shapes, wide: wide) }
  }

  /// Whatever a move leaves has played its celebration.
  private func leaving(wide: Bool, _ move: (inout ResultStepsPlace) -> Void) {
    if let key = current.shownKey(shapes, wide: wide) { left.insert(key) }
    continues = false
    var place = current
    move(&place)
    self.place = place
    kept?.wrappedValue = place
  }

  private func goOn(from moves: ResultStepMoves) {
    if let key = current.shownKey(shapes, wide: isWide) {
      left.insert(key)
    }

    if let into = page.into {
      into(moves.total)
    } else {
      leave?()
    }
  }
}

extension EnvironmentValues {
  @Entry fileprivate var resultStepHeading: AccessibilityFocusState<String?>.Binding?
  @Entry fileprivate var resultStepID: String?
  @Entry var resultStepsGoTo: ResultStepsGoTo?
  /// Where a result's steps were left, kept by the story they're a page of (main's `kept`).
  @Entry var keptResultStepsPlace: Binding<ResultStepsPlace?>?
}

/// Moves to a step of the steps around this by its id (main's `useStepsGoTo`).
struct ResultStepsGoTo {
  let go: (String) -> Void

  func callAsFunction(_ id: String) { go(id) }
}

extension View {
  /// A result step's title: a heading, where VoiceOver starts as the step opens.
  func resultStepTitle() -> some View {
    modifier(ResultStepTitle())
  }
}

private struct ResultStepTitle: ViewModifier {
  @Environment(\.resultStepHeading) private var heading
  @Environment(\.resultStepID) private var id

  func body(content: Content) -> some View {
    if let heading, let id {
      content
        .accessibilityAddTraits(.isHeader)
        .accessibilityFocused(heading, equals: id)
    } else {
      content.accessibilityAddTraits(.isHeader)
    }
  }
}

extension ResultSteps where FinalOptions == EmptyView {
  init(
    page: ResultPage, steps: [ResultStep], ask: TutorScope? = nil, note: BarNote? = nil,
    aside: AnyView? = nil, countsEarned: Bool = true, waits: Bool = false,
    leave: (() -> Void)? = nil, quietFinal: ((LocalizedStringResource) -> AnyView)? = nil,
    @ViewBuilder finalAction: @escaping () -> FinalAction
  ) {
    self.init(
      page: page, steps: steps, ask: ask, note: note, aside: aside, countsEarned: countsEarned,
      waits: waits, leave: leave, quietFinal: quietFinal, finalAction: finalAction,
      finalOptions: { EmptyView() })
  }
}
