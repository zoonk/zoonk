import SwiftUI

/// "Get them ready" writes the topic's lesson plan now, from the learner's tap.
struct FarTopicSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.planSheetOpen) private var sheetOpen
  @Environment(PlanStore.self) private var store
  @State private var preparation = VisitRequest<Request>()
  private var request: Request { preparation.outcome ?? .idle }

  let goal: LearnerGoal
  let skillId: String
  let title: String
  /// Its row's line under the title, until the topic turns out to have nothing left to get ready:
  /// a start with nothing to start would be a line with no action.
  let line: Text?

  private enum Request: Equatable {
    case idle
    case limit(HelpLimit)
    case unavailable
    case unreachable
    case writing
  }

  var body: some View {
    let outline = store.outline(goalId: goal.id, skillId: skillId)

    NavigationStack {
      ZoonkList {
        content(outline)
      }
      .announcesStatus(announcement(outline))
      .navigationTitle(Text(title))
      .modifier(Subtitle(text: request == .unavailable ? nil : line))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .loads(outline, refreshable: false)
    }
    .presentationDetents([.medium, .large])
    .onDisappear { preparation.leave() }
  }

  @ViewBuilder
  private func content(_ outline: Resource<SkillOutline>) -> some View {
    switch outline.state {
    case .loaded(let value) where value.status == "ready" && !value.chapters.isEmpty:
      ForEach(value.chapters) { chapter in
        Button {
          sheetOpen?.open(chapterRoute(chapter.chapterId))
        } label: {
          Text(chapter.title)
            .foregroundStyle(.primary)
        }
      }
    case .loaded(let value) where value.status == "writing" || request == .writing:
      writing
        .task(id: request) {
          await follow(outline)
        }
    case .loaded, .empty:
      Section {
        message
          .foregroundStyle(.mutedForeground)

        if request != .unavailable {
          OpeningClock(availableAt: limit?.availableAt) { now in
            Button {
              preparation.run { await ask() }
            } label: {
              if request == .unreachable {
                Text(
                  "Try again", tableName: "Plan", comment: "Asks for a far topic's lessons again")
              } else {
                Text(
                  "Get them ready", tableName: "Plan",
                  comment: "Writes the lessons of a topic that aren't ready yet")
              }
            }
            .disabled(preparation.isRunning || limit?.letsTry(at: now) == false)
          }
        }

        if case .limit(let limit) = request {
          LimitNotice(limit: limit, kind: .previews)
        }
      }
    case .failed:
      Text(
        "These lessons aren't ready yet. Try again later.", tableName: "Plan",
        comment: "A topic whose lessons can't be made ready now"
      )
      .foregroundStyle(.mutedForeground)
    case .idle, .loading:
      ProgressView()
    }
  }

  private var message: Text {
    switch request {
    case .unreachable:
      Text(
        "We couldn't reach the server. Check your connection.", tableName: "Plan",
        comment: "A far topic's lessons couldn't be asked for")
    case .unavailable:
      Text(
        "This topic has no more lessons to get ready.", tableName: "Plan",
        comment: "A far topic the plan has nothing left to write for")
    case .idle, .limit, .writing:
      Text(
        "Getting these lessons ready takes about half a minute.", tableName: "Plan",
        comment: "Explains a topic whose lessons aren't ready yet")
    }
  }

  private var limit: HelpLimit? {
    if case .limit(let limit) = request { limit } else { nil }
  }

  private var writing: some View {
    Label {
      Text(Self.writingLine)
    } icon: {
      ProgressView()
    }
    .foregroundStyle(.mutedForeground)
  }

  private func announcement(_ outline: Resource<SkillOutline>) -> String? {
    switch outline.state {
    case .loaded(let value) where value.status == "ready" && !value.chapters.isEmpty:
      nil
    case .loaded(let value) where value.status == "writing" || request == .writing:
      Self.writingLine
    case .loaded, .empty:
      if case .limit(let limit) = request { limit.words(.previews).said } else { nil }
    case .failed, .idle, .loading:
      nil
    }
  }

  private static var writingLine: String {
    String(
      localized: "Getting your lessons ready…", table: "Plan",
      comment: "A topic's lessons being made ready")
  }

  private func ask() async -> Request? {
    let goalId = goal.id
    let skillId = skillId
    let answer = await store.write { api, token in
      try await api.createOutline(token: token, goalId: goalId, skillId: skillId)
    } changed: { _ in
      false
    }

    return switch answer {
    case .done(.started): .writing
    case .done(.limit(let limit)): .limit(limit)
    case .done(.unavailable): .unavailable
    case .failed: .unreachable
    case .obsolete: nil
    }
  }

  private func follow(_ outline: Resource<SkillOutline>) async {
    while !Task.isCancelled {
      try? await Task.sleep(for: .seconds(4))
      let revision = outline.revision
      await outline.refresh()

      guard outline.revision != revision, let status = outline.value?.status, status != "writing"
      else { continue }

      preparation.outcome = nil

      if status == "ready" {
        store.cache.invalidate([.goals])
      }

      return
    }
  }

  private func chapterRoute(_ chapterId: String) -> AppRoute {
    goal.kind == .language ? .languageUnit(chapterId: chapterId) : .chapter(chapterId: chapterId)
  }
}

private struct Subtitle: ViewModifier {
  let text: Text?

  func body(content: Content) -> some View {
    if let text {
      content.navigationSubtitle(text)
    } else {
      content
    }
  }
}
