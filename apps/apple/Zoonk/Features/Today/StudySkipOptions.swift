import SwiftUI

private struct StudySkipButton: View {
  let kind: GoalStop.Kind
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Label {
        label
      } icon: {
        Image(systemName: "forward")
      }
    }
  }

  /// Named as its screen names it, so "this" never reads as one question.
  private var label: Text {
    switch kind {
    case .call:
      Text("Skip this call", tableName: "Today")
    case .trickster:
      Text("Skip the Trickster", tableName: "Today")
    case .lesson:
      Text("Skip this lesson", tableName: "Today")
    case .mock:
      Text("Skip this mock exam", tableName: "Today")
    case .practice, .mistakes:
      Text(
        "Skip this practice", tableName: "Today",
        comment: "A menu item that skips a set of practice questions.")
    case .review:
      Text(
        "Skip this review", tableName: "Today",
        comment: "A menu item that skips a review of what the learner studied before.")
    case .test:
      Text("Skip this test", tableName: "Today")
    case .essay:
      Text(
        "Skip this writing", tableName: "Today",
        comment: "A menu item that skips a written answer to an exam-style question.")
    }
  }
}

enum StudySkipSource {
  case task(blockID: String)
  /// A fight or a call's intro, which opens before it has a block.
  case intro(planItemID: String)
  /// The stop Up next shows, which draws what came back itself.
  case next(StopPlace, GoalStop, skipped: (StopSkip) -> Void)
}

extension View {
  func studySkipOptions(_ source: StudySkipSource?, beforeSkip: (() async -> Bool)? = nil)
    -> some View
  {
    studySkipOptions(source, beforeSkip: beforeSkip, showsOptions: false) {
      EmptyView()
    }
  }

  func studySkipOptions<Options: View>(
    _ source: StudySkipSource?, beforeSkip: (() async -> Bool)? = nil,
    showsOptions: Bool, label: Text = Text("More options", tableName: "Today"),
    @ViewBuilder options: () -> Options
  ) -> some View {
    modifier(
      StudySkipOptions(
        source: source, beforeSkip: beforeSkip, showsOptions: showsOptions, label: label,
        options: options()))
  }
}

private struct StudySkipOptions<Options: View>: ViewModifier {
  @Environment(TodayStore.self) private var today
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var identity
  @State private var action = VisitRequest<MutationResult<StopSkip>>()

  let source: StudySkipSource?
  let beforeSkip: (() async -> Bool)?
  let showsOptions: Bool
  let label: Text
  let options: Options

  func body(content: Content) -> some View {
    let offer = offer

    content
      .environment(
        \.studySkip,
        offer.map { offer in
          StudySkipAction(isRunning: action.isRunning) {
            skip(offer.request, kind: offer.stop.kind)
          }
        }
      )
      .disabled(action.isRunning)
      .safeAreaInset(edge: .top, spacing: 0) {
        if case .failed = action.outcome {
          FailureLine(message: SuggestionSaveError.message)
            .typeStyle(.note)
            .scenePadding(.horizontal)
            .padding(.vertical, 8)
        }
      }
      .taskOptions(isShown: showsOptions || offer != nil, label: label) {
        if showsOptions {
          options
            .disabled(action.isRunning)
        }

        if let offer {
          Section {
            StudySkipButton(kind: offer.stop.kind) {
              skip(offer.request, kind: offer.stop.kind)
            }
            .disabled(action.isRunning)
          }
        }
      }
      // An answer invalidates Today. The task needs one read on entry, rather than one for each.
      .task(id: isTask ? identity.authenticatedSession : nil) {
        if isTask { await today.today.show() }
      }
      .onChange(of: identity.authenticatedSession) { action.leave() }
      .onVisitEnd { action.leave() }
  }

  private var isTask: Bool {
    switch source {
    case .task, .intro: true
    case .next, nil: false
    }
  }

  private var offer: (stop: GoalStop, request: StopPlace)? {
    switch source {
    case .task(let blockID):
      today.stop { $0.canSkip && $0.blockId == blockID }
    case .intro(let planItemID):
      today.stop { $0.canSkip && $0.planItemId == planItemID }
    case .next(let request, let stop, _):
      (stop, request)
    case nil:
      nil
    }
  }

  private func skip(_ request: StopPlace, kind: GoalStop.Kind) {
    guard !action.isRunning else { return }

    let source = source
    action.run {
      if let beforeSkip, !(await beforeSkip()) { return nil }
      guard !Task.isCancelled else { return nil }

      let result = await today.skip(request, kind: kind)
      if case .obsolete = result { return nil }
      return result
    } then: { result in
      guard case .done(let skip) = result else { return }

      if skip.skipped {
        UsageAnalytics.track(
          .studyBlockSkipped(kind: kind.blockKind, surface: isTask ? .task : .nextStop))
      }

      if case .next(_, _, let skipped) = source {
        skipped(skip)
      } else if let story = skip.story {
        router.tell(story, goalID: request.goalID, next: skip.next)
      } else {
        router.openStudy(.today)
      }
    }
  }
}

/// The skip a screen's menu offers, for a screen that also offers it in its bar, as Up next does once
/// a stop couldn't be written.
struct StudySkipAction {
  let isRunning: Bool
  let run: () -> Void
}

extension EnvironmentValues {
  @Entry var studySkip: StudySkipAction?
}

extension GoalStop.Kind {
  var blockKind: StudyBlockKind {
    switch self {
    case .call, .mock, .trickster: .checkpoint
    case .essay: .produce
    case .lesson: .learn
    case .mistakes, .practice, .test: .practice
    case .review: .review
    }
  }
}
