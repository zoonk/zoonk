import SwiftUI

/// Never shows its owner or their progress. The owner is sent to their own Plan.
struct PlanLinkScreen: View {
  let planId: String

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  @State private var isStarting = false
  @State private var error: GoalError?
  @State private var goalID: String?
  @State private var naming: TextEditing?
  @State private var startTask: Task<Void, Never>?

  var body: some View {
    let resource = onboarding.planLink(id: planId)

    NavigationStack {
      if let goalID {
        GoalSetupContent(goalID: goalID)
      } else {
        Group {
          switch resource.state {
          case .loaded(let link):
            plan(link)
              .onAppear {
                // The owner goes to their own Plan, as main redirects them before counting.
                if link.owner?.goalId == nil {
                  UsageAnalytics.track(.planLinkOpened(planID: planId))
                }
              }
          case .failed(.notFound):
            StateMessage {
              Label {
                Text(
                  "This plan isn’t available", tableName: "PlanLink",
                  comment: "A shared plan link that doesn't exist")
              } icon: {
                Image(systemName: "link")
              }
            }
            .lonePage()
          case .failed:
            PageLoadFailure {
              Text(
                "We couldn’t load this plan", tableName: "PlanLink",
                comment: "A shared plan failed to load")
            } retry: {
              await resource.refresh()
            }
          case .idle, .loading, .empty:
            PageLoading()
          }
        }
        .closesTask()
        .barName(title(resource.value))
      }
    }
    .loads(resource, settings.allowance, refreshable: false)
    .editTextSheet($naming)
    .onDisappear {
      startTask?.cancel()
    }
    .onChange(of: resource.value?.owner?.goalId) { _, ownGoal in
      if ownGoal != nil {
        router.showRoot(of: .plan)
      }
    }
  }

  private func title(_ link: Components.Schemas.PlanLink?) -> Text {
    if let subject = link?.outline.subject?.title {
      Text(
        "A plan for \(subject)", tableName: "PlanLink",
        comment: "Names a shared plan's screen; the argument is its subject")
    } else {
      Text("A study plan", tableName: "PlanLink", comment: "A shared plan without a subject")
    }
  }

  @ViewBuilder
  private func plan(_ link: Components.Schemas.PlanLink) -> some View {
    if let allowance = settings.allowance.value, allowance.tier != .guest,
      allowance.goalStartLimit == .activeGoals,
      let goals = learner.summary.value?.activeFollowedGoals
    {
      planAtLimit(link, goals: goals)
    } else {
      planToStart(link)
    }
  }

  private func header(_ link: Components.Schemas.PlanLink, describes: Bool) -> some View {
    let outline = link.outline

    return VStack(alignment: .leading, spacing: 24) {
      PageHeader(
        title(outline),
        chip: Chip(
          Text(
            "Shared plan", tableName: "PlanLink",
            comment: "Over the title of a study plan someone else shared with the reader."),
          systemImage: "person.2"),
        supporting: describes ? outline.subject?.description.map { Text($0) } : nil)

      if outline.estimatedMinutes != 0 {
        PlanLinkReadout(
          estimatedMinutes: outline.estimatedMinutes, lessons: outline.lessons,
          topics: outline.topics.count)
      }
    }
  }

  private func title(_ outline: Components.Schemas.PlanLink.OutlinePayload) -> Text {
    outline.subject.map { Text($0.title) }
      ?? Text("A study plan", tableName: "PlanLink", comment: "A shared plan without a subject")
  }

