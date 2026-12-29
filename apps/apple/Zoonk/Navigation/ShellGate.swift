import SwiftUI

enum LearnerAccess {
  case restoring
  case unavailable
  case visitor
  case sessionEnded
  case loadingGoal
  case noGoal
  case allowed

  @MainActor
  init(session: SessionStore, summary: LearnerSummary?, requirement: AppRoute.Requirement) {
    guard requirement != .none else {
      self = .allowed
      return
    }

    switch session.state {
    case .restoring where session.authenticatedSession == nil:
      self = .restoring
    case .unavailable:
      self = .unavailable
    case .signedOut where requirement == .resolvedSession:
      self = .allowed
    case .signedOut(let sessionEnded):
      self = sessionEnded ? .sessionEnded : .visitor
    // A restored token reads as signed in while launch validates it.
    case .restoring, .signedIn:
      guard let summary else {
        self = requirement == .history ? .loadingGoal : .allowed
        return
      }

      self = requirement.isMet(by: summary) ? .allowed : .noGoal
    }
  }
}

/// The screen inside can assume what `requirement` asks for.
struct ShellGate<Content: View>: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @State private var goal = SentGoal(words: "")

  let requirement: AppRoute.Requirement
  let title: LocalizedStringResource
  var description: LocalizedStringResource?
  var startsGoalHere = false
  /// The page opens over everything, so its gate brings the close button its content would.
  var isTask = false
  @ViewBuilder let content: Content

  var body: some View {
    let access = LearnerAccess(
      session: session, summary: learner.summary.value, requirement: requirement)

    if isTask, access != .allowed, access != .loadingGoal {
      NavigationStack {
        gate(access).closesTask()
      }
    } else {
      gate(access)
    }
  }

  @ViewBuilder
  private func gate(_ access: LearnerAccess) -> some View {
    switch access {
    case .loadingGoal:
      GoalLoading()
    case .allowed:
      content
    case .unavailable where requirement == .resolvedSession:
      AccountUnavailable()
    case .unavailable:
      AccountUnavailable()
        .barTitleAfterHero(String(localized: title))
    case .restoring where requirement == .resolvedSession:
      ProgressView()
    case .restoring:
      Color.clear
        .barTitleAfterHero(String(localized: title))
    case .visitor, .sessionEnded:
      SignInGate(sessionEnded: access == .sessionEnded)
        .described(by: description)
        .lonePage()
        .barTitleAfterHero(String(localized: title))
    case .noGoal where startsGoalHere:
      goalBox
        .barTitleAfterHero(String(localized: title))
    case .noGoal:
      startGoalGate
        .lonePage()
        .barTitleAfterHero(String(localized: title))
    }
  }

  private var goalDescription: Text {
    Text(
      "Tell us what you want to learn, and we’ll plan your lessons until you get there.",
      tableName: "Navigation",
      comment: "Explains what starting a goal does, on a page that needs one")
  }

  private var startGoalGate: some View {
    ZoonkList {
      Section {
        PageHeader(title, supporting: goalDescription)
      }
      Section {
        StopsLine(
          stops: [
            .init(.later), .init(.later), .init(.later, kind: .review),
            .init(.later, kind: .challenge),
          ],
          next: 0,
          label: Text(
            "Start with a goal", tableName: "Navigation",
            comment: "Title shown instead of a page that needs a goal, to a learner without one")
        )
        .padding(8)
        .listRowBackground(Color.clear)
        .listRowSeparator(.hidden)
      }
    }
    // Main's: the way on is the page's main action, in its bar.
    .bottomBar {
      Button {
        router.showRoot(of: .today)
      } label: {
        Text(
          "New goal", tableName: "Navigation",
          comment: "Opens Today, where the learner starts a goal")
      }
      .buttonStyle(.mainAction)
    }
  }

  /// The box, and under it the Plan's "More" with what needs no goal.
  private var goalBox: some View {
    ZoonkList {
      Section {
        PageHeader(title, supporting: goalDescription)
      }

      GoalStartEntry(part: .box, goal: $goal)

      // Only the Plan starts a goal here; on a phone it leads to Mind maps too, as main's does.
      PlanNoGoalMoreSection()
    }
    .lonePage()
  }
}

struct ShownGoalPage<Content: View>: View {
  @Environment(LearnerSummaryStore.self) private var learner

  @ViewBuilder let content: (LearnerGoal) -> Content

  var body: some View {
    if let goal = learner.summary.value?.shownGoal {
      content(goal)
        .id(goal.id)
    } else {
      GoalLoading()
    }
  }
}

private struct GoalLoading: View {
  @Environment(LearnerSummaryStore.self) private var learner

  var body: some View {
    if case .failed = learner.summary.state {
      PageLoadFailure {
        Label {
          Text(
            "Your goals didn’t load. Try again", tableName: "Navigation",
            comment: "Spoken label of the toolbar button shown when the learner's goals didn't load"
          )
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await learner.summary.refresh()
      }
    } else {
      PageLoading()
    }
  }
}

/// Main's `AuthGate`.
struct SignInGate: View {
  @Environment(AppRouter.self) private var router

  let sessionEnded: Bool

  var body: some View {
    StateMessage {
      Label {
        sessionEnded
          ? Text(
            "You’ve been logged out", tableName: "Navigation",
            comment:
              "Title shown instead of a page that needs an account, to someone whose session ended")
          : Text(
            "Log in to continue", tableName: "Navigation",
            comment: "Title shown instead of a page that needs an account, to someone signed out")
      } icon: {
        Image(systemName: "lock")
      }
    } description: {
      if sessionEnded {
        Text(
          "Log in to get back to your plan.", tableName: "Navigation",
          comment: "Tells someone whose session ended that their plan is still in their account")
      }
    }
    .bottomBar {
      // Their plan is there: a second start would make a new one.
      if !sessionEnded {
        Button {
          router.showRoot(of: .today)
        } label: {
          Text(
            "Build my plan", tableName: "Navigation",
            comment: "Opens Today, where someone without an account starts a goal")
        }
        .buttonStyle(.outline)
      }

      Button {
        router.present(.signIn)
      } label: {
        Text("Log in", tableName: "Navigation", comment: "Opens sign-in")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }
}
