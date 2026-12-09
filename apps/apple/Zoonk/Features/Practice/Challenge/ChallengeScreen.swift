import SwiftUI

/// Writes its questions first when the bank holds too few, only on the learner's tap. A challenge
/// that needs a subscription shows the gate once it's opened.
struct ChallengeScreen: View {
  let planItemId: String
  var sessionId: String?
  var blockId: String?

  @Environment(SessionStore.self) private var session
  @Environment(PracticeStore.self) private var practice
  @Environment(ExamStore.self) private var exam
  @Environment(SettingsStore.self) private var settings
  @Environment(\.practiceHooks) private var hooks
  @Environment(\.dismiss) private var dismiss
  @State private var currentPlanItemId: String?
  @State private var load: PracticeLoad<Components.Schemas.Challenge> = .loading
  @State private var isStarting = false
  @State private var isStartSlow = false
  @State private var isWriting = false
  @State private var writeLimit: HelpLimit?
  @State private var pendingExamChoice: [String]?
  @State private var startProblem: LocalizedStringResource?
  @State private var startFoundPreparing = false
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
          ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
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
    .clearsRefusal { writeLimit = nil }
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
    let won = (challenge.isDuelIntro || isCall(challenge)) && challenge.status == .done

    return PracticeTaskLayout(
      note: startNote(challenge), centersContent: challenge.isDuelIntro
    ) {
      if challenge.isDuelIntro {
        DuelIntroStage(
          challenge: challenge, soundsEnabled: settings.preferences.value?.soundsEnabled ?? true
        )
        .celebratesOnce(id: "challenge:\(itemId)")
      } else if challenge.mock {
        MockIntro(
          challenge: challenge, title: titleString(challenge))
      } else {
        leadingIntro(challenge, won: won)
      }

      if isLocked(challenge) {
        gateWords(challenge)
      }

      if isWriting {
        HStack(spacing: 12) {
          ProgressView()
          VStack(alignment: .leading) {
            Text(
              "Getting your challenge ready", tableName: "Practice"
            )
            .typeStyle(.body.weight(.semibold))
            Text(
              "It starts here when it's ready.", tableName: "Practice",
              comment: "A challenge waits for its questions."
            )
            .typeStyle(.note).foregroundStyle(.mutedForeground)
          }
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

  /// A call's, a mock's or an older weekly set's intro: its title, what it is and its facts.
  @ViewBuilder
  private func leadingIntro(_ challenge: Components.Schemas.Challenge, won: Bool) -> some View {
    VStack(alignment: .leading, spacing: 6) {
      if isCall(challenge), challenge.kind == .weekly {
        Chip(
          Text(
            "Conversation", tableName: "Practice", comment: "Over a weekly practice call's title")
        )
        .padding(.bottom, 2)
      } else if challenge.rematch, challenge.status != .done, !challenge.mock {
        Chip(Text("Rematch", tableName: "Practice", comment: "Over a challenge's second go"))
          .padding(.bottom, 2)
      }

      Text(titleString(challenge))
        .typeStyle(.pageTitle)
        .accessibilityAddTraits(.isHeader)
        .heroTitle()

      if won {
        if let result = challenge.result {
          Group {
            if challenge.call != nil {
              Text(
                "\(result.correct) of \(result.total) goals", tableName: "Practice",
                comment: "How a passed challenge call went, as in “2 of 3 goals”.")
            } else {
              Text(DuelCopy.rightOf(result.correct, total: result.total))
            }
          }
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
        }
      } else {
        Text(description(challenge))
          .typeStyle(.reading)
          .foregroundStyle(.mutedForeground)
      }
    }

    if !won, let meta = meta(challenge) {
      FactSegments(facts: meta)
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
    }

    if let goals = challenge.call?.goals, !goals.isEmpty, !won {
      ChallengeGoalRows(
        goals: goals.map { (label: $0.label, description: $0.description) },
        language: challenge.call?.targetLanguage)
    }
  }

  /// The "…" menu's row for what the challenge asks, which opens in a sheet.
  private var topicsTitle: LocalizedStringResource? {
    guard case .loaded(let challenge) = load, !challenge.mock, !challenge.topics.isEmpty else {
      return nil
    }

    if !challenge.isDuelIntro {
      return LocalizedStringResource(
        "This week's topics", table: "Practice", comment: "Opens a weekly question set's topics.")
    }

    return challenge.status == .done
      ? LocalizedStringResource(
        "What it asked", table: "Practice",
        comment:
          "Opens a finished Trickster duel's topics. Don't give the Trickster a gender where your language can avoid it."
      )
      : LocalizedStringResource(
        "What it'll ask", table: "Practice",
        comment:
          "Opens a Trickster duel's topics. Don't give the Trickster a gender where your language can avoid it."
      )
  }

  private var title: Text {
    guard case .loaded(let challenge) = load else {
      return Text(
        "Challenge", tableName: "Practice", comment: "Names a challenge's screen until it loads")
    }

    return Text(titleString(challenge))
  }

  /// The choice a start needs, or the run writing the paper, over the bar.
  private func startNote(_ challenge: Components.Schemas.Challenge) -> BarNote? {
    guard !isLocked(challenge) else { return nil }

    if let pendingExamChoice {
      return BarNote(WritingLabels.choiceLine(pendingExamChoice), tone: .status)
    }

    guard isPreparing(challenge) else { return nil }

    return BarNote {
      MockPreparingNote(
        title: MockPreparing.title, goalID: challenge.goalId, surface: "scheduledMock",
        read: { [exam, itemId] in
          await exam.mockWriting(goalId: challenge.goalId, planItemId: itemId)
        },
        written: {
          startFoundPreparing = false
          await read()
          return true
        }
      )
    }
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
    } else if pendingExamChoice != nil {
      PracticeMainButton(title: LocalizedStringResource("Choose on Today", table: "Mock")) {
        dismiss()
        hooks.navigate(.today)
      }
    } else if challenge.status == .done || challenge.status == .tried,
      let blockId = challenge.blockId
    {
      if let status = statusLine(challenge) {
        ChallengeStatusLine(status: status)
      }

      PracticeMainButton(
        title: LocalizedStringResource(
          "See result", table: "Practice")
      ) {
        dismiss()
        hooks.navigate(
          challenge.mock
            ? .mock(blockId: blockId, sessionId: sessionId)
            : .checkpoint(blockId: blockId, sessionId: sessionId))
      }
    } else if isPreparing(challenge) {
      PracticeMainButton(title: MockPreparing.keepStudying) {
        dismiss()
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
                "Start", table: "Practice", comment: "[start-button] Starts a challenge."),
            isBusy: isStarting || isWriting
          ) { run { await start(afterWriting: false) } }
        }
      }
    } else if let status = statusLine(challenge) {
      ChallengeStatusLine(status: status)
    }
  }

  private func isPreparing(_ challenge: Components.Schemas.Challenge) -> Bool {
    pendingExamChoice == nil && writeLimit == nil && canStart(challenge)
      && (challenge.access == .preparing || startFoundPreparing)
  }

  /// A lost fight can be fought again right away.
  private func canStart(_ challenge: Components.Schemas.Challenge) -> Bool {
    [.ready, .started, .tried].contains(challenge.status)
  }

  /// Main's footer line: where the challenge stands when there's nothing to start yet.
  private func statusLine(_ challenge: Components.Schemas.Challenge) -> ChallengeStatus? {
    switch challenge.status {
    case .waiting where challenge.questions == 0 && challenge.call == nil && !challenge.mock:
      ChallengeStatus(
        LocalizedStringResource(
          "This challenge isn't ready yet.", table: "Practice",
          comment: "A challenge whose questions aren't there yet."),
        mark: .locked)
    case .upcoming, .queued, .waiting:
      ChallengeStatus(
        LocalizedStringResource(
          "Opens when you finish the lessons before it", table: "Practice",
          comment: "A challenge waiting for the lessons before it."),
        mark: .locked)
    case .ready, .started, .tried, .done, .plusRequired, .unrecognized:
      nil
    }
  }

  private func isLocked(_ challenge: Components.Schemas.Challenge) -> Bool {
    challenge.locked || challenge.status == .plusRequired
  }

  private func hasActions(_ challenge: Components.Schemas.Challenge) -> Bool {
    // Before its day a mock has nothing to do yet: no pinned bar.
    isLocked(challenge)
      || statusLine(challenge) != nil
      || canStart(challenge)
      || ([.done, .tried].contains(challenge.status) && challenge.blockId != nil)
  }

  /// A call that has its block opens on the call's own intro, as main's challenge page does.
  private func callBlockId(_ challenge: Components.Schemas.Challenge) -> String? {
    guard challenge.call != nil, challenge.status != .done, !challenge.locked else {
      return nil
    }

    return challenge.blockId
  }

  private func isCall(_ challenge: Components.Schemas.Challenge) -> Bool {
    challenge.call != nil && !challenge.mock
  }

  private func titleString(_ challenge: Components.Schemas.Challenge) -> String {
    if let title = challenge.call?.title, isCall(challenge),
      challenge.status != .done || challenge.kind == .weekly
    {
      title
    } else {
      String(localized: title(challenge))
    }
  }

  private func title(_ challenge: Components.Schemas.Challenge) -> LocalizedStringResource {
    if challenge.mock, let number = challenge.number {
      return LocalizedStringResource(
        "Mock exam \(number)", table: "Practice", locale: .appLanguage,
        comment: "Title of a numbered mock exam.")
    }

    if isCall(challenge) {
      if challenge.status == .done {
        return LocalizedStringResource(
          "Challenge passed", table: "Practice", comment: "A finished challenge.")
      }

      return LocalizedStringResource(
        "The unit's call", table: "Practice",
        comment:
          "Title of a language goal's challenge, a speaking practice call, before it's written.")
    }

    if challenge.isDuelIntro {
      return challenge.status == .done
        ? LocalizedStringResource(
          "You beat the Trickster!", table: "Practice", comment: "A won phase challenge.")
        : LocalizedStringResource(
          "Beat the Trickster", table: "Practice")
    }

    switch challenge.kind {
    case .unrecognized: return LocalizedStringResource("Challenge", table: "Practice")
    case .weekly:
      return LocalizedStringResource(
        "Challenge", table: "Practice", comment: "Names a challenge's screen until it loads")
    case .finalBoss, .boss:
      return LocalizedStringResource(
        "Mock exam", table: "Practice", comment: "Title of a mock exam challenge.")
    }
  }

  private func description(_ challenge: Components.Schemas.Challenge) -> String {
    if challenge.call != nil {
      return String(
        localized: "A live call where you get your point across. Speak or type.", table: "Practice",
        comment: "What a challenge call is.")
    }

    if challenge.kind == .weekly {
      return String(
        localized: "Questions on what you studied this week.", table: "Practice",
        comment: "What a weekly set of questions asks.")
    }

    let count = challenge.questions.flatMap { $0 > 0 ? $0 : nil }
    let passMark = challenge.passMark.flatMap { $0 > 0 ? $0 : nil }

    if (challenge.recordings ?? 0) > 0 {
      guard let count, let passMark else {
        return String(
          localized: "Questions on recordings, played as in the exam.", table: "Practice",
          comment: "What a listening Trickster duel asks, before its count is known.")
      }

      return String(
        localized:
          "\(count) questions on recordings, played as in the exam. Get \(passMark) right to win.",
        table: "Practice",
        locale: .appLanguage,
        comment: "What a listening Trickster duel asks; then how many right answers win it")
    }

    guard let count, let passMark else {
      return String(
        localized: "Questions on what you just learned.", table: "Practice",
        comment: "What a Trickster duel asks, before its count is known.")
    }

    return String(
      localized: "\(count) questions on what you just learned. Get \(passMark) right to win.",
      table: "Practice", locale: .appLanguage,
      comment: "What a Trickster duel asks; then how many right answers win it")
  }

  /// Main's `TaskMeta`: the facts in mono, then the Brain Power a win brings in its color.
  private func meta(_ challenge: Components.Schemas.Challenge) -> [FactSegments.Fact]? {
    let facts = facts(challenge)
    let points = challenge.reward.brainPower
    let reward =
      points > 0 && !challenge.mock
      ? FactSegments.Fact(
        text: "+\(points.formatted(.number.locale(.appLanguage)))", color: Color(.brainText),
        unit: String(
          localized: "BP", table: "Today",
          comment:
            "Brain Power's short form after an amount, as in “+50 BP”. Use the short form the style guide gives."
        ),
        spoken: String(
          localized: "+\(points) Brain Power", table: "Practice",
          locale: .appLanguage, comment: "A challenge's Brain Power reward."))
      : nil

    guard !facts.isEmpty || reward != nil else {
      return nil
    }

    var line = facts.map { FactSegments.Fact(text: $0) }
    if let reward { line.append(reward) }
    return line
  }

  /// A Trickster duel says its count in its sentence.
  private func facts(_ challenge: Components.Schemas.Challenge) -> [String] {
    var facts: [String] = []

    if challenge.isDuelIntro {
      return facts
    }

    if let call = challenge.call {
      return callFacts(call, passMark: challenge.kind == .weekly ? nil : challenge.passMark)
    }

    if let questions = challenge.questions, questions > 0 {
      facts.append(
        String(
          localized: "\(questions) questions", table: "Practice",
          locale: .appLanguage, comment: "[assessment-count] How many questions a test asks."))
    }

    return facts
  }

  /// Main's `CallIntro` facts.
  private func callFacts(_ call: Components.Schemas.Challenge.CallPayload, passMark: Int?)
    -> [String]
  {
    var facts = [
      String(
        localized: "\(studyDuration(minutes: call.minutes))\u{00A0}· Level \(call.level.rawValue)",
        table: "Voice", comment: "A call's length and level, over its title")
    ]

    if let goals = call.goals {
      facts.append(
        String(
          localized: "\(goals.count) goals", table: "Practice", locale: .appLanguage))
    }

    if let passMark {
      facts.append(
        String(
          localized: "\(passMark) to win", table: "Practice", locale: .appLanguage))
    }

    return facts
  }

  /// The gate's words, shown once the learner opened the challenge.
  @ViewBuilder
  private func gateWords(_ challenge: Components.Schemas.Challenge) -> some View {
    VStack(alignment: .leading, spacing: 4) {
      if challenge.mock {
        Text("Mock exams need a subscription", tableName: "Practice")
          .typeStyle(.body.weight(.semibold))
      } else if challenge.call != nil {
        Text(
          "This call needs a subscription", tableName: "Practice"
        )
        .typeStyle(.body.weight(.semibold))
        Text(
          "Your plan goes on without it.", tableName: "Practice"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      } else {
        Text(
          "You've used your free lessons", tableName: "Practice"
        )
        .typeStyle(.body.weight(.semibold))
        Text(
          "You can still review and practice your mistakes.", tableName: "Practice"
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
      }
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
      } else if session.authenticatedSession != identity {
        return
      }
      load = .failed(error)
    } catch {
      load = .failed(.unavailable)
    }
  }

  /// A learner who left (the screen closed, signed out) gets nothing opened or started behind them.
  private func start(afterWriting: Bool) async {
    isStarting = true
    startProblem = nil
    writeLimit = nil
    pendingExamChoice = nil
    defer { isStarting = false }

    let planItemId = itemId
    let started = await practice.write(.answered) { identity in
      try await practice.api.startChallenge(
        token: identity.bearerToken, planItemId: planItemId, afterWriting: afterWriting)
    }

    switch started {
    case .done(nil):
      startFoundPreparing = true
    case .done(let start?):
      // Closed while the start was answered: nothing opens behind the learner.
      guard !Task.isCancelled else { return }
      dismiss()

      switch start.kind {
      case .unrecognized: break
      case .checkpoint:
        hooks.navigate(.checkpoint(blockId: start.blockId, sessionId: start.sessionId))
      case .mock: hooks.navigate(.mock(blockId: start.blockId, sessionId: start.sessionId))
      }
    case .refused(.conflict(let code)) where code == "QUESTIONS_NEEDED" && !afterWriting:
      await writeThenStart()
    case .refused(.needsExamChoice(let groups)):
      pendingExamChoice = groups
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
      comment: "Starting a challenge is taking longer than usual.")
  }

  private static let notDone = LocalizedStringResource(
    "That didn't go through. Try again in a moment.", table: "Practice",
    comment: "A challenge's start or move failed.")
}

