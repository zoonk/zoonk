import SwiftUI

func studyBlockOptionsLabel(_ block: StudyBlock) -> Text {
  Text("More options for \(block.displayTitle)", tableName: "Today")
}

/// What a skip takes off the day, named as its screen names it (main's `SkipNoun`), so "this"
/// never reads as one question.
enum StudySkipNoun: Equatable, Sendable {
  case call, challenge, lesson, practice, review, unitCall, writing

  init(_ block: StudyBlock) {
    // A unit's call skipped is settled: it doesn't come back another day.
    if block.checkpoint?.unitCall != nil {
      self = .unitCall
    } else if block.isCall {
      self = .call
    } else if block.challenge != nil {
      self = .challenge
    } else if block.fullReview {
      self = .review
    } else {
      self =
        switch block.kind {
        case .checkpoint: .challenge
        case .learn: .lesson
        case .practice: .practice
        case .produce: .writing
        case .review: .review
        }
    }
  }
}

struct StudySkipButton: View {
  let noun: StudySkipNoun
  var putBack = false
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      if putBack {
        Label {
          Text("Put back today", tableName: "Today")
        } icon: {
          Image(systemName: "calendar.badge.plus")
        }
      } else {
        Label {
          skipLabel
        } icon: {
          Image(systemName: "calendar.badge.minus")
        }
      }
    }
  }

  private var skipLabel: Text {
    switch noun {
    case .call:
      Text("Skip this call for today", tableName: "Today")
    case .challenge:
      Text("Skip this challenge for today", tableName: "Today")
    case .lesson:
      Text("Skip this lesson for today", tableName: "Today")
    case .practice:
      Text(
        "Skip this practice for today", tableName: "Today",
        comment: "A menu item that takes a practice block off today's study plan.")
    case .review:
      Text(
        "Skip this review for today", tableName: "Today",
        comment: "A menu item that takes a review block off today's study plan.")
    case .unitCall:
      Text(
        "Skip this call", tableName: "Today",
        comment:
          "A menu item that skips the short live call after a unit. It doesn't come back another day."
      )
    case .writing:
      Text(
        "Skip this writing for today", tableName: "Today",
        comment:
          "A menu item that takes a writing exercise, or an exam's written answer, off today's study plan."
      )
    }
  }
}

struct StopForTodayButton: View {
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      Label {
        Text("Stop for today", tableName: "Session", comment: "Ends the session for today")
      } icon: {
        Image(systemName: "stop.circle")
      }
    }
  }
}

enum StudySkipSource {
  case task(StudySkipTarget, sessionID: String? = nil)
  case next(StudySkipRequest, sessionID: String?)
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
  @Environment(StudySessionStore.self) private var sessions
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var identity
  @Environment(\.isCoveredByTask) private var isCovered
  @State private var action = VisitRequest<MutationResult<StudySkipResult>>()

  let source: StudySkipSource?
  let beforeSkip: (() async -> Bool)?
  let showsOptions: Bool
  let label: Text
  let options: Options

  func body(content: Content) -> some View {
    let session = sessionResource
    let resource = taskResource(session: session)
    let skip = skipRequest(session: session)

    content
      .disabled(action.isRunning)
      .safeAreaInset(edge: .top, spacing: 0) {
        if case .failed = action.outcome {
          FailureLine(message: TodayMainAction.saveFailure)
            .typeStyle(.note)
            .scenePadding(.horizontal)
            .padding(.vertical, 8)
        }
      }
      .taskOptions(isShown: showsOptions || skip != nil, label: label) {
        if showsOptions {
          options
            .disabled(action.isRunning)
        }

        if let skip {
          Section {
            StudySkipButton(noun: skip.noun, putBack: !skip.skipped) {
              submit(skip, session: session)
            }
            .disabled(action.isRunning)
          }
        }
      }
      .task(
        id: Read(
          resource: resource.map(ObjectIdentifier.init), owner: identity.authenticatedSession)
      ) {
        await resource?.show()
      }
      .onChange(of: isCovered) { _, covered in
        if covered { action.leave() }
      }
      .onChange(of: identity.authenticatedSession) { action.leave() }
      .onDisappear { action.leave() }
  }

  private var sessionResource: Resource<StudyDay>? {
    let id: String? =
      switch source {
      case .task(_, let sessionID): sessionID
      case .next(_, let sessionID): sessionID
      case nil: nil
      }

    return id.map { sessions.session(id: $0) }
  }

  private struct Read: Equatable {
    let resource: ObjectIdentifier?
    let owner: AuthenticatedSession?
  }

  // An answer invalidates the day. The task needs one read on entry and one after a skip,
  // rather than reloading the whole day on each answer.
  private func taskResource(session: Resource<StudyDay>?) -> (any CachedResource)? {
    guard case .task = source else { return nil }
    if let session { return session }
    return today.today
  }

  private func skipRequest(session: Resource<StudyDay>?) -> StudySkipRequest? {
    switch source {
    case .task(let target, _):
      let todayView = today.day
      let day = session == nil ? todayView?.session : session?.value
      guard let day, let goalID = day.goalId ?? todayView?.goal.id,
        let block = day.blocks.first(where: { target.matches($0, in: day, goalID: goalID) }),
        block.skip == .offer
      else { return nil }

      return StudySkipRequest(block, on: day, goalID: goalID, timeZone: TimeZone.current.identifier)
    case .next(let skip, _):
      return skip
    case nil:
      return nil
    }
  }

  private func submit(_ skip: StudySkipRequest, session: Resource<StudyDay>?) {
    guard !action.isRunning else { return }

    let owner = identity.authenticatedSession
    action.run {
      if let beforeSkip, !(await beforeSkip()) { return nil }
      guard !Task.isCancelled, identity.authenticatedSession == owner else { return nil }

      let outcome = await today.setBlockSkipped(skip)
      guard !Task.isCancelled, identity.authenticatedSession == owner else { return nil }
      if case .obsolete = outcome { return nil }
      guard case .done(let result) = outcome else { return outcome }

      switch source {
      case .task:
        skip.track(result, surface: .task)
        if result.removedBlock { return outcome }
      case .next:
        skip.track(result, surface: .nextStop)
      case nil:
        break
      }

      await session?.load()
      return identity.authenticatedSession == owner ? outcome : nil
    } then: { outcome in
      guard case .done(let result) = outcome, result.removedBlock else { return }

      if case .next = source {
        let refreshed = session == nil ? today.freshDay?.session : session?.freshValue
        if let refreshed, refreshed.nextBlock != nil {
          router.playback.show(blockID: nil)
          return
        }
      }

      router.openStudy(.today)
    }
  }
}
