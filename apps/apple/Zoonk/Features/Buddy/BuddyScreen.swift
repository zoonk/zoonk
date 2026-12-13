import SwiftUI

struct BuddyScreen: View {
  @Environment(BuddyStore.self) private var store
  @Environment(LearnerSummaryStore.self) private var summary

  var body: some View {
    Group {
      switch store.status.state {
      case .idle, .loading:
        loading
      case .failed:
        failure { await store.status.refresh() }
      case .loaded where summary.summary.value == nil:
        // Which goal the buddy tutors comes with the summary: wait for it rather than flash the
        // goal start.
        if case .failed = summary.summary.state {
          failure { await summary.summary.refresh() }
        } else {
          loading
        }
      case .loaded(let status):
        BuddyContent(status: status, goalId: tutoredGoalId)
      case .empty:
        EmptyView()
      }
    }
    .loads(store.status, refreshable: false)
  }

  private var loading: some View {
    ProgressView()
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .lonePage()
      .barTitleAfterHero(summary.buddyDisplayName)
  }

  private func failure(retry: @escaping () async -> Void) -> some View {
    PageLoadFailure {
      Label {
        Text("Your buddy", tableName: "Buddy", comment: "Title of the Buddy tab")
      } icon: {
        Image(systemName: "face.smiling")
      }
    } description: {
      Text(
        "Something went wrong. Try again.", tableName: "Buddy",
        comment: "The buddy's day couldn't be read")
    } retry: {
      await retry()
    }
    .barTitleAfterHero(summary.buddyDisplayName)
  }

  private var tutoredGoalId: String? {
    guard let learner = summary.summary.value, let id = learner.activeGoalID,
      let goal = learner.goals.first(where: { $0.id == id }),
      goal.status != .archived, goal.kind != .explain
    else {
      return nil
    }

    return goal.id
  }
}

private struct BuddyContent: View {
  @Environment(BuddyStore.self) private var store
  @Environment(PracticeStore.self) private var practice
  @Environment(TutorStore.self) private var tutor
  @Environment(AppRouter.self) private var router
  @Environment(SessionStore.self) private var session
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(\.tutorPlaces) private var places
  @Environment(\.stacksContent) private var isStacked

  let status: BuddyStatus
  let goalId: String?

  @State private var deleteID: String?
  @State private var deletion = VisitRequest<Bool>()
  @State private var isListShown = false
  @State private var isEditing = false
  @State private var goalDraft = ""
  @State private var faceCue: ActCue<BuddyAct>?
  @ScaledMetric(relativeTo: .caption) private var batteryWidth = 28.0
  /// Says the editor's save failed, while the learner is on the page.
  @State private var saving = VisitRequest<Bool>()

  private var name: String {
    buddyName(kind: status.buddy.kind, name: status.buddy.name)
  }

  private var look: BuddyLook {
    BuddyLook(
      kind: status.buddy.kind, glasses: status.buddy.glasses,
      belt: ProgressBelt(rawValue: status.belt.color) ?? .white, energy: status.energy.current,
      studiedToday: status.energy.studiedToday)
  }

  /// A guest can't ask, so there's nothing to list.
  private var canTalk: Bool {
    session.authenticatedSession != nil && summary.summary.value?.identity.isAnonymous != true
  }

  /// The goal's conversations, for a learner who can ask.
  private var list: Resource<BuddyConversations>? {
    guard canTalk, let goalId else {
      return nil
    }

    return store.conversations(goalId: goalId)
  }

  /// The window's open conversation when it's this goal's.
  private var scope: TutorScope? {
    guard let goalId, let open = router.buddyConversation, open.goalId == goalId else {
      return nil
    }

    return .plan(goalId: goalId, conversationId: open.id)
  }

  private var conversation: TutorConversation? {
    scope.map { tutor.conversation($0) }
  }

  /// Only while it's awake: asleep it naps on, and glowing it's already beaming with its eyes shut,
  /// so a smile would swap its face away.
  private func react(_ act: BuddyAct) {
    guard look.energyState == .awake else { return }
    faceCue = ActCue(id: (faceCue?.id ?? 0) + 1, act: act)
  }

