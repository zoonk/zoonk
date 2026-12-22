import SwiftUI

/// Writes its questions first when the bank holds too few, only on the learner's tap. A challenge
/// that needs a subscription shows the gate once it's opened.
struct ChallengeScreen: View {
  let planItemId: String
  var sessionId: String?
  var blockId: String?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(SettingsStore.self) private var settings
  @Environment(\.practiceHooks) private var hooks
  @Environment(\.dismiss) private var dismiss
  @State private var currentPlanItemId: String?
  @State private var load: PracticeLoad<Components.Schemas.Challenge> = .loading
  @State private var isStarting = false
  @State private var isStartSlow = false
  @State private var isWriting = false
  @State private var writeLimit: HelpLimit?
  @State private var startProblem: LocalizedStringResource?
  @State private var showsTopics = false
  /// The start in flight: cancelled when the screen goes away, so a closed challenge never opens
  /// its checkpoint or starts the next request later.
  @State private var action: Task<Void, Never>?

  init(planItemId: String, sessionId: String? = nil, blockId: String? = nil) {
    self.planItemId = planItemId
    self.sessionId = sessionId
    self.blockId = blockId
  }

  private var itemId: String { currentPlanItemId ?? planItemId }

  var body: some View {
    NavigationStack {
      Group {
        switch load {
        case .loading:
          PageLoading()
        case .failed(.notFound):
          PracticeRedirect { hooks.navigate(.today) }
        case .failed(let error):
          PracticeLoadFailureView(error: error) { Task { await read() } }
        case .loaded(let challenge):
          if let blockId = callBlockId(challenge) {
            PracticeRedirect {
              dismiss()
              hooks.navigate(.checkpoint(blockId: blockId, sessionId: sessionId))
            }
          } else {
            intro(challenge)
              .barTitleAfterHero(titleString(challenge))
          }
        }
      }
      .studySkipOptions(
        isStarting ? nil : blockId.map { .task(blockID: $0) },
        showsOptions: topicsTitle != nil
      ) {
        if let topicsTitle {
          Button {
            showsTopics = true
          } label: {
            Label {
              Text(topicsTitle)
            } icon: {
              Image(systemName: "checklist")
            }
          }
        }
      }
      .navigationTitle(title)
      .navigationBarTitleDisplayMode(.inline)
      .taskClose {
        PracticeCloseButton { dismiss() }
      }
    }
    .task(id: session.authenticatedSession) { await read() }
    .task { await settings.preferences.load() }
    .sheet(isPresented: $showsTopics) {
      if case .loaded(let challenge) = load, let topicsTitle {
        ChallengeTopicsSheet(title: topicsTitle, topics: challenge.topics) { showsTopics = false }
      }
    }
    .clearsRefusal {
      writeLimit = nil

      // Plus opens it, so the intro is read again once the learner has it.
      if case .loaded(let challenge) = load, isLocked(challenge) {
        run { await read() }
      }
    }
    // Writing the questions shows its own wait, and the start after it is timed afresh.
    .task(id: isStarting && !isWriting) {
      isStartSlow = false

      if isStarting, !isWriting {
        try? await Task.sleep(for: Self.slowStart)
        isStartSlow = !Task.isCancelled
      }
    }
    .announcesStatus(isStartSlow && isStarting && !isWriting ? Self.slowStartLine : nil)
    .onDisappear { action?.cancel() }
  }

  private func intro(_ challenge: Components.Schemas.Challenge) -> some View {
    // Once beaten, the Trickster's checkpoint says how it went, never the rules of a duel already
    // played, as on main.
    let won = challenge.status == .done

    return PracticeTaskLayout(centersContent: challenge.isDuelIntro) {
      if challenge.isDuelIntro {
        DuelIntroStage(
          challenge: challenge, soundsEnabled: settings.preferences.value?.soundsEnabled ?? true
        )
        .celebratesOnce(id: "challenge:\(itemId)")
      } else {
        leadingIntro(challenge, won: won)
      }

      if isLocked(challenge) {
        gateWords
      }

      if isWriting {
        let title = Text("Getting the Trickster ready", tableName: "Practice")
        VStack(alignment: .leading, spacing: 12) {
          title.typeStyle(.sectionTitle).accessibilityAddTraits(.isHeader)
          QuestionWritingMeter(title: title, seconds: 32)
        }
      }

      if isStartSlow, isStarting, !isWriting {
        Text(Self.slowStartLine)
          .typeStyle(.note).foregroundStyle(.mutedForeground)
      }

      if let startProblem {
        FailureLine(message: startProblem).typeStyle(.body)
      }

    } actions: {
      actions(challenge)
    }
    .practiceActionsHidden(!hasActions(challenge))
  }

  /// A call's or an older weekly set's intro: its title, what it is and its facts.
  @ViewBuilder
  private func leadingIntro(_ challenge: Components.Schemas.Challenge, won: Bool) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      Chip(
        Text(
          "Conversation", tableName: "Practice", comment: "Over a practice call's title")
      )
      .padding(.bottom, 2)

      Text(titleString(challenge))
        .typeStyle(.pageTitle)
        .accessibilityAddTraits(.isHeader)
        .heroTitle()

