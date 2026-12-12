import SwiftUI

enum LearnerAccess {
  case restoring
  case unavailable
  case visitor
  case sessionEnded
  /// Summary not read yet: screens load as for a learner with a goal.
  case signedIn
  case noGoal
  case learner

  @MainActor
  init(session: SessionStore, summary: LearnerSummary?) {
    switch session.state {
    case .restoring where session.authenticatedSession == nil:
      self = .restoring
    case .unavailable:
      self = .unavailable
    case .signedOut(let sessionEnded):
      self = sessionEnded ? .sessionEnded : .visitor
    // A restored token reads as signed in while launch validates it.
    case .restoring, .signedIn:
      guard let summary else {
        self = .signedIn
        return
      }

      self = summary.followedGoals.isEmpty ? .noGoal : .learner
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
  @ViewBuilder let content: Content

  var body: some View {
    let access = LearnerAccess(session: session, summary: learner.summary.value)

    switch (requirement, access) {
    case (.resolvedSession, .unavailable):
      NavigationStack {
        AccountUnavailable().closesTask()
      }
    case (.resolvedSession, .restoring):
      ProgressView()
    case (.none, _), (.resolvedSession, _), (_, .signedIn), (_, .learner), (.account, .noGoal):
      content
    case (_, .unavailable):
      AccountUnavailable()
        .barTitleAfterHero(String(localized: title))
    case (_, .restoring):
      Color.clear
        .barTitleAfterHero(String(localized: title))
    case (_, .visitor), (_, .sessionEnded):
      SignInGate(sessionEnded: access == .sessionEnded)
        .described(by: description)
        .lonePage()
        .barTitleAfterHero(String(localized: title))
    case (.goal, .noGoal) where startsGoalHere:
      goalBox
        .barTitleAfterHero(String(localized: title))
    case (.goal, .noGoal):
      startGoalGate
        .described(by: description)
        .lonePage()
        .barTitleAfterHero(String(localized: title))
    }
  }

  private var startGoalGate: some View {
    StateMessage {
      Label {
        Text(
          "Start with a goal", tableName: "Navigation",
          comment: "Title shown instead of a page that needs a goal, to a learner without one")
      } icon: {
        Image(systemName: "target")
      }
    } description: {
      Text(
        "Tell us what you want to learn, and we'll plan your lessons until you get there.",
        tableName: "Navigation",
        comment: "Explains what starting a goal does, on a page that needs one")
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

  /// An open book faces the box with the goal's examples, as Today's first goal does; the box keeps
  /// what's typed in it as they come and go. Under it, the Plan's "More" with what needs no goal.
  private var goalBox: some View {
    PaneBeside(atHingeOnly: true, paneEdge: .trailing, primaryShare: 0.55) {
      ZoonkList {
        GoalStartEntry(part: .examples, goal: $goal)
      }
    } content: { _ in
      ZoonkList {
        Section {
          PageHeader(
            title,
            supporting: Text(
              "Tell us what you want to learn, and we'll plan your lessons until you get there.",
              tableName: "Navigation",
              comment: "Explains what starting a goal does, on a page that needs one"))
        }

        GoalStartEntry(part: .box, goal: $goal)

        // Only the Plan starts a goal here; on a phone it leads to Mind maps too, as main's does.
        PlanNoGoalMoreSection()
      }
    }
  }
}

struct ShownGoalPage<Content: View>: View {
  @Environment(LearnerSummaryStore.self) private var learner

  @ViewBuilder let content: (LearnerGoal) -> Content

  var body: some View {
    if let goal = learner.summary.value?.shownGoal {
      content(goal)
        .id(goal.id)
    } else if case .failed = learner.summary.state {
      PageLoadFailure {
        Label {
          Text(
            "Your goals didn't load. Try again", tableName: "Navigation",
            comment: "Spoken label of the toolbar button shown when the learner's goals didn't load"
          )
        } icon: {
          Image(systemName: "wifi.exclamationmark")
        }
      } retry: {
        await learner.summary.refresh()
      }
    } else {
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .lonePage()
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
            "You've been logged out", tableName: "Navigation",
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
    } actions: {
      Button {
        router.present(.signIn)
      } label: {
        Text("Log in", tableName: "Navigation", comment: "Opens sign-in")
      }
      .buttonStyle(.mainAction)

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
    }
  }
}