  var body: some View {
    // A pane rather than an inspector: a hidden tab's inspector turns into a sheet over the shown
    // tab when the width turns compact. The conversation keeps its identity as the pane comes and
    // goes, so what it's asking or opening goes on.
    PaneBeside(isAvailable: list != nil, paneEdge: .trailing, primaryShare: 0.55) {
      if let goalId {
        conversationList(goalId: goalId, inSheet: false)
          // A list opened in a sheet before iPhone Duo unfolded gives way to the pane.
          .onAppear { isListShown = false }
      }
    } content: { isBeside in
      thread(listsBeside: isBeside)
        .disabled(deletion.isRunning)
        .overlay { if deletion.isRunning { ProgressView() } }
    }
    .barTitleAfterHero(name)
    .modifier(LoadsList(list: list))
    .alert(
      Text("Delete this conversation?", tableName: "Buddy"),
      isPresented: Binding(
        get: { deleteID != nil }, set: { if !$0 { deleteID = nil } }
      ), presenting: deleteID
    ) { id in
      Button(role: .destructive) {
        remove(id)
      } label: {
        Text("Delete", tableName: "Buddy")
      }
      Button {
        places.open(.memory)
      } label: {
        Text("What \(name) remembers", tableName: "Buddy")
      }
      Button(role: .cancel) {
      } label: {
        Text("Cancel", tableName: "Buddy")
      }
    } message: { _ in
      Text(
        "Messages will be permanently deleted. Your progress, plan and what your buddy remembers will stay.",
        tableName: "Buddy")
    }
    .alert(
      Text("Couldn't delete the conversation. Try again.", tableName: "Buddy"),
      isPresented: Binding(
        get: { deletion.outcome == false }, set: { if !$0 { deletion.outcome = nil } }
      )
    ) {
      Button(role: .cancel) {
      } label: {
        Text("OK", tableName: "Buddy")
      }
    }
    .onChange(of: router.buddyConversation?.id) {
      deleteID = nil
      deletion.outcome = nil
    }
    .sheet(isPresented: $isListShown) {
      if let goalId {
        let list = conversationList(goalId: goalId, inSheet: true)

        NavigationStack {
          list
            .navigationTitle(list.title)
            .navigationBarTitleDisplayMode(.inline)
            .sheetClose { isListShown = false }
        }
        .presentationDetents([.medium, .large])
        .zoonkSheet()
      }
    }
    .sheet(isPresented: $isEditing) {
      // The collection is where its glasses go on, as main's.
      BuddyEditor(
        choice: status.choice, availableGlasses: [],
        save: { choice in saving.run { [store] in await store.save(choice) } }
      )
      .zoonkSheet()
    }
    .onChange(of: conversation?.isAsking ?? false) { _, isAsking in
      if isAsking {
        react(.glance)
      }
    }
    .onChange(of: conversation?.answeringID) { answered, answering in
      let turn = conversation?.turns.last
      if let answered, answering == nil, turn?.id == answered, turn?.status == .completed {
        react(.smile)
      }
    }
    .onDisappear {
      saving.leave()
      deletion.leave()
      deleteID = nil
    }
    .onChange(
      of: BuddyOpening(
        goalId: goalId, request: router.buddyRequest, isOpen: scope != nil,
        list: list.map { BuddyOpening.ListRead($0.state) }),
      initial: true
    ) {
      openConversation()
    }
    // A link to a conversation that isn't this goal's opens the tab as a visit does.
    .onChange(of: isMissing) { _, isMissing in
      if isMissing {
        router.buddyConversation = nil
      }
    }
  }

  /// Not the learner's under this goal, or no conversation at all: one always has a question.
  private var isMissing: Bool {
    guard let conversation, !conversation.isNew, !conversation.isAsking,
      !conversation.hasUnsentQuestion, conversation.askFailure == nil
    else {
      return false
    }

    switch conversation.thread.state {
    case .failed(.notFound): return true
    case .loaded(let page): return page.turns.isEmpty
    default: return false
    }
  }

  private func openConversation() {
    let request = router.buddyRequest
    router.buddyRequest = nil

    guard let goalId else {
      if case .new(let ask?) = request {
        goalDraft = ask
      }

      return
    }

    switch BuddyOpening.next(
      request: request, isOpen: scope != nil, list: list.map { .init($0.state) })
    {
    case .conversation(let id):
      router.buddyConversation = BuddyOpenConversation(goalId: goalId, id: id)
    case .new(let ask):
      startNew(goalId: goalId, ask: ask)
    case nil:
      break
    }
  }

  /// The open one when nothing was asked in it yet; the app names it, and asking makes it.
  private func startNew(goalId: String, ask: String? = nil) {
    let open = conversation.flatMap { $0.isNew ? scope : nil }
    let scope =
      open ?? .plan(goalId: goalId, conversationId: UUID().uuidString.lowercased())
    let conversation = tutor.conversation(scope, isNew: true)

    if case .plan(_, let id) = scope {
      router.buddyConversation = BuddyOpenConversation(goalId: goalId, id: id)
    }

    if let ask {
      conversation.draft = ask
    }
  }

