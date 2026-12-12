import SwiftUI

/// Never shows its owner or their progress. The owner is sent to their own Plan.
struct PlanLinkScreen: View {
  let planId: String

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @Environment(SettingsStore.self) private var settings
  @State private var name = ""
  @FocusState private var isNameFocused: Bool
  @State private var makesRoom = false
  @State private var isStarting = false
  @State private var error: GoalError?
  @State private var goalID: String?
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
                  "This plan isn't available", tableName: "PlanLink",
                  comment: "A shared plan link that doesn't exist")
              } icon: {
                Image(systemName: "link")
              }
            }
            .lonePage()
          case .failed:
            PageLoadFailure {
              Text(
                "We couldn't load this plan", tableName: "PlanLink",
                comment: "A shared plan failed to load")
            } retry: {
              await resource.refresh()
            }
          case .idle, .loading, .empty:
            ProgressView()
          }
        }
        .closesTask()
        .barName(title(resource.value))
      }
    }
    .loads(resource, settings.allowance, refreshable: false)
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

  /// Main's `loadHeldGoals`: a learner whose goals fill every slot, those goals, to choose one to
  /// pause.
  private var heldGoals: [LearnerGoal]? {
    guard let allowance = settings.allowance.value, allowance.tier != .guest,
      allowance.goalStartLimit == .activeGoals
    else {
      return nil
    }

    return learner.summary.value?.followedGoals.filter { $0.status == .active }
  }

  @ViewBuilder
  private func plan(_ link: Components.Schemas.PlanLink) -> some View {
    if link.copyGoalId == nil, let heldGoals {
      planAtLimit(link, goals: heldGoals)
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
            "Shared with you", tableName: "PlanLink",
            comment: "Chip over a study plan someone shared with the learner")),
        supporting: describes ? outline.subject?.description.map { Text($0) } : nil)

      if outline.estimatedMinutes != 0 {
        PlanLinkReadout(
          estimatedMinutes: outline.estimatedMinutes, lessons: outline.lessons,
          phases: outline.phases.map(\.lessons))
      }
    }
  }

  private func title(_ outline: Components.Schemas.PlanLink.OutlinePayload) -> Text {
    outline.subject.map { Text($0.title) }
      ?? Text("A study plan", tableName: "PlanLink", comment: "A shared plan without a subject")
  }

  /// Main's `SharedPlanAtLimit`: the learner's goals fill every slot, so they show with this plan
  /// as the dashed one that doesn't fit. Make room pauses one, and the screen then offers the plan's
  /// own start; Subscribe gives more slots.
  private func planAtLimit(_ link: Components.Schemas.PlanLink, goals: [LearnerGoal])
    -> some View
  {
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
          Text("Your goals", tableName: "PlanLink", comment: "Over the goals that fill every slot")
        ) {
          Text(
            "\(goals.count) of \(goals.count)", tableName: "PlanLink",
            comment: "How many goals the learner follows of how many they can, as in “3 of 3”")
        }
      }

      phasesSection(link.outline)
    }
    .bottomBar {
      SubscribeButton()
        .buttonStyle(.outline)

      Button {
        makesRoom = true
      } label: {
        Text(
          "Make room", tableName: "PlanLink",
          comment: "Opens the sheet that pauses a goal to make room for a shared plan")
      }
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
    .sheet(isPresented: $makesRoom) {
      MakeRoomSheet(displayName: name) { pausing in
        guard case .done(.saved) = await plans.setStatus(.paused, goalId: pausing) else {
          throw MakeRoomFailure()
        }

        makesRoom = false
      }
    }
  }

  private func planToStart(_ link: Components.Schemas.PlanLink) -> some View {
    let outline = link.outline
    let needsName = outline.subject == nil && link.copyGoalId == nil

    return ZoonkList {
      Section {
        header(link, describes: true)

        OpeningClock(availableAt: error?.limit?.availableAt) { now in
          if let gate = GoalLimitGate(error?.limit, at: now) {
            // Main's: a start the limit would refuse again leaves the screen to its words and ways on.
            GateWords(title: gate.title, line: gate.line)
              .announcesAlert(gate.said)
              .listRowSeparator(.hidden)
          } else if link.copyGoalId == nil && error?.needsAccount != true {
            if needsName {
              let label = Text(
                "Name", tableName: "Plan", comment: "[item-name] Field holding the goal's name")
              FormField(title: label, isFocused: isNameFocused) {
                FittedTextInput(text: $name, limit: 120) { text, selection in
                  TextField(text: text, selection: selection) { label }
                    .textInputAutocapitalization(.sentences)
                    .submitLabel(.done)
                    .focused($isNameFocused)
                }
              }
              .listRowSeparator(.hidden)
            }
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

      phasesSection(outline)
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
          BusyButton(
            isBusy: isStarting,
            action: { start(copyID: link.copyGoalId, title: needsName ? name : nil) }
          ) {
            if link.copyGoalId != nil {
              Text(
                "See plan", tableName: "Onboarding",
                comment: "Opens the Plan, whose menu pauses a goal and keeps its progress")
            } else {
              Text(
                "Start my own plan", tableName: "PlanLink",
                comment: "Starts the learner's own plan from a shared one")
            }
          }
          .disabled(needsName && name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
        }
      }
    }
  }

  private func phasesSection(_ outline: Components.Schemas.PlanLink.OutlinePayload) -> some View {
    Section {
      ForEach(Array(outline.phases.enumerated()), id: \.offset) { index, phase in
        IconLabeledContent {
          if outline.estimatedMinutes == nil, phase.lessons > 0 {
            Text(verbatim: planLessonCount(phase.lessons))
              .monospacedDigit()
          }
        } title: {
          Text(phase.name)
          if let milestone = phase.milestone {
            Text(milestone)
          }
        } icon: {
          Text(index + 1, format: .number)
            .monospacedDigit()
            .foregroundStyle(index == 0 ? AnyShapeStyle(.tint) : AnyShapeStyle(.mutedForeground))
        }
      }
    } header: {
      SectionTitle(
        Text("A study plan", tableName: "PlanLink", comment: "Header over a shared plan's phases")
      )
    }
  }

  private func start(copyID: String?, title: String?) {
    guard !isStarting else {
      return
    }

    isStarting = true
    error = nil

    startTask = Task {
      defer { isStarting = false }

      do {
        if let copyID {
          switch await learner.switchGoal(to: copyID) {
          case .done:
            try Task.checkCancellation()
            router.showRoot(of: .plan)
          case .failed: throw APIError.unavailable
          case .obsolete: break
          }
          return
        }

        let started = try await onboarding.startFromPlanLink(id: planId, title: title)
        try Task.checkCancellation()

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
              "That didn't work. Try again in a moment.", table: "PlanLink",
              comment: "Starting from a shared plan failed"), isFailure: true)
      }
    }
  }
}

private struct MakeRoomFailure: Error {}

private struct PlanLinkReadout: View {
  let estimatedMinutes: Int?
  let lessons: Int
  let phases: [Int]

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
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

      MeterParts(
        parts: phases.map { MeterParts.Part(weight: Double(max($0, 1)), fill: .track) }, height: 8,
        minimumWidth: 24)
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
      BigQuantity(catalogDurationText(minutes: estimatedMinutes))
    } else {
      FigureLine(
        AttributedString(
          localized: "**\(phases.count)** phases", table: "PlanLink",
          comment: "How many phases a shared plan has, its number drawn large"),
        figure: .readout)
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
