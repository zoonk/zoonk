import SwiftUI

enum GoalLimitReason: Equatable, Sendable {
  case dailyExplanations
  case dailyGoals
  case guest
  case activeGoals
  case signUpRequired
  case slowDown
  /// A monthly cap, with when it comes back.
  case monthlyExplanations(HelpLimit)
  case monthlyGoals(HelpLimit)

  var isPlusLimit: Bool {
    if case .monthlyGoals = self {
      return true
    }

    return self == .activeGoals
  }

  /// When a monthly cap's next use comes back.
  var availableAt: Date? {
    switch self {
    case .monthlyGoals(let limit), .monthlyExplanations(let limit): limit.availableAt
    default: nil
    }
  }

  /// The gate takes the start's place until the monthly cap's day has come; then the start is back
  /// and the server decides again.
  func holdsStart(at now: Date) -> Bool {
    isPlusLimit && !(availableAt.map { $0 <= now } ?? false)
  }

  /// Mirrors main's `getGoalLimit`.
  init(_ limit: OnboardingLimit) {
    let help = limit.help

    if limit.tier == "guest" {
      self = .guest
    } else if limit.resource == "activeGoals" {
      self = .activeGoals
    } else if limit.resource == "explanation" {
      self = help.isMonthly ? .monthlyExplanations(help) : .dailyExplanations
    } else {
      self = help.isMonthly ? .monthlyGoals(help) : .dailyGoals
    }
  }

  var message: LocalizedStringResource {
    switch self {
    case .dailyExplanations:
      LocalizedStringResource(
        "No more quick explanations today. More tomorrow, or subscribe to keep going.",
        table: "Onboarding",
        comment: "A free learner asked for as many quick explanations as allowed today")
    case .dailyGoals:
      LocalizedStringResource(
        "No more new goals today. More tomorrow.",
        table: "Onboarding", comment: "The learner started as many goals as allowed today")
    case .guest:
      LocalizedStringResource(
        "Without an account, you study one goal. Create a free account to start another.",
        table: "Onboarding", comment: "A guest can't start another goal")
    case .monthlyExplanations(let limit):
      limit.sentence(.quickExplanations)
    case .monthlyGoals(let limit):
      limit.sentence(.goals)
    case .activeGoals:
      LocalizedStringResource(
        "That’s all the goals you can study at once. Pause one, or subscribe to study more.",
        table: "Onboarding",
        comment:
          "A free learner studies as many goals at once as their plan allows; it's about goals at the same time, not new goals started per day or month. Pausing a goal keeps its progress"
      )
    case .signUpRequired:
      LocalizedStringResource(
        "This needs a free account.", table: "Onboarding",
        comment: "Guests' shared AI budget for the day is spent")
    case .slowDown:
      LocalizedStringResource(
        "You’re starting goals quickly. Try again in a few minutes.", table: "Onboarding",
        comment: "The learner is starting goals too quickly")
    }
  }
}

/// A limit only an account lifts isn't an error: it says why, and creating a free account is the way
/// on.
struct GoalError: Equatable {
  /// Main's `ResumeGoalBar`, for every tier: resuming a paused goal is refused at the goals studied
  /// at once.
  static let resumeLimit = LocalizedStringResource(
    "That’s as many goals as you can study at once. Pause another goal to resume this one.",
    table: "Plan")

  let message: LocalizedStringResource
  var needsAccount = false
  var limit: GoalLimitReason?
  /// Failed on our side, rather than a limit or a pace the message explains.
  var isFailure = false

  /// The entry keeps the words to send again.
  static func starting(_ error: Error) -> GoalError {
    switch error as? OnboardingError {
    case .goalLimit:
      return creating(error)
    case .limit(let limit) where limit.isGoalLimit:
      return creating(error)
    case .limit(let limit) where limit.tier == "guest":
      return GoalError(
        message: LocalizedStringResource(
          "No more new goals today without an account.",
          table: "Onboarding", comment: "A guest sent as many goals as allowed today"),
        needsAccount: true)
    case .limit(let limit) where limit.help.isMonthly:
      return GoalError(message: limit.help.sentence(.goals))
    case .limit(let limit) where limit.tier == "plus":
      return GoalError(
        message: LocalizedStringResource(
          "No more new goals today. More tomorrow.",
          table: "Onboarding", comment: "A subscriber sent as many goals as allowed today"))
    case .limit:
      return GoalError(
        message: LocalizedStringResource(
          "No more new goals today. More tomorrow, or subscribe to keep going.",
          table: "Onboarding", comment: "A free learner sent as many goals as allowed today"))
    case .signUpRequired:
      return GoalError(message: GoalLimitReason.signUpRequired.message, needsAccount: true)
    case .slowDown:
      return GoalError(
        message: LocalizedStringResource(
          "One moment. Try again in a few seconds.", table: "Onboarding",
          comment: "The learner is sending goals too quickly"))
    default:
      return GoalError(
        message: LocalizedStringResource(
          "We couldn’t read your goal. Try again in a moment.", table: "Onboarding",
          comment: "Sending a typed goal failed"), isFailure: true)
    }
  }