  /// Main's `SharedPlanAtLimit`: the learner's goals fill every slot, so they show with this plan
  /// as the dashed one that doesn't fit.
  private func planAtLimit(
    _ link: Components.Schemas.PlanLink, goals: [LearnerGoal]
  ) -> some View {
    let name =
      link.outline.subject?.title
      ?? String(
        localized: "A study plan", table: "PlanLink", comment: "A shared plan without a subject")

    return ZoonkList {
      Section {
        header(link, describes: false)
      }

      Section {
        GoalSlots(goals: goals, waiting: name)
      } header: {
        SectionTitle(
          Text("Your goals", tableName: "PlanLink", comment: "Over the goals that fill every slot"))
      }

      topicsSection(link.outline)
    }
    .bottomBar {
      SubscribeButton()
        .buttonStyle(.outline)

      Button {
        router.present(.makeRoomForPlan(name))
      } label: {
        makeRoomTitle
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  private func planToStart(_ link: Components.Schemas.PlanLink) -> some View {
    let outline = link.outline

    return ZoonkList {
      Section {
        header(link, describes: true)

        OpeningClock(availableAt: error?.limit?.availableAt) { now in
          if let gate = GoalLimitGate(error?.limit, at: now) {
            // Main's: a start the limit would refuse again leaves the screen to its words and ways on.
            GateWords(title: gate.title, line: gate.line)
              .announcesAlert(gate.said)
              .listRowSeparator(.hidden)
          } else {
            Text(
              "You get your own plan for the same goal. It starts from what you already know.",
              tableName: "PlanLink"
            )
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .listRowSeparator(.hidden)
          }
        }
      }

      topicsSection(outline)
    }
    .bottomBar(
      note: error.flatMap {
        $0.limit?.isPlusLimit == true
          ? nil : BarNote($0.message, reports: $0.isFailure ? .line : nil)
      }
    ) {
      OpeningClock(availableAt: error?.limit?.availableAt) { now in
        if let limit = error?.limit, GoalLimitGate(limit, at: now) != nil {
          GoalLimitActions(limit: limit)
        } else if error?.needsAccount == true {
          CreateAccountButton()
        } else {
          BusyButton(isBusy: isStarting, action: { start(outline) }) {
            Text(
              "Start my own plan", tableName: "PlanLink",
              comment: "Starts the learner's own plan from a shared one")
          }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
        }
      }
    }
  }

  private func topicsSection(_ outline: Components.Schemas.PlanLink.OutlinePayload) -> some View {
    Section {
      SharedPlanPath(
        stages: outline.stages, showsLessonCounts: outline.estimatedMinutes == nil)
    } header: {
      SectionTitle(
        Text(
          "What’s in it", tableName: "PlanLink",
          comment: "Over a shared plan's numbered stages and the topics each one holds")
      )
    }
  }

  /// A plan on a private course has no name to start from, so the learner names their goal.
  private func start(_ outline: Components.Schemas.PlanLink.OutlinePayload) {
    guard outline.subject == nil else {
      start(title: nil)
      return
    }

    naming = TextEditing(
      title: Text("What’s your goal?", tableName: "Onboarding"),
      label: Text("Your goal", tableName: "Buddy", comment: "The goal field for VoiceOver"),
      limit: goalNameLimit, value: ""
    ) { name in
      start(title: name)
      return true
    }
  }

  private func start(title: String?) {
    guard !isStarting else {
      return
    }

    isStarting = true
    error = nil

    startTask = Task {
      defer { isStarting = false }

      do {
        let started = try await onboarding.startFromPlanLink(id: planId, title: title)

        if started.isNew {
          goalID = started.goalID
        } else {
          router.showRoot(of: .plan)
        }
      } catch is CancellationError {
      } catch {
        // A limit says itself, as everywhere a goal starts.
        let refused = GoalError.creating(error)

        self.error =
          refused.limit != nil
          ? refused
          : GoalError(
            message: LocalizedStringResource(
              "That didn’t work. Try again in a moment.", table: "PlanLink",
              comment: "Starting from a shared plan failed"), isFailure: true)
      }
    }
  }
}

private struct PlanLinkReadout: View {
  let estimatedMinutes: Int?
  let lessons: Int
  let topics: Int

  var body: some View {
    ViewThatFits(in: .horizontal) {
      HStack(alignment: .lastTextBaseline) {
        lessonCount
        Spacer(minLength: 16)
        count
      }

      VStack(alignment: .leading, spacing: 4) {
        lessonCount
        count
      }
    }
    .accessibilityElement(children: .combine)
  }

  private var lessonCount: FigureLine {
    FigureLine(
      AttributedString(
        localized: "**\(lessons)** lessons", table: "PlanLink",
        comment:
          "How many lessons a shared plan holds, its number drawn large. One and many differ only in the noun's number"
      ))
  }

  @ViewBuilder
  private var count: some View {
    if let estimatedMinutes {
      BigQuantity(
        catalogDurationText(minutes: estimatedMinutes), style: .pageTitle.monospacedDigit())
    } else {
      FigureLine(
        AttributedString(
          localized: "**\(topics)** topics", table: "PlanLink",
          comment: "How many topics a shared plan has, its number drawn large"),
        figure: .pageTitle.monospacedDigit())
    }
  }
}

/// Main's goal slots: the learner's goals as marks with their names, and the one there's no room
/// for dashed beside them.
private struct GoalSlots: View {
  let goals: [LearnerGoal]
  let waiting: String

  @ScaledMetric(relativeTo: .body) private var slot = 56.0

  var body: some View {
    LazyVGrid(columns: [GridItem(.adaptive(minimum: slot + 16), spacing: 12)], spacing: 16) {
      ForEach(goals) { goal in
        item(title: goal.displayName, flag: goal.languageFlag.flatMap(flagEmoji), dashed: false)
      }

      item(title: waiting, flag: nil, dashed: true)
        .accessibilityLabel(
          Text(
            "This plan: \(waiting)", tableName: "PlanLink",
            comment: "Spoken for the dashed slot of the shared plan that doesn't fit"))
    }
  }

  private func item(title: String, flag: String?, dashed: Bool) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.lg, style: .continuous)

    return VStack(spacing: 8) {
      Group {
        if let flag {
          Text(verbatim: flag)
        } else {
          Text(verbatim: String(title.trimmingCharacters(in: .whitespaces).prefix(1)).uppercased())
            .foregroundStyle(Color(.foreground))
        }
      }
      .typeStyle(.section)
      .frame(width: slot, height: slot)
      .background(dashed ? AnyShapeStyle(.clear) : AnyShapeStyle(.muted), in: shape)
      .overlay {
        if dashed {
          shape.strokeBorder(
            .mutedForeground.opacity(0.5), style: StrokeStyle(lineWidth: 2, dash: [5, 4]))
        }
      }

      Group {
        if dashed {
          Text(
            "This plan", tableName: "PlanLink",
            comment: "Under the dashed slot of a shared plan that doesn't fit"
          )
          .typeWeight(.medium)
        } else {
          Text(title)
            .foregroundStyle(.mutedForeground)
        }
      }
      .typeStyle(.body)
      .lineLimit(1)
    }
    .accessibilityElement(children: .combine)
  }
}

/// Main's `SharedPlanPath`: a shared plan as the numbered stages a new plan starts with, the first
/// open on its topics, as the Plan shows them every day. Nobody has walked it yet.
private struct SharedPlanPath: View {
  let stages: [Components.Schemas.PlanLinkStage]
  /// Off where the course gives its own length, so the page never shows two totals.
  let showsLessonCounts: Bool

