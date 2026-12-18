import SwiftUI

/// The goal's new lessons, from a country, an audience or an onboarding answer, while they're on
/// their way.
enum GoalRebuild: String, Codable, Sendable {
  case none
  case preparing
  case failed
  /// An account's AI allowance refused it; it works once the day's allowance is back.
  case limitReached
  /// A guest's allowance refused it; making an account starts it again.
  case signUpRequired
}

/// Main's `useRebuildWords`: one set of words for new lessons on their way, on the Plan and on
/// Today alike.
struct RebuildWords {
  let title: LocalizedStringResource
  let body: LocalizedStringResource
}

extension GoalRebuild {
  /// Its run broke, or the learner's allowance refused it.
  var isStopped: Bool {
    switch self {
    case .failed, .limitReached, .signUpRequired: true
    case .none, .preparing: false
    }
  }

  /// Nil while there's nothing to say.
  var words: RebuildWords? {
    let asWas = LocalizedStringResource("Your plan is as it was.", table: "Plan")

    return switch self {
    case .none:
      nil
    case .preparing:
      RebuildWords(
        title: LocalizedStringResource("Getting your new plan ready", table: "Plan"),
        body: LocalizedStringResource("Keep studying this one until then.", table: "Plan"))
    case .failed:
      RebuildWords(
        title: LocalizedStringResource("Your new plan couldn’t be made", table: "Plan"),
        body: asWas)
    case .limitReached:
      RebuildWords(
        title: LocalizedStringResource("Your new plan couldn’t be made today", table: "Plan"),
        body: asWas)
    case .signUpRequired:
      RebuildWords(
        title: LocalizedStringResource("Your new plan needs a free account", table: "Plan"),
        body: asWas)
    }
  }
}

/// A broken run warns; a refusal is a limit, drawn as every limit is.
struct StoppedRebuildMark: View {
  let rebuild: GoalRebuild

  var body: some View {
    if rebuild == .failed {
      Image(systemName: "exclamationmark.triangle")
        .foregroundStyle(.warning)
    } else {
      Image(systemName: "lock")
        .foregroundStyle(.mutedForeground)
    }
  }
}

/// A guest's way on is an account, which starts the new plan; anyone else tries again.
struct StoppedRebuildAction: View {
  let rebuild: GoalRebuild
  let isRetrying: Bool
  /// Replaces opening sign-up here, where the screen must close first.
  var createAccount: (() -> Void)?
  let retry: () -> Void

  var body: some View {
    Group {
      if rebuild == .signUpRequired {
        LimitWayOn(limit: .signUpRequired, createAccount: createAccount)
      } else {
        BusyButton(isBusy: isRetrying, icon: .retry, action: retry) {
          Text("Try again", tableName: "Plan", comment: "Starts preparing the new plan again")
        }
      }
    }
    .buttonStyle(.outline)
    .controlSize(.small)
  }
}

/// Main's notice above the roadmap while the goal's new lessons are written: the old plan stays
/// usable meanwhile, and a rebuild that stopped keeps it.
struct PlanRebuildNotice: View {
  @Environment(LearnerSummaryStore.self) private var learner

  let goalID: String
  let rebuild: GoalRebuild
  /// The Plan's, above its panes; true once the new plan started again.
  let retry: VisitRequest<Bool>

  private var retryFailed: Binding<Bool> {
    Binding(
      get: { retry.outcome == false },
      set: { if !$0 { retry.outcome = nil } })
  }

  var body: some View {
    if let words = rebuild.words {
      Section {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
          Group {
            if rebuild.isStopped {
              StoppedRebuildMark(rebuild: rebuild)
            } else {
              // A spinner has no baseline, so a mark's keeps it on the title's line.
              StoppedRebuildMark(rebuild: .failed)
                .hidden()
                .overlay { ProgressView().controlSize(.small) }
            }
          }
          .markColumn()
          .accessibilityHidden(true)

          VStack(alignment: .leading, spacing: 4) {
            Text(words.title)
              .typeStyle(.rowTitle)
              .foregroundStyle(Color(.foreground))

            Text(words.body)
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)

            if rebuild.isStopped {
              StoppedRebuildAction(
                rebuild: rebuild, isRetrying: retry.isRunning, retry: startAgain
              )
              .padding(.top, 8)
            }
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .noticeCard()
        .listRowSeparator(.hidden)
        .saveFailedAlert(isPresented: retryFailed)
      }
    }
  }

  private func startAgain() {
    retry.run { [learner, goalID] in
      await learner.retryRebuild(goalID: goalID)
    }
  }
}