  private func remove(_ id: String) {
    guard let goalId, router.buddyConversation?.id == id, !deletion.isRunning else { return }
    deletion.run { [store, tutor] in
      switch await store.deleteConversation(goalId: goalId, id: id, tutor: tutor) {
      case .done: true
      case .failed: false
      case .obsolete: nil
      }
    } then: { saved in
      guard router.buddyConversation?.id == id, self.goalId == goalId else {
        deletion.outcome = nil
        return
      }
      if saved == true { startNew(goalId: goalId) }
    }
  }

  private func conversationList(goalId: String, inSheet: Bool) -> BuddyConversationList {
    BuddyConversationList(
      goalId: goalId, open: openRow, showsTitle: !inSheet,
      startNew: {
        startNew(goalId: goalId)
        isListShown = false
      },
      select: { id in
        router.buddyConversation = BuddyOpenConversation(goalId: goalId, id: id)
        isListShown = false
      })
  }

  private var openRow: BuddyOpenRow? {
    guard let conversation, case .plan(_, let id) = conversation.scope else {
      return nil
    }

    let questions = conversation.turns + [conversation.asking].compactMap(\.self)

    return BuddyOpenRow(
      id: id,
      asked: questions.first.map { first in
        BuddyOpenRow.Asked(
          title: first.question, lastAskedAt: questions.last?.createdAt ?? first.createdAt)
      })
  }

  /// The learner said something: the buddy shrinks to a face on one row with its name and Energy.
  /// Before that it stands over them in the conversation's head, as main's `BuddyHeader`.
  private var hasAsked: Bool {
    guard let conversation else {
      return goalId == nil
    }

    return !conversation.turns.isEmpty || conversation.asking != nil
  }

  private func thread(listsBeside: Bool) -> some View {
    conversationView(listsBeside: listsBeside)
      .safeAreaBar(edge: .top) {
        if hasAsked, !isStacked {
          compactHeader(listsBeside: listsBeside)
            .listRowEdges()
            .padding(.top, 12)
            .padding(.bottom, 8)
        }
      }
      .pageColumn()
  }

