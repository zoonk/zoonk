import SwiftUI

/// Main's Your calls: the finished calls, newest first. Before the first one there's only Speaking.
struct SpeakingCallsScreen: View {
  @Environment(VoiceServices.self) private var voice

  static let title = LocalizedStringResource(
    "Your calls", table: "Voice", comment: "Past calls and feedback")

  var body: some View {
    ShownGoalPage { goal in
      let history = voice.callHistory(goalId: goal.id)

      if history.value?.items.isEmpty == true {
        SpeakingScreen()
      } else {
        PastCalls(goalId: goal.id, history: history)
      }
    }
  }
}

private struct PastCalls: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router
  @State private var more = VisitRequest<Bool>()

  let goalId: String
  let history: Resource<CallHistory>

  var body: some View {
    ZoonkList {
      Section { PageHeader(SpeakingCallsScreen.title) }

      switch history.state {
      case .idle, .loading: ProgressView()
      case .empty, .failed(.notFound): NotFoundView()
      case .failed: GoalLoadFailure { await history.refresh() }
      case .loaded(let page): Section { calls(page) }
      }
    }
    .loads(history)
    .lonePage()
    .barTitleAfterHero(String(localized: SpeakingCallsScreen.title))
    .onVisitEnd { more.leave() }
  }

  @ViewBuilder private func calls(_ page: CallHistory) -> some View {
    ForEach(page.items, id: \.conversationId) { call in
      Button {
        router.open(.conversation(conversationId: call.conversationId))
      } label: {
        ListRow(
          call.activity.map { speakingTaskActivity($0, officialName: call.title) } ?? call.title,
          descriptionFacts: [call.character, PlanDate.moment(call.endedAt)]
        ) {
          EmptyView()
        } trailing: {
          CallStanding(call: call)
        }
        .disclosureChevron()
      }
    }

    if page.nextCursor != nil {
      BusyButton(isBusy: more.isRunning) {
        more.run { await voice.moreCalls(goalId: goalId) }
      } label: {
        if more.outcome == false {
          Text("Try again", tableName: "Voice", comment: "Loads calls again")
        } else {
          Text("Show more", tableName: "Voice", comment: "Shows more calls")
        }
      }
    }
  }
}

private struct CallStanding: View {
  let call: Components.Schemas.PastCall

  var body: some View {
    if let low = call.bandLow, let high = call.bandHigh {
      Text(verbatim: SpeakingMockSteps.band(low: low, high: high))
    } else if let score = levelScore(atLevel: call.atLevel, rated: call.rated, level: call.level) {
      Text(verbatim: score)
    }
  }
}

/// How many of the rated criteria reach the exam's level; nil without a rating.
func levelScore(atLevel: Int?, rated: Int?, level: String) -> String? {
  guard let atLevel, let rated, rated > 0 else { return nil }
  let count = String(localized: "\(atLevel) of \(rated)", table: "DesignSystem")
  return [level, count].joined(separator: " · ")
}
