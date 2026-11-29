import SwiftUI

func studyBlockOptionsLabel(_ block: StudyBlock) -> Text {
  Text("More options for \(block.displayTitle)", tableName: "Today")
}

struct StudySkipButton: View {
  let skipped: Bool
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      if skipped {
        Label {
          Text("Skip this for today", tableName: "Today")
        } icon: {
          Image(systemName: "calendar.badge.minus")
        }
      } else {
        Label {
          Text("Put back today", tableName: "Today")
        } icon: {
          Image(systemName: "calendar.badge.plus")
        }
      }
    }
  }
}

enum StudySkipSource {
  case task(StudySkipTarget, sessionID: String? = nil)
  case next(StudySkipRequest, sessionID: String?, label: Text)
}

extension View {
  func studySkipOptions(_ source: StudySkipSource?, beforeSkip: (() async -> Bool)? = nil)
    -> some View
  {
    let label: Text =
      if case .next(_, _, let name) = source {
        name
      } else {
        Text("More options", tableName: "Today")
      }
    return studySkipOptions(source, beforeSkip: beforeSkip, showsOptions: false, label: label) {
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
  @State private var action = VisitRequest<StudySkipResult>()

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
      .taskOptions(isShown: showsOptions || skip != nil, label: label) {
        if showsOptions {
          options
        }

        if let skip {
          Section {
            StudySkipButton(skipped: true) { submit(skip, session: session) }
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
      .onDisappear { action.leave() }
  }

  private var sessionResource: Resource<StudyDay>? {
    let id: String? =
      switch source {
      case .task(_, let sessionID): sessionID
      case .next(_, let sessionID, _): sessionID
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
    case .next(let skip, _, _):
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
      guard !Task.isCancelled, identity.authenticatedSession == owner,
        case .done(let result) = await today.setBlockSkipped(skip)
      else { return nil }

      if case .task = source, result.removedBlock {
        return result
      }

      await session?.load()
      return identity.authenticatedSession == owner ? result : nil
    } then: { result in
      guard result?.removedBlock == true else { return }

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
