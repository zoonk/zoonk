import SwiftUI

/// "Get them ready" writes the topic's lesson plan now, from the learner's tap.
struct FarTopicSheet: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.planSheetOpen) private var sheetOpen
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(PlanStore.self) private var store
  @State private var preparation = VisitRequest<Request>()
  private var request: Request { preparation.outcome ?? .idle }

  let goal: LearnerGoal
  let skillId: String
  let title: String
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
        VStack(alignment: .leading, spacing: 4) {
          Text(title)
            .typeStyle(.sheetTitle)
            .accessibilityAddTraits(.isHeader)
          if outline.value?.isReady == true {
            Text(AppTab.lessons.title).typeStyle(.body).foregroundStyle(.mutedForeground)
          } else if request != .unavailable, let line {
            line.typeStyle(.body).foregroundStyle(.mutedForeground)
          }
        }
        .listRowSeparator(.hidden)
        content(outline)
      }
      .announcesStatus(announcement(outline))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose { dismiss() }
      .loads(outline, refreshable: false)
    }
    .presentationDetents(dynamicTypeSize.isAccessibilitySize ? [.large] : [.medium, .large])
    .onDisappear { preparation.leave() }
  }

  @ViewBuilder
  private func content(_ outline: Resource<SkillOutline>) -> some View {
    switch outline.state {
    case .loaded(let value) where value.isReady:
      Text(Self.readyLine)
        .typeStyle(.rowTitle)
        .listRowSeparator(.hidden)
      ForEach(value.chapters) { chapter in
        Button {
          sheetOpen?.open(chapterRoute(chapter.chapterId))
        } label: {
          ListRow(chapter.title) {
            Image(systemName: "book")
              .accessibilityHidden(true)
          }
          .disclosureChevron()
          .paddedAsDividedRow()
        }
        .padsItselfAsDividedRow()
      }
    case .loaded(let value) where value.status == "writing" || request == .writing:
      writing
        .task(id: request) {
          await follow(outline)
        }
    case .loaded, .empty:
      requestSection(request) { await ask() }
    case .failed:
      requestSection(.unreachable) {
        await outline.refresh()
        return nil
      }
    case .idle, .loading:
      ProgressView()
    }
  }

  private func requestSection(
    _ state: Request, action: @escaping @MainActor () async -> Request?
  ) -> some View {
    let limit: HelpLimit? = if case .limit(let limit) = state { limit } else { nil }

    return Section {
      message(state)
        .foregroundStyle(.mutedForeground)

      if state != .unavailable {
        OpeningClock(availableAt: limit?.availableAt) { now in
          Button {
            preparation.run(action)
          } label: {
            if state == .unreachable {
              Text(
                "Try again", tableName: "Plan",
                comment: "Retries the failed read or request for a far topic")
            } else {
              Text(
                "Get them ready", tableName: "Plan",
                comment: "Writes the lessons of a topic that aren't ready yet")
            }
          }
          .disabled(preparation.isRunning || limit?.letsTry(at: now) == false)
        }
      }

      if let limit {
        LimitNotice(limit: limit, kind: .previews)
      }
    }
  }

  private func message(_ state: Request) -> Text {
    switch state {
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
    case .loaded(let value) where value.isReady:
      Self.readyLine
    case .loaded(let value) where value.status == "writing" || request == .writing:
      Self.writingLine
    case .loaded, .empty:
      if case .limit(let limit) = request { limit.words(.previews).said } else { nil }
    case .failed, .idle, .loading:
      nil
    }
  }

  private static var readyLine: String {
    String(
      localized: "Ready to start", table: "Onboarding",
      comment: "Above the chapters that hold the lessons the learner asked for")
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
      guard !Task.isCancelled else { return }
      let revision = outline.revision
      await outline.refresh()

      guard !Task.isCancelled, outline.revision != revision, let status = outline.value?.status,
        status != "writing"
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

extension SkillOutline {
  fileprivate var isReady: Bool { status == "ready" && !chapters.isEmpty }
}