      if !won {
        Text(
          "A live call where you get your point across. Speak or type.", tableName: "Practice",
          comment: "What a language unit's call is."
        )
        .typeStyle(.reading)
        .foregroundStyle(.mutedForeground)
      }
    }

    if !won, let call = challenge.call {
      FactSegments(facts: [
        FactSegments.Fact(text: callLength(minutes: call.minutes, level: call.level.rawValue))
      ])
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
    }
  }

  /// The "…" menu's row for what the challenge asks, which opens in a sheet.
  private var topicsTitle: LocalizedStringResource? {
    guard case .loaded(let challenge) = load, !challenge.topics.isEmpty else {
      return nil
    }

    return challenge.status == .done
      ? LocalizedStringResource(
        "What it asked", table: "Practice",
        comment:
          "Opens a finished Trickster duel's topics. Don't give the Trickster a gender where your language can avoid it."
      )
      : LocalizedStringResource(
        "What it’ll ask", table: "Practice",
        comment:
          "Opens a Trickster duel's topics. Don't give the Trickster a gender where your language can avoid it."
      )
  }

  private var title: Text {
    guard case .loaded(let challenge) = load else {
      return Text(
        "The Trickster", tableName: "Practice", comment: "Title of a Trickster duel.")
    }

    return Text(titleString(challenge))
  }

  @ViewBuilder
  private func actions(_ challenge: Components.Schemas.Challenge) -> some View {
    if isLocked(challenge) {
      PracticeMainButton(
        title: LocalizedStringResource(
          "Subscribe", table: "Practice")
      ) {
        hooks.navigate(.subscription)
      }
    } else if challenge.status == .done, let blockId = challenge.blockId {
      PracticeMainButton(
        title: LocalizedStringResource(
          "See result", table: "Practice")
      ) {
        dismiss()
        hooks.navigate(.checkpoint(blockId: blockId, sessionId: sessionId))
      }
    } else if canStart(challenge) {
      // The gate takes the buttons' place until its day has come, then they take it back.
      OpeningClock(availableAt: writeLimit?.availableAt) { now in
        if let writeLimit, !writeLimit.isOpen(at: now) {
          LimitNotice(limit: writeLimit)
            .frame(maxWidth: .infinity, alignment: .leading)
        }

        if writeLimit?.letsTry(at: now) ?? true {
          PracticeMainButton(
            title: challenge.status == .started
              ? LocalizedStringResource(
                "Continue", table: "Practice")
              : LocalizedStringResource(
                "Start", table: "Practice", comment: "[start-button] Starts a fight or a call."),
            isBusy: isStarting || isWriting
          ) { run { await start(afterWriting: false) } }
        }
      }
    }
  }

  /// A lost fight can be fought again right away.
  private func canStart(_ challenge: Components.Schemas.Challenge) -> Bool {
    [.ready, .started].contains(challenge.status)
  }

  private func isLocked(_ challenge: Components.Schemas.Challenge) -> Bool {
    challenge.locked || challenge.status == .plusRequired
  }

  private func hasActions(_ challenge: Components.Schemas.Challenge) -> Bool {
    isLocked(challenge)
      || canStart(challenge)
      || (challenge.status == .done && challenge.blockId != nil)
  }

  /// A call that has its block opens on the call's own intro, as main's challenge page does.
  private func callBlockId(_ challenge: Components.Schemas.Challenge) -> String? {
    guard challenge.call != nil, challenge.status != .done, !challenge.locked else {
      return nil
    }

    return challenge.blockId
  }

  private func isCall(_ challenge: Components.Schemas.Challenge) -> Bool {
    challenge.call != nil
  }

  private func titleString(_ challenge: Components.Schemas.Challenge) -> String {
    if let call = challenge.call {
      return call.title
        ?? (challenge.status == .done ? challenge.title : String(localized: title(challenge)))
    }
    return String(localized: title(challenge))
  }

  private func title(_ challenge: Components.Schemas.Challenge) -> LocalizedStringResource {
    if isCall(challenge) {
      return LocalizedStringResource(
        "The unit’s call", table: "Practice",
        comment:
          "Title of the call that ends a language unit, before it's written.")
    }

    return challenge.status == .done
      ? LocalizedStringResource(
        "You beat the Trickster!", table: "Practice", comment: "A won Trickster duel.")
      : LocalizedStringResource(
        "Beat the Trickster", table: "Practice", comment: "[label] Title of a Trickster duel.")
  }

  /// A call's gate, shown once the learner opened it: only a call can need a subscription.
  private var gateWords: some View {
    VStack(alignment: .leading, spacing: 4) {
      Text(
        "This call needs a subscription", tableName: "Practice"
      )
      .typeStyle(.body.weight(.semibold))
      Text(
        "Your plan goes on without it.", tableName: "Practice"
      )
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private func run(_ work: @escaping @MainActor () async -> Void) {
    action?.cancel()
    action = Task { await work() }
  }

  private func read() async {
    guard let identity = session.authenticatedSession else { return }

    do {
      let challenge = try await practice.api.challenge(
        token: identity.bearerToken, planItemId: itemId)
      guard session.authenticatedSession == identity else { return }
      load = .loaded(challenge)
    } catch let error as APIError {
      if error == .unauthorized {
        await session.expire(identity)
      } else if session.authenticatedSession != identity || Task.isCancelled {
        return
      }
      load = .failed(error)
    } catch {
      guard !Task.isCancelled else { return }
      load = .failed(.unavailable)
    }
  }

  /// A learner who left (the screen closed, signed out) gets nothing opened or started behind them.
  private func start(afterWriting: Bool) async {
    isStarting = true
    startProblem = nil
    writeLimit = nil
    defer { isStarting = false }

    let planItemId = itemId
    let started = await practice.write(.answered) { identity in
      try await practice.api.startChallenge(
        token: identity.bearerToken, planItemId: planItemId, afterWriting: afterWriting)
    }

    switch started {
    case .done(let start):
      // Closed while the start was answered: nothing opens behind the learner.
      guard !Task.isCancelled else { return }
      dismiss()
      hooks.navigate(.checkpoint(blockId: start.blockId, sessionId: start.sessionId))
    case .refused(.conflict(let code)) where code == "QUESTIONS_NEEDED" && !afterWriting:
      await writeThenStart()
    case .refused(.limit(let limit)):
      writeLimit = limit
    case .refused:
      // Plus, today's study time or the day changed since the intro opened: read it again.
      await read()
    case .failed:
      startProblem = Self.notDone
    case .obsolete:
      break
    }
  }

  /// Follows the run until it ends whether every call succeeded or not, then starts with what was
  /// written.
  private func writeThenStart() async {
    isWriting = true
    defer { isWriting = false }

    let planItemId = itemId
    let written = await practice.write(.answered) { identity in
      if case .generating(let generationId) = try await practice.api.writeChallenge(
        token: identity.bearerToken, planItemId: planItemId)
      {
        try? await practice.api.waitForQuestions(
          token: identity.bearerToken, generationId: generationId)
      }
    }

    switch written {
    case .done:
      guard !Task.isCancelled else { return }
      isWriting = false
      await start(afterWriting: true)
    case .refused(.limit(let limit)):
      writeLimit = limit
    case .refused:
      await read()
    case .failed:
      startProblem = Self.notDone
    case .obsolete:
      break
    }
  }

  /// Past this, a start still running says so (main's `START_BOUNDS.slowMs`).
  private static let slowStart = Duration.seconds(10)

  private static var slowStartLine: String {
    String(
      localized: "Still starting. This is taking longer than usual.", table: "Practice",
      comment: "Starting a fight or a call is taking longer than usual.")
  }

  private static let notDone = LocalizedStringResource(
    "That didn’t go through. Try again in a moment.", table: "Practice",
    comment: "A fight's or a call's start failed.")
}

/// Main's `ChallengeTopics`: a row per area with its topics and how many, or a topic on its own
/// where it has no area.
private struct ChallengeTopicRows: View {
  struct Row: Identifiable {
    let title: String
    let topics: [String]
    let isArea: Bool

    var id: String { "\(isArea):\(title)" }
  }

  let rows: [Row]

  init(topics: [(name: String, area: String?)]) {
    var areas: [String] = []
    var grouped: [String: [String]] = [:]
    var rows: [Row] = []

    for topic in topics {
      guard let area = topic.area else {
        if !rows.contains(where: { !$0.isArea && $0.title == topic.name }) {
          rows.append(Row(title: topic.name, topics: [topic.name], isArea: false))
        }

        continue
      }

      if grouped[area] == nil {
        areas.append(area)
      }

      if grouped[area, default: []].contains(topic.name) == false {
        grouped[area, default: []].append(topic.name)
      }
    }

    self.rows = areas.map { Row(title: $0, topics: grouped[$0] ?? [], isArea: true) } + rows
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      ForEach(rows) { row in
        if row.id != rows.first?.id {
          Rectangle()
            .fill(.border)
            .frame(height: 1)
        }

        ListRow(
          Text(row.title),
          description: row.isArea
            ? Text(row.topics.formatted(.list(type: .and, width: .narrow))) : nil
        ) {
          EmptyView()
        } trailing: {
          if row.isArea {
            Text(
              "\(row.topics.count) topics", tableName: "Practice",
              comment: "How many topics of an area a fight asks about, at the end of its row")
          }
        }
        .lineLimit(2)
        .padding(.vertical, 11)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
      }
    }
  }
}

/// Main's topics sheet from the intro's "…": what the challenge asks, by area.
private struct ChallengeTopicsSheet: View {
  let title: LocalizedStringResource
  let topics: [Components.Schemas.Challenge.TopicsPayloadPayload]
  let close: () -> Void

  var body: some View {
    NavigationStack {
      ScrollView {
        ChallengeTopicRows(topics: topics.map { (name: $0.name, area: $0.subject) })
          .taskColumn(alignment: .leading)
          .padding(.vertical, 8)
      }
      .navigationTitle(Text(title))
      .toolbarTitleDisplayMode(.inline)
      .sheetClose(close)
    }
    .presentationDetents([.medium, .large])
    .zoonkSheet()
  }
}
