import SwiftUI

/// Main's Speaking: the call to make now on the cover Learn draws, then one row for each other
/// thing to do, every one of them on a page of its own.
struct SpeakingScreen: View {
  @Environment(VoiceServices.self) private var voice

  var body: some View {
    ShownGoalPage { goal in
      let calls = voice.unitCalls(goalId: goal.id)

      ZoonkList {
        Section { PageHeader(AppTab.speaking.title) }

        switch calls.state {
        case .idle, .loading: ProgressView()
        case .empty, .failed(.notFound): NotFoundView()
        case .failed: GoalLoadFailure { await calls.refresh() }
        case .loaded(let value): SpeakingChoices(calls: value)
        }
      }
      .loads(calls)
      .fillsPageRoom()
      .lonePage()
    }
    .barTitleAfterHero(String(localized: AppTab.speaking.title))
  }
}

private struct SpeakingChoices: View {
  @Environment(AppRouter.self) private var router

  let calls: UnitCalls

  private var current: Components.Schemas.UnitCall? { calls.current?.value1 }

  var body: some View {
    OpeningClock(availableAt: calls.call.limit?.availableAt) { now in
      let limit = calls.call.helpLimit.flatMap { $0.isOpen(at: now) ? nil : $0 }
      let canCall = !calls.call.paused && limit == nil

      Section {
        CoverShelf {
          NextCover(cover: cover(limit: limit, now: now)) {
            if let limit, !calls.call.paused {
              HeldCoverActions(limit: limit)
            } else if canCall {
              start
            }
          }
        }
      }
      .listRowSeparator(.hidden)

      Section {
        if canCall, current != nil {
          call(.personal(goalId: calls.goalId, scenarioId: nil)) {
            ListRow(
              Text(
                "Choose another topic", tableName: "Voice",
                comment: "Opens the page where the learner says what to talk about in a voice call")
            ) { RowSymbol("pencil") }
          }
        }

        if calls.hasPaper {
          PageLink(route: .speakingExam) {
            ListRow(Text(SpeakingExamScreen.title)) { RowSymbol(AppTab.exam.systemImage) }
          }
        }

        if canCall, let mock = calls.mock?.value1, mock != .unrecognized {
          call(.speakingMock(goalId: calls.goalId)) {
            ListRow(
              mock == .ielts
                ? Text("IELTS speaking mock", tableName: "Voice")
                : Text("TOEFL speaking mock", tableName: "Voice")
            ) { RowSymbol(AppTab.mockExam.systemImage) }
          }
        }

        if calls.finished > 0 {
          PageLink(route: .speakingCalls) {
            ListRow(Text(SpeakingCallsScreen.title)) {
              RowSymbol(AppTab.lessons.systemImage)
            } trailing: {
              Text(calls.finished, format: .number)
            }
          }
        }
      }
    }
  }

  private var title: String {
    guard let current else { return String(localized: CallPreview.topicQuestion) }
    guard let character = current.character else { return current.title }
    return UnitCallName(characterName: character, scenarioTitle: nil).title
  }

  private var situation: String {
    guard let current else { return "" }
    return current.situation ?? String(localized: CallPreview.aboutUnit)
  }

  private func cover(limit: HelpLimit?, now: Date) -> StudyCover {
    let art = StudyCover.Art.activity(.conversation)

    if calls.call.paused {
      return StudyCover(
        art: art, title: String(localized: CallsPaused.title),
        line: String(localized: CallsPaused.line))
    }

    let line =
      if let limit, !limit.needsAccount { limit.words(.callTime, now: now).said } else { situation }
    return StudyCover(art: art, title: title, line: line)
  }

  private var start: some View {
    Button {
      router.open(
        .call(
          current.map { .practice(chapterId: $0.chapterId, goalId: calls.goalId) }
            ?? .personal(goalId: calls.goalId, scenarioId: nil)))
    } label: {
      Text(
        "Start", tableName: "Voice", comment: "[start-button] Button that starts a voice call")
    }
    .accessibilityValue(Text(verbatim: title))
    // main-action-in-page -- The call to make now starts from under its picture.
    .buttonStyle(.mainAction)
    .keyboardShortcut(.defaultAction)
  }

  private func call(_ source: CallSource, @ViewBuilder label: () -> some View) -> some View {
    Button {
      router.open(.call(source))
    } label: {
      label().disclosureChevron()
    }
  }
}