  static func creating(_ error: Error) -> GoalError {
    let reason: GoalLimitReason? =
      switch error as? OnboardingError {
      case .goalLimit(let limit), .limit(let limit): GoalLimitReason(limit)
      case .signUpRequired: .signUpRequired
      case .slowDown: .slowDown
      default: nil
      }

    guard let reason else {
      return GoalError(
        message: LocalizedStringResource(
          "We couldn’t save your goal. Try again in a moment.", table: "Onboarding",
          comment: "Creating the confirmed goals failed"), isFailure: true)
    }

    return GoalError(
      message: reason.message,
      needsAccount: reason == .guest || reason == .signUpRequired,
      limit: reason)
  }
}

struct GoalErrorSection: View {
  let error: GoalError
  /// The gate stands in for the screen's start, so it goes once that start is back.
  var replacesStart = false

  var body: some View {
    if let limit = error.limit, limit.isPlusLimit {
      GoalLimitNoticeSection(reason: limit, replacesStart: replacesStart)
    } else if error.needsAccount {
      Section {
        Text(error.message)
          .announcesAlert(String(localized: error.message))

        VStack(spacing: 8) {
          CreateAccountButton()

          LogInButton()
            .buttonStyle(.ghost)
        }
        .rowInsets(.all, 0)
      }
    } else {
      Section {
        FailureLine(message: error.message, reports: error.isFailure ? .line : nil)
      }
    }
  }
}

struct CreateAccountButton: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    Button {
      router.present(.signIn)
    } label: {
      Text(
        "Create a free account", tableName: "Onboarding",
        comment: "Opens sign-up; a guest's plan and progress come with them"
      )
      .frame(maxWidth: .infinity)
    }
    .buttonStyle(.mainAction)
    .controlSize(.large)
    .keepsOffFold()
    .rowInsets(.all, 0)
  }
}

/// Main's `GoalLimitNotice`: the gate a learner meets on trying to start a goal their plan has no
/// room for.
struct GoalLimitNoticeSection: View {
  let reason: GoalLimitReason
  /// The gate stands in for the screen's start, so it goes once that start is back.
  var replacesStart = false

  @Environment(AppRouter.self) private var router

  var body: some View {
    if reason == .activeGoals {
      Section {
        SubscribeGate(
          title: Text(
            "That’s all the goals you can study at once", tableName: "Onboarding",
            comment:
              "A free learner studies as many goals at once as their plan allows; it's about goals at the same time, not new goals started per day or month"
          ),
          line: Text(
            "Pause one in your Plan, or subscribe to study more at once.", tableName: "Onboarding",
            comment: "Pausing a goal keeps its progress")
        ) {
          Button {
            router.showRoot(of: .plan)
          } label: {
            Text(
              "See plan", tableName: "Onboarding",
              comment: "Opens the Plan, whose menu pauses a goal and keeps its progress")
          }
        }
        .announcesAlert(String(localized: reason.message))
      }
    } else if case .monthlyGoals(let limit) = reason {
      OpeningClock(availableAt: limit.availableAt) { now in
        if !replacesStart || reason.holdsStart(at: now) {
          Section {
            LimitNotice(limit: limit, kind: .goals)
              .announcesAlert(String(localized: reason.message))
          }
        }
      }
    }
  }
}

/// Main's `GoalLimitScreen`: a limit only subscribing lifts takes the start's place while it holds.
/// Its words head the screen and `GoalLimitActions` in the bar is the way on, so nothing is left to
/// choose. Nil while the start is open.
struct GoalLimitGate {
  let title: Text
  let line: Text?
  let said: String

  init?(_ limit: GoalLimitReason?, at now: Date, subject: String? = nil) {
    guard let limit, limit.holdsStart(at: now) else {
      return nil
    }

    if case .monthlyGoals(let help) = limit {
      let words = help.words(.goals, now: now)
      title = words.title.map { Text($0) } ?? Text(verbatim: subject ?? "")
      line = words.line.map { Text($0) }
      said = words.said
      return
    }

    title = Text(
      "That’s all the goals you can study at once", tableName: "Onboarding",
      comment:
        "A free learner studies as many goals at once as their plan allows; it's about goals at the same time, not new goals started per day or month"
    )
    line = Text(
      "Pause one in your Plan, or subscribe to study more at once.", tableName: "Onboarding",
      comment: "Pausing a goal keeps its progress")
    said = String(localized: limit.message)
  }
}

/// Main's `GoalLimitBar`: their Plan, where a goal can be paused, then Subscribe as the main action.
struct GoalLimitActions: View {
  let limit: GoalLimitReason

  @Environment(AppRouter.self) private var router

  var body: some View {
    if limit == .activeGoals {
      Button {
        router.showRoot(of: .plan)
      } label: {
        Text(
          "See plan", tableName: "Onboarding",
          comment: "Opens the Plan, whose menu pauses a goal and keeps its progress")
      }
      .quietAction()
    }

    SubscribeButton()
      .buttonStyle(.mainAction)
  }
}