/// Main's `CallGoals`.
private struct ChallengeGoalRows: View {
  let goals: [(label: String, description: String)]
  let language: String?

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      SectionTitle(
        Text(
          "What to get across", tableName: "Voice"))

      ForEach(goals.indices, id: \.self) { index in
        if index > 0 {
          Rectangle()
            .fill(.border)
            .frame(height: 1)
        }

        VStack(alignment: .leading, spacing: 2) {
          Text(goals[index].label)
            .typesettingLanguage(.init(identifier: language ?? ""))
          Text(goals[index].description)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
        .padding(.vertical, 11)
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
      }
    }
  }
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
              comment: "How many topics of an area a challenge asks about, at the end of its row")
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

/// Main's challenge `StatusLine`: where a challenge stands, its mark then its words.
struct ChallengeStatus {
  enum Mark: String {
    /// Lessons that come first.
    case locked = "lock"
  }

  let words: LocalizedStringResource
  let mark: Mark

  init(_ words: LocalizedStringResource, mark: Mark) {
    self.words = words
    self.mark = mark
  }
}

private struct ChallengeStatusLine: View {
  let status: ChallengeStatus

  var body: some View {
    Label {
      Text(status.words)
    } icon: {
      Image(systemName: status.mark.rawValue)
        .accessibilityHidden(true)
    }
    .typeStyle(.note)
    .foregroundStyle(.mutedForeground)
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}