  var body: some View {
    let numbered = stages.enumerated().map { index, stage in
      PlanStage(
        chapters: [], end: nil, lessonsDone: 0, lessonsTotal: stage.lessons, number: index + 1,
        state: .upcoming)
    }

    ForEach(PathStageRow.list(numbered)) { row in
      switch row {
      case .stage(let stage):
        item(stage)
      case .finished, .far:
        SharedFold(count: row.stages.count) {
          ForEach(row.stages) { stage in
            item(stage)
          }
        }
      }
    }
  }

  private func item(_ stage: PlanStage) -> some View {
    SharedStage(
      stage: stage, topics: stages[stage.number - 1].topics, showsLessonCounts: showsLessonCounts)
  }
}

private struct SharedStage: View {
  let stage: PlanStage
  let topics: [Components.Schemas.PlanLinkTopic]
  let showsLessonCounts: Bool

  @State private var isOpen: Bool?

  var body: some View {
    DisclosureGroup(
      isExpanded: Binding {
        isOpen ?? (stage.number == 1)
      } set: {
        isOpen = $0
      }
    ) {
      ForEach(Array(topics.enumerated()), id: \.offset) { _, topic in
        ListRow(Text(topic.name)) {
          StatusMark(status: .todo)
        } trailing: {
          if showsLessonCounts, topic.lessons > 0 {
            Text(verbatim: planLessonCount(topic.lessons))
          }
        }
      }
    } label: {
      PathStageLabel(stage: stage, showsCount: showsLessonCounts)
    }
    .disclosureGroupStyle(.foldPath)
  }
}

private struct SharedFold<Content: View>: View {
  let count: Int
  @ViewBuilder let content: Content

  @State private var isOpen = false

  var body: some View {
    DisclosureGroup(isExpanded: $isOpen) {
      content
    } label: {
      PathRowLayout {
        EmptyView()
      } title: {
        Text("\(count) more stages", tableName: "Plan")
          .foregroundStyle(.mutedForeground)
      }
    }
    .disclosureGroupStyle(.foldOnRail)
  }
}