  private func compactHeader(listsBeside: Bool) -> some View {
    AccessibilityStack(spacing: 10, stackedSpacing: 0) {
      HStack(spacing: 10) {
        face
        nameMenu(listsBeside: listsBeside)
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      readouts
    }
  }

  @ViewBuilder
  private func conversationView(listsBeside: Bool) -> some View {
    if let goalId {
      if let scope {
        let mistakes = practice.mistakes(goalId: goalId, fixed: false)

        TutorThreadView(
          scope: scope,
          suggestions: suggestions(mistakes: mistakes.state),
          placeholder: Text(
            "Ask anything", tableName: "Buddy",
            comment: "Placeholder of the buddy's composer: it answers and changes the plan"),
          isPage: true,
        ) {
          greeting(listsBeside: listsBeside)
        }
        // The name is in a lazy row and can leave the tree while reading older messages.
        .headsPage()
        // Another conversation starts at its own end, with nothing of this one's scroll.
        .id(scope)
        .loads(mistakes, refreshable: false)
      } else if case .failed = list?.state {
        PageLoadFailure(inBar: false) {
          Label {
            Text("Your buddy", tableName: "Buddy", comment: "Title of the Buddy tab")
          } icon: {
            Image(systemName: "face.smiling")
          }
        } description: {
          Text(
            "Something went wrong. Try again.", tableName: "Buddy",
            comment: "The buddy conversations couldn't be read")
        } retry: {
          await list?.refresh()
        }
      } else {
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    } else {
      BuddyGoalStart(name: name, goal: $goalDraft) {
        if isStacked {
          compactHeader(listsBeside: listsBeside)
        }
      }
    }
  }

  /// The hello says the buddy is an AI (EU AI Act art. 50; Decreto 12.880/2026 art. 11 for minors).
  private func greeting(listsBeside: Bool) -> some View {
    VStack(alignment: .leading, spacing: 12) {
      if !hasAsked {
        StandingBuddy(look: look, cue: faceCue) {
          nameMenu(listsBeside: listsBeside)
        } energy: {
          readouts
        }
      } else if isStacked {
        compactHeader(listsBeside: listsBeside)
      }

      Text(
        "Hi! I'm \(name), your AI study buddy. Ask me anything, or tell me what to change in your plan.",
        tableName: "Buddy",
        comment: "The buddy's hello at the top of its conversation; the argument is its name"
      )
      .typeStyle(.message)

      if saving.outcome == false {
        FailureLine(
          message: LocalizedStringResource(
            "We couldn't save your buddy. Try again.", table: "Buddy",
            comment: "Saving the buddy failed")
        )
        .typeStyle(.note)
      }

      if !status.buddy.picked {
        Button {
          isEditing = true
        } label: {
          Text(
            "Choose your buddy", tableName: "Buddy",
            comment: "Opens choosing a buddy and its name")
        }
        .buttonStyle(.outline)
      }
    }
    .accessibilityElement(children: .contain)
  }

  /// None until the notebook is read, so the last one doesn't change under the learner's finger.
  private func suggestions(mistakes: LoadState<Components.Schemas.MistakeList>)
    -> [TutorSuggestion]
  {
    let hasMistake: Bool

    switch mistakes {
    case .idle, .loading:
      return []
    case .loaded(let list):
      hasMistake = list.counts.open + list.counts.fixed > 0
    case .empty, .failed:
      hasMistake = false
    }

    return [
      status.today != nil
        ? TutorSuggestion(
          id: "today",
          label: String(
            localized: "Why am I studying this?", table: "Buddy",
            comment: "A question to the buddy, sent with one tap"))
        : TutorSuggestion(
          id: "today",
          label: String(
            localized: "What should I study next?", table: "Buddy",
            comment: "A question to the buddy, sent with one tap")
        ),
      TutorSuggestion(
        id: "known",
        label: String(
          localized: "Can I skip what I already know?", table: "Buddy",
          comment: "A question to the buddy, sent with one tap")),
      hasMistake
        ? TutorSuggestion(
          id: "mistake",
          label: String(
            localized: "Explain my last mistake", table: "Buddy",
            comment: "A question to the buddy, sent with one tap"))
        : TutorSuggestion(
          id: "focus",
          label: String(
            localized: "What should I focus on first?", table: "Buddy",
            comment: "A question to the buddy, sent with one tap")),
    ]
  }

  private var face: some View {
    BuddyCharacter(look: look, crop: .face, cue: faceCue)
      .frame(width: 32, height: 32)
  }

  /// The collection's door beside the Energy, which stays off before the learner has a goal.
  private var readouts: some View {
    FlowLayout(spacing: 20, rowAlignment: .center, rowSpacing: 0) {
      CollectionDoor(collection: status.collection) {
        router.open(.collection)
      }

      if goalId != nil {
        energyButton
      }
    }
  }

  /// Its Energy as a battery, opening the Energy page; a dash before the first lesson.
  private var energyButton: some View {
    Button {
      places.open(.energy)
    } label: {
      HStack(spacing: 8) {
        EnergyBattery(share: (status.energy.current ?? 0) / 100)
          .frame(width: batteryWidth)

        Group {
          if let current = status.energy.current {
            Text(
              (current / 100).formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage))
            )
          } else {
            Text(verbatim: "–").foregroundStyle(.faint)
          }
        }
        .typeStyle(.data)
        .foregroundStyle(.mutedForeground)
        .fixedSize()
      }
      .frame(minHeight: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(
      Text(
        "\(name)'s Energy", tableName: "Buddy",
        comment: "The buddy's Energy; the argument is its name")
    )
    .accessibilityValue(
      status.energy.current.map {
        Text(($0 / 100).formatted(.percent.precision(.fractionLength(0)).locale(.appLanguage)))
      }
        ?? Text(
          "Not yet", tableName: "Progress", comment: "[stat-placeholder] A stat without a value yet"
        )
    )
    .accessibilityAddTraits(.isLink)
  }

  /// The name, opening what's the buddy's own: who it is, its collection, what it remembers, its
  /// weekly summary, and where the list isn't beside the page, the past conversations.
  private func nameMenu(listsBeside: Bool) -> some View {
    Menu {
      menuItems

      if !listsBeside, list?.value != nil {
        Button {
          isListShown = true
        } label: {
          Label {
            Text(
              "Past conversations", tableName: "Buddy",
              comment: "Opens the list of the learner's earlier conversations with their buddy")
          } icon: {
            Image(systemName: "bubble.left.and.bubble.right")
          }
        }
      }
      if let conversation, !conversation.turns.isEmpty, case .plan(_, let id) = conversation.scope {
        Divider()
        Button(role: .destructive) {
          deleteID = id
        } label: {
          Label {
            Text("Delete conversation", tableName: "Buddy")
          } icon: {
            Image(systemName: "trash")
          }
        }
        .disabled(
          deletion.isRunning || conversation.isAsking || conversation.answeringID != nil
            || conversation.turns.contains { $0.status == .running || $0.status == .pending })
      }
    } label: {
      HStack(spacing: 4) {
        Text(name)
          .typeStyle(.section)
          .foregroundStyle(Color(.foreground))
          .lineLimit(1)

        Image(systemName: "chevron.down")
          .typeStyle(.note)
          .fontWeight(.semibold)
          .foregroundStyle(.mutedForeground)
      }
      .frame(minHeight: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .heroTitle()
    .accessibilityAddTraits(.isHeader)
  }

  @ViewBuilder
  private var menuItems: some View {
    Button {
      isEditing = true
    } label: {
      Label {
        status.buddy.picked
          ? Text(
            "Change \(name)", tableName: "Buddy",
            comment: "Opens changing the buddy; the argument is its name")
          : Text(
            "Choose your buddy", tableName: "Buddy",
            comment: "Opens choosing a buddy and its name")
      } icon: {
        Image(systemName: status.buddy.picked ? "pencil" : "face.smiling")
      }
    }

    Button {
      router.open(.collection)
    } label: {
      Label {
        Text(CollectionCopy.title)
      } icon: {
        Image(systemName: "eyeglasses")
      }
    }

    Button {
      places.open(.memory)
    } label: {
      Label {
        Text(
          "What \(name) remembers", tableName: "Buddy",
          comment: "Opens what the buddy remembers; the argument is its name")
      } icon: {
        Image(systemName: "brain")
      }
    }

    Divider()

    Button {
      places.open(.logbook)
    } label: {
      Label {
        Text("Weekly summary", tableName: "Buddy", comment: "Opens the week's logbook")
      } icon: {
        Image(systemName: "calendar")
      }
    }
  }
}

/// Reads the list only for a learner who has one.
private struct LoadsList: ViewModifier {
  let list: Resource<BuddyConversations>?

  func body(content: Content) -> some View {
    if let list {
      content.loads(list, refreshable: false)
    } else {
      content
    }
  }
}

/// Main's `BuddyHeader` before the learner says anything: the whole buddy standing over its name and
/// its Energy.
private struct StandingBuddy<Name: View, Energy: View>: View {
  let look: BuddyLook
  let cue: ActCue<BuddyAct>?
  @ViewBuilder let name: Name
  @ViewBuilder let energy: Energy

  @ScaledMetric(relativeTo: .largeTitle) private var height = 120.0

  var body: some View {
    let ink = BuddyArt(look: look, crop: .ink).viewBox
    let scale = height / BuddyArt(look: look).viewBox.height

    VStack(spacing: 0) {
      BuddyCharacter(look: look, crop: .ink, cue: cue)
        .frame(width: ink.width * scale, height: ink.height * scale)
        .padding(.bottom, 8)
        .accessibilityHidden(true)

      name
      energy
    }
    .frame(maxWidth: .infinity)
  }
}

/// The pairs the learner owns and, once there's one, the challenges won, opening the collection.
private struct CollectionDoor: View {
  let collection: BuddyStatus.CollectionPayload
  let open: () -> Void

  /// What the door shows, read out after its name.
  private var said: Text {
    let pairs = String(
      localized: "\(collection.pairs) pairs of glasses", table: "Buddy",
      comment: "How many pairs of glasses the buddy owns, read out on the collection's button.")
    let wins =
      MedalTier(wins: collection.wins) == nil
      ? nil
      : String(
        localized: "\(collection.wins) challenge wins", table: "Buddy",
        comment: "How many challenges the learner has won, read out on the collection's button.")

    return Text(verbatim: [pairs, wins].compactMap(\.self).joined(separator: ", "))
  }

  @ScaledMetric(relativeTo: .caption) private var medal = 16.0

  var body: some View {
    Button(action: open) {
      HStack(spacing: 16) {
        HStack(spacing: 6) {
          Image(systemName: "eyeglasses")
          Text(collection.pairs, format: .number.locale(.appLanguage))
        }

        if let tier = MedalTier(wins: collection.wins) {
          HStack(spacing: 6) {
            ChallengeMedal(tier: tier)
              .frame(width: medal, height: medal)
            Text(collection.wins, format: .number.locale(.appLanguage))
          }
        }
      }
      .typeStyle(.data)
      .foregroundStyle(.mutedForeground)
      .fixedSize()
      .frame(minHeight: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(CollectionCopy.title))
    .accessibilityValue(said)
    .accessibilityAddTraits(.isLink)
  }
}
