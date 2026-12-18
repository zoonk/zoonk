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

    worlds = player.cache.resource(audience: .signedIn, domains: [.worlds]) {
      [api = player.api] session in
      guard let session else { return nil }
      return try await api.worlds(goalId: goalId, token: session.bearerToken)
    }
  }

  private func content(_ world: SituationWorld) -> some View {
    let locale = Locale.appLanguage

    return ZoonkList {
      Section {
        PageHeader(world.title)
      }

      if !world.values.isEmpty || !world.pending.isEmpty {
        Section {
          ForEach(world.pending, id: \.self) { record in
            ListRow(record.label) {
              EmptyView()
            } trailing: {
              HStack(spacing: 12) {
                WorldRecordDots(done: record.count - record.remaining, total: record.count)
                Text(
                  verbatim: SituationEngine.format(
                    abs(record.amount), unit: record.unit, locale: locale)
                )
                .typeStyle(.body)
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
                .typeStyle(.body)
                .monospacedDigit()
            }
          }
        } header: {
          SectionTitle(
            Text(
              "Carried over", tableName: "Player",
              comment:
                "Heads the values and payments a learner's decisions carried into their world"
            ))
        }
      }

      if !world.rules.isEmpty {
        Section {
          ForEach(world.rules, id: \.slot) { rule in
            Text(verbatim: sentence(rule, locale: locale))
          }
        } header: {
          SectionTitle(
            Text(
              "My rules", tableName: "Player",
              comment: "Heads the rules the learner saved in their world"))
        }
      }

      if !world.decisions.isEmpty || !world.dropped.isEmpty {
        Section {
          // A later lesson's choice that stopped applying when an earlier one was replayed.
          ForEach(world.dropped, id: \.stepId) { lesson in
            Button {
              router.open(.lesson(lessonId: lesson.lessonId, replay: lesson.stepId))
            } label: {
              ListRow(Text(verbatim: lesson.lessonTitle).foregroundStyle(.mutedForeground)) {
                EmptyView()
              } trailing: {
                Text("Replay", tableName: "Player", comment: "Plays a dropped lesson again")
                  .typeStyle(.meta)
              }
              .disclosureChevron()
            }
            .foregroundStyle(.primary)
          }

          ForEach(world.decisions, id: \.stepId) { decision in
            Button {
              router.open(.lesson(lessonId: decision.lessonId, replay: decision.stepId))
            } label: {
              ListRow("\(decision.label) · \(decision.turn)")
                .disclosureChevron()
            }
            .foregroundStyle(.primary)
          }
        } header: {
          SectionTitle(
            Text(
              "Decisions", tableName: "Player",
              comment:
                "Heads the decisions the learner kept in their world, each opening its lesson"
            ))
        }
      }

      if !world.decisions.isEmpty || !world.dropped.isEmpty {
        Section {
          VStack(spacing: 8) {
            BusyButton(isBusy: restart.isRunning, icon: .restart) {
              startOver(world)
            } label: {
              Text("Start over", tableName: "Player", comment: "Returns the world to its start")
            }
            .buttonStyle(.ghost)

            if restart.outcome == false {
              FailureLine(
                message: LocalizedStringResource(
                  "That didn’t save. Try again.", table: "Player",
                  comment: "A change couldn't be saved"),
                systemImage: "exclamationmark.circle")
            }
          }
          .frame(maxWidth: .infinity)
        }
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
      let result = await cache.mutate(invalidating: [.worlds]) { identity in
        try await api.restartWorld(
          goalId: goalId, worldId: world.worldId, token: identity.bearerToken)
      }

      guard case .done(let restarted) = result else { return false }
      worlds.update { list in list.map { $0.worldId == restarted.worldId ? restarted : $0 } }
      return true
    }
  }
}
