import SwiftUI

enum LearnerAccess {
  case restoring
  case unavailable
  case visitor
  case sessionEnded
  /// Studying without an account, on a page that needs one.
  case guest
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

      if requirement == .ownAccount, summary.identity.isAnonymous {
        self = .guest
      } else {
        self = requirement.isMet(by: summary) ? .allowed : .noGoal
      }
    }
  }
}

/// The screen inside can assume what `requirement` asks for.
struct ShellGate<Content: View>: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session
  @State private var goal = SentGoal(words: "")
  /// A task the learner is in keeps its screen while they sign in: a guest's session ends just before
  /// the account's arrives.
  @State private var isTaskOpen = false

  let requirement: AppRoute.Requirement
  /// The page's own, which its gate keeps; none where the gate is a task's whole screen.
  let title: LocalizedStringResource?
  var description: LocalizedStringResource?
  var startsGoalHere = false
  /// The page opens over everything, so its gate brings the close button its content would.
  var isTask = false
  @ViewBuilder let content: Content

  private var access: LearnerAccess {
    let access = LearnerAccess(
      session: session, summary: learner.summary.value, requirement: requirement)
    let isSignedOut = access == .visitor || access == .sessionEnded

    return isTaskOpen && isSignedOut && session.isWorking ? .allowed : access
  }

  var body: some View {
    let access = access

    Group {
      if isTask, access != .allowed, access != .loadingGoal {
        NavigationStack {
          gate(access).closesTask()
        }
      } else {
        gate(access)
      }
    }
    .onChange(of: isTask && access == .allowed, initial: true) { _, isOpen in
      if isOpen { isTaskOpen = true }
    }
  }

  @ViewBuilder
  private func gate(_ access: LearnerAccess) -> some View {
    switch access {
    case .loadingGoal:
      GoalLoading()
    case .allowed:
      content
    case .unavailable:
      AccountUnavailable()
        .heading(title)
    case .restoring:
      if title == nil {
        ProgressView()
      } else {
        Color.clear
          .heading(title)
      }
    case .visitor:
      signInGate(.logIn)
    case .sessionEnded:
      signInGate(.logInAgain)
    case .guest:
      signInGate(.createAccount)
    case .noGoal:
      if let title {
        Group {
          if startsGoalHere {
            goalBox(title)
          } else {
            startGoalGate(title)
          }
        }
        .heading(title)
      }
    }
  }

  private func signInGate(_ ask: SignInGate.Ask) -> some View {
    SignInGate(ask: ask, page: title.map { .init($0, description) })
      .heading(title)
  }

  private var goalDescription: Text {
    Text(
      "Tell us what you want to learn, and we’ll plan your lessons until you get there.",
      tableName: "Navigation",
      comment: "Explains what starting a goal does, on a page that needs one")
  }

  private func startGoalGate(_ title: LocalizedStringResource) -> some View {
    EmptyPage(title: title, description: goalDescription) {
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
  private func goalBox(_ title: LocalizedStringResource) -> some View {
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

extension View {
  @ViewBuilder
  fileprivate func heading(_ title: LocalizedStringResource?) -> some View {
    if let title {
      barTitleAfterHero(String(localized: title))
    } else {
      self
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

/// Main's `AuthGate`: under the title and line of the page it stands in, or, with no `page`, main's
/// `AuthGateScreen`, a task's whole screen.
struct SignInGate: View {
  struct Page {
    let title: LocalizedStringResource
    let description: LocalizedStringResource?

    init(_ title: LocalizedStringResource, _ description: LocalizedStringResource? = nil) {
      self.title = title
      self.description = description
    }
  }

  /// Whom it speaks to: a visitor, a learner whose session ended, or a guest.
  enum Ask {
    case logIn
    case logInAgain
    case createAccount
  }

  @Environment(AppRouter.self) private var router

  let ask: Ask
  var page: Page?

  private var title: Text {
    switch ask {
    case .logIn:
      Text(
        "Log in to continue", tableName: "Navigation",
        comment: "Title shown instead of a page that needs an account, to someone signed out")
    case .logInAgain:
      Text(
        "You’ve been logged out", tableName: "Navigation",
        comment:
          "Title shown instead of a page that needs an account, to someone whose session ended")
    case .createAccount:
      Text(
        "Create an account to use this page", tableName: "Navigation",
        comment: "Title on a page that needs an account, for someone studying without one")
    }
  }

  @ViewBuilder private var line: some View {
    switch ask {
    case .logIn:
      EmptyView()
    case .logInAgain:
      Text(
        "Log in to get back to your plan.", tableName: "Navigation",
        comment: "Tells someone whose session ended that their plan is still in their account")
    case .createAccount:
      Text(
        "Your plan and progress come with you.", tableName: "Navigation",
        comment: "Under the title: what a guest had before keeps going once they create an account")
    }
  }

  var body: some View {
    Group {
      if let page {
        // One line at most: the gate's own, or else the page's.
        EmptyPage(
          title: page.title, description: ask == .logIn ? page.description.map { Text($0) } : nil
        ) {
          EmptyMessage(title: title, systemImage: "lock") { line }
        }
      } else {
        GateScreen(title: title, symbol: "lock") { line }
          .lonePage()
          .barName(title)
      }
    }
    .bottomBar {
      switch ask {
      case .logIn:
        Button {
          router.showRoot(of: .today)
        } label: {
          Text(
            "Build my plan", tableName: "Navigation",
            comment: "Opens Today, where someone without an account starts a goal")
        }
        .quietAction()
        logIn.buttonStyle(.mainAction).keyboardShortcut(.defaultAction)
      // Their plan is there: a second start would make a new one.
      case .logInAgain:
        logIn.buttonStyle(.mainAction).keyboardShortcut(.defaultAction)
      case .createAccount:
        logIn.quietAction()
        Button {
          router.present(.signIn)
        } label: {
          Text(
            "Create a free account", tableName: "Navigation",
            comment: "Opens sign-up, for someone studying without an account")
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
  }

  private var logIn: some View {
    Button {
      router.present(.signIn)
    } label: {
      Text("Log in", tableName: "Navigation", comment: "Opens sign-in")
    }
  }
}
