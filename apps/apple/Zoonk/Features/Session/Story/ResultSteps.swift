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
  let content: AnyView

  init(
    id: String, title: LocalizedStringResource? = nil, beside: Bool = false,
    layout: Layout = .list, action: AnyView? = nil, skipLabel: LocalizedStringResource? = nil,
    finalAction: AnyView? = nil,
    @ViewBuilder content: () -> some View
  ) {
    self.id = id
    self.title = title
    self.beside = beside
    self.action = action
    self.skipLabel = skipLabel
    self.finalAction = finalAction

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

/// Main's `Steps` on a result's own page: one step at a time, the bar Back · the next step's name
/// (or the way on, on the last) · the buddy, and the steps counted in the story's dots with what
/// the result earned after them. With an `aside`, where the screen has two panes, the steps take
/// the leading one and the trailing one holds it with the bar; without one they're one column, as
/// main's. The place is kept above the panes, so sheets, folding and resizing keep it; coming back
/// from what was earned opens on the last step.
struct ResultSteps<FinalAction: View, FinalOptions: View>: View {
  let page: ResultPage
  let steps: [ResultStep]
  var ask: TutorScope?
  /// A note over the last step's way on, such as one of its choices failing.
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
  /// The last step's way on when nothing was earned after it.
  @ViewBuilder let finalAction: () -> FinalAction
  /// The last step's other choices, such as trying again.
  @ViewBuilder var finalOptions: () -> FinalOptions

  @Environment(\.celebrates) private var celebrates
  @State private var reached: Int?
  /// Steps the learner moved on from, which stay still when shown again.
  @State private var left: Set<String> = []
  @State private var isWide = false
  /// Continue was pressed while `waits`, and the learner stayed on the last step.
  @State private var continues = false
  @AccessibilityFocusState private var heading: String?

  var body: some View {
    let current = moves(wide: isWide).current

    panes
      .taskProgressBar(dots(wide: isWide))
      .environment(\.resultStepHeading, $heading)
      // VoiceOver starts each step at its title, once the step has drawn it.
      .task(id: steps.indices.contains(current) ? steps[current].id : nil) {
        guard reached != nil, steps.indices.contains(current) else { return }
        try? await Task.sleep(for: .milliseconds(100))
        if !Task.isCancelled { heading = steps[current].id }
      }
      .onChange(of: waits) { _, waits in
        guard !waits, continues else { return }
        continues = false
        let moves = moves(wide: isWide)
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
          .bottomBar(note: barNote(wide: true), ask: ask) { bar(wide: true) }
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
      .bottomBar(note: barNote(wide: false), ask: ask) { bar(wide: false) }
  }

  private var start: Int { page.returned ? steps.count - 1 : 0 }

  private func moves(wide: Bool) -> ResultStepMoves {
    ResultStepMoves(reached: reached ?? start, beside: steps.map(\.beside), wide: wide)
  }

  private func barNote(wide: Bool) -> BarNote? {
    moves(wide: wide).isLast ? note : nil
  }

  private func dots(wide: Bool) -> StepDots? {
    let moves = self.moves(wide: wide)
    let total = moves.total + (countsEarned ? page.after : 0)
    return total > 1 ? StepDots(current: moves.position, total: total) : nil
  }

  @ViewBuilder
  private func stepPage(wide: Bool) -> some View {
    let moves = self.moves(wide: wide)

    if steps.indices.contains(moves.current) {
      let step = steps[moves.current]

      step.content
        .environment(\.celebrates, celebrates && !left.contains(step.id))
        .environment(\.resultStepID, step.id)
        .id(step.id)
    }
  }

  /// Back, the step's own action, then the next step's name or, on the last, its way on with its
  /// other choices on the lines above.
  @ViewBuilder
  private func bar(wide: Bool) -> some View {
    let moves = self.moves(wide: wide)

    if steps.indices.contains(moves.current) {
      let step = steps[moves.current]

      if moves.isLast {
        finalOptions()
      }

      StepBackButton(
        label: Text("Back", tableName: "Session", comment: "Goes to the story's previous screen")
      ) {
        move(to: moves.back, from: step)
      }
      .disabled(moves.back == nil)

      if let action = step.action {
        action
      }

      if let skip = step.skipLabel, moves.next != nil || page.into != nil {
        Button {
          if let next = moves.next {
            move(to: next, from: step)
          } else {
            left.insert(step.id)
            page.into?(moves.total)
          }
        } label: {
          Text(skip)
        }.buttonStyle(.outline)
      } else if let next = moves.next {
        PracticeMainButton(
          title: steps[next].title
            ?? LocalizedStringResource(
              "Continue", table: "Session", comment: "Moves to the story's next screen")
        ) {
          move(to: next, from: step)
        }
      } else if let own = step.finalAction {
        own
      } else if waits || continues {
        ResultContinueButton(isBusy: continues) {
          continues = true
        }
      } else if let into = page.into {
        ResultContinueButton {
          left.insert(step.id)
          into(moves.total)
        }
      } else {
        finalAction()
      }
    }
  }

  private func goOn(from moves: ResultStepMoves) {
    if steps.indices.contains(moves.current) {
      left.insert(steps[moves.current].id)
    }

    if let into = page.into {
      into(moves.total)
    } else {
      leave?()
    }
  }

  private func move(to index: Int?, from step: ResultStep) {
    guard let index else { return }
    continues = false
    left.insert(step.id)
    reached = index
  }
}

extension EnvironmentValues {
  @Entry fileprivate var resultStepHeading: AccessibilityFocusState<String?>.Binding?
  @Entry fileprivate var resultStepID: String?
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
    leave: (() -> Void)? = nil, @ViewBuilder finalAction: @escaping () -> FinalAction
  ) {
    self.init(
      page: page, steps: steps, ask: ask, note: note, aside: aside, countsEarned: countsEarned,
      waits: waits, leave: leave, finalAction: finalAction, finalOptions: { EmptyView() })
  }
}
