import SwiftUI

/// Never shows its owner or their progress. The owner is sent to their own Plan.
struct PlanLinkScreen: View {
  let planId: String

  @Environment(AppRouter.self) private var router
  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(PlanStore.self) private var plans
  @Environment(SettingsStore.self) private var settings
  @State private var dailyMinutes = 30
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
      allowance.activeGoals.isReached
    else {
      return nil
    }

    return learner.summary.value?.followedGoals.filter { $0.status == .active }
  }

  @ViewBuilder
  private func plan(_ link: Components.Schemas.PlanLink) -> some View {
    if let heldGoals {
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

      PlanLinkReadout(hours: outline.hours, phases: outline.phases.map(\.hours))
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
              "You get your own plan for the same subject. It starts from what you already know.",
              tableName: "PlanLink"
            )
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
            .listRowSeparator(.hidden)
          }
        }
      }

      OpeningClock(availableAt: error?.limit?.availableAt) { now in
        if GoalLimitGate(error?.limit, at: now) == nil {
          Section {
            Picker(selection: $dailyMinutes) {
              ForEach(ScheduleTime.dailyTimes(link.dailyTimes), id: \.self) { minutes in
                Text(studyDuration(minutes: minutes)).tag(minutes)
              }
            } label: {
              Text(
                "How much time a day?", tableName: "PlanLink",
                comment: "Label of the daily time picker for a shared plan")
            }
          }
        }
      }

      phasesSection(outline)
    }
    .bottomBar(note: error.flatMap { $0.limit?.isPlusLimit == true ? nil : BarNote($0.message) }) {
      OpeningClock(availableAt: error?.limit?.availableAt) { now in
        if let limit = error?.limit, GoalLimitGate(limit, at: now) != nil {
          GoalLimitActions(limit: limit)
        } else if error?.needsAccount == true {
          CreateAccountButton()
        } else {
          BusyButton(isBusy: isStarting, action: start) {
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

  private func phasesSection(_ outline: Components.Schemas.PlanLink.OutlinePayload) -> some View {
    Section {
      ForEach(Array(outline.phases.enumerated()), id: \.offset) { index, phase in
        IconLabeledContent {
          if let size = phaseSize(phase.hours) {
            Text(size)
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
    } footer: {
      SectionFooter {
        Text(
          "~\(studyDuration(minutes: max(1, minutes(outline.hours)))) of study\u{00A0}· \(outline.phases.count) phases\u{00A0}· \(outline.skillCount) topics",
          tableName: "PlanLink",
          comment: "A shared plan's size: its study time, phases and topics")
      }
    }
  }

  private func start() {
    guard !isStarting else {
      return
    }

    isStarting = true
    error = nil

    startTask = Task {
      defer { isStarting = false }

      do {
        let started = try await onboarding.startFromPlanLink(id: planId, dailyMinutes: dailyMinutes)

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
              comment: "Starting from a shared plan failed"))
      }
    }
  }

  /// A phase too small to measure shows no size, so nothing ever reads "~0 min".
  private func phaseSize(_ hours: Double) -> String? {
    let minutes = minutes(hours)
    return minutes > 0 ? "~" + studyDuration(minutes: minutes) : nil
  }

  /// Under an hour counts in minutes; from an hour on, in whole hours, since it's an estimate.
  private func minutes(_ hours: Double) -> Int {
    let minutes = Int((hours * 60).rounded())
    return minutes < 60 ? minutes : Int(hours.rounded()) * 60
  }
}

private struct MakeRoomFailure: Error {}

/// Main's `PlanReadout`: how long the plan is and its phases, drawn as figures over a meter with a
/// part per phase, as wide as the phase is long.
private struct PlanLinkReadout: View {
  let hours: Double
  let phases: [Double]

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      ViewThatFits(in: .horizontal) {
        HStack(alignment: .lastTextBaseline) {
          time
          Spacer(minLength: 16)
          count
        }

        VStack(alignment: .leading, spacing: 4) {
          time
          count
        }
      }

      MeterParts(
        parts: phases.map { MeterParts.Part(weight: max($0, 1), fill: .track) }, height: 8,
        minimumWidth: 24)
    }
    .accessibilityElement(children: .combine)
  }

  private var minutes: Int {
    let minutes = Int((hours * 60).rounded())
    return max(1, minutes < 60 ? minutes : Int(hours.rounded()) * 60)
  }

  private var time: Text {
    minutes < 60
      ? figure(
        AttributedString(
          localized: "**\(minutes)** min of study", table: "PlanLink",
          comment: "A shared plan's study time under an hour, its number drawn large"),
        style: .momentReadout)
      : figure(
        AttributedString(
          localized: "**\(minutes / 60)** hr of study", table: "PlanLink",
          comment: "A shared plan's study time in hours, its number drawn large"),
        style: .momentReadout)
  }

  private var count: Text {
    figure(
      AttributedString(
        localized: "**\(phases.count)** phases", table: "PlanLink",
        comment: "How many phases a shared plan has, its number drawn large"),
      style: .readout)
  }

  /// The strong run (Markdown `**…**`) is the figure, the rest muted words.
  private func figure(_ text: AttributedString, style: TypeStyle) -> Text {
    var environment = EnvironmentValues()
    environment.dynamicTypeSize = dynamicTypeSize
    environment.legibilityWeight = legibilityWeight
    let figureFont = style.font(in: environment)
    let wordsFont = TypeStyle.smallButton.font(in: environment)

    return text.runs[\.inlinePresentationIntent].reduce(Text(verbatim: "")) { line, run in
      let (intent, range) = run
      var piece = AttributedString(text[range])
      piece.inlinePresentationIntent = nil

      return intent?.contains(.stronglyEmphasized) == true
        ? Text("\(line)\(Text(piece).font(figureFont).foregroundStyle(Color(.foreground)))")
        : Text("\(line)\(Text(piece).font(wordsFont).foregroundStyle(.mutedForeground))")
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
