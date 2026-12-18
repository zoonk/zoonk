import SwiftUI

/// Main's world home: what the learner's decisions carried in their goal (values and records still
/// running), the rules they saved and each decision they kept, which opens its lesson again.
/// Starting over returns the world to its seed and keeps their rules.
struct WorldScreen: View {
  let worldId: String

  @Environment(\.lessonPlayer) private var player
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(AppRouter.self) private var router
  @State private var worlds: Resource<[SituationWorld]>?
  @State private var restart = VisitRequest<Bool>()

  private var goalId: String? { learner.summary.value?.activeGoalID }

  private var goalTitle: String? {
    learner.summary.value?.goals.first { $0.id == goalId }?.displayName
  }

  var body: some View {
    Group {
      if let worlds {
        loaded(worlds)
      } else {
        PageLoading()
      }
    }
    .onChange(of: goalId, initial: true) { open() }
    .onVisitEnd { restart.leave() }
  }

  @ViewBuilder
  private func loaded(_ worlds: Resource<[SituationWorld]>) -> some View {
    Group {
      switch worlds.state {
      case .loaded(let list):
        if let world = list.first(where: { $0.worldId == worldId }) {
          content(world)
        } else {
          NotFoundView()
        }
      case .empty, .failed(.notFound):
        NotFoundView()
      case .failed:
        PageLoadFailure {
          Label {
            Text("Your world", tableName: "Player", comment: "Title of a learner's world page")
          } icon: {
            Image(systemName: "globe")
          }
        } retry: {
          await worlds.refresh()
        }
      case .idle, .loading:
        PageLoading()
      }
    }
    .loads(worlds)
  }

  private func open() {
    guard worlds == nil, let goalId, let player else { return }

    worlds = player.cache.resource(audience: .signedIn) { [api = player.api] session in
      guard let session else { return nil }
      return try await api.worlds(goalId: goalId, token: session.bearerToken)
    }
  }

  private func content(_ world: SituationWorld) -> some View {
    let locale = Locale.appLanguage

    return ZoonkList {
      Section {
        PageHeader(world.title, chip: goalTitle.map { Chip(Text(verbatim: $0)) })
      }

      if !world.values.isEmpty || !world.pending.isEmpty {
        Section {
          ForEach(world.pending, id: \.self) { record in
            ListRow(record.label) {
              EmptyView()
            } trailing: {
              HStack(spacing: 12) {
                RecordDots(done: record.count - record.remaining, total: record.count)
                Text(
                  verbatim: SituationEngine.format(
                    abs(record.amount), unit: record.unit, locale: locale)
                )
                .monospacedDigit()
              }
              .accessibilityElement(children: .ignore)
              .accessibilityLabel(
                Text(
                  "\(record.count - record.remaining) of \(record.count), \(SituationEngine.format(abs(record.amount), unit: record.unit, locale: locale))",
                  tableName: "Player",
                  comment: "How many turns of a running record are done, and its amount"))
            }
          }

          ForEach(world.values, id: \.quantity) { value in
            ListRow(value.label) {
              EmptyView()
            } trailing: {
              Text(verbatim: SituationEngine.format(value.value, unit: value.unit, locale: locale))
                .monospacedDigit()
            }
          }
        } header: {
          SectionTitle(
            Text(
              "Carried over", tableName: "Player",
              comment: "What the learner's earlier decisions left in their world"))
        }
      }

      if !world.rules.isEmpty {
        Section {
          ForEach(world.rules, id: \.slot) { rule in
            Text(verbatim: sentence(rule, locale: locale))
          }
        } header: {
          SectionTitle(Text("My rules", tableName: "Player", comment: "Rules the learner saved"))
        }
      }

      if !world.decisions.isEmpty {
        Section {
          ForEach(world.decisions, id: \.stepId) { decision in
            Button {
              router.open(.lesson(lessonId: decision.lessonId))
            } label: {
              ListRow("\(decision.label) · \(decision.turn)") {
                EmptyView()
              } trailing: {
                Image(systemName: "arrow.counterclockwise")
                  .foregroundStyle(.mutedForeground)
              }
            }
          }
        } header: {
          SectionTitle(
            Text("Decisions", tableName: "Player", comment: "Decisions the learner kept"))
        }
      }

      Section {
        Button {
          startOver(world)
        } label: {
          Label {
            Text("Start over", tableName: "Player", comment: "Returns the world to its start")
          } icon: {
            Image(systemName: "arrow.counterclockwise")
          }
        }
        .disabled(restart.isRunning)
        .frame(maxWidth: .infinity)
      }
    }
    .barTitleAfterHero(world.title)
    .bottomBar {
      Button {
        router.select(.today)
      } label: {
        Text("Continue", tableName: "Player")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  /// The rule as the sentence it was built as, in its parts' order.
  private func sentence(_ rule: SituationWorld.Rule, locale: Locale) -> String {
    [
      "\(rule.beforeTrigger) \(rule.triggerLabel),", rule.beforeAction, rule.actionLabel,
      SituationEngine.format(rule.value, unit: rule.unit, locale: locale), rule.afterAmount ?? "",
    ]
    .filter { !$0.isEmpty }
    .joined(separator: " ")
  }

  private func startOver(_ world: SituationWorld) {
    guard let goalId, let worlds, let player else { return }
    let api = player.api
    let cache = player.cache

    restart.run {
      let result = await cache.mutate(invalidating: []) { identity in
        try await api.restartWorld(
          goalId: goalId, worldId: world.worldId, token: identity.bearerToken)
      }

      guard case .done(let restarted) = result else { return false }
      worlds.update { list in list.map { $0.worldId == restarted.worldId ? restarted : $0 } }
      return true
    }
  }
}

/// A record's turns as dots: filled for each one done, empty for each still to run.
private struct RecordDots: View {
  let done: Int
  let total: Int

  var body: some View {
    HStack(spacing: 6) {
      ForEach(0..<max(total, 0), id: \.self) { index in
        Circle()
          .fill(index < done ? Color(.foreground) : .muted)
          .frame(width: 10, height: 10)
      }
    }
  }
}
