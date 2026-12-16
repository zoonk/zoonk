import SwiftUI

struct SpeakingScreen: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(LearnerSummaryStore.self) private var summary

  var body: some View {
    Group {
      if let goalId = summary.summary.value?.activeGoalID {
        SpeakingHub(
          goalId: goalId, calls: voice.unitCalls(goalId: goalId),
          history: voice.callHistory(goalId: goalId)
        )
        .id(goalId)
      } else {
        NotFoundView()
      }
    }
    .barTitleAfterHero(String(localized: AppTab.speaking.title))
  }
}

struct SpeakingHub: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(AppRouter.self) private var router
  @State private var more = VisitRequest<Bool>()
  @State private var expanded = false

  let goalId: String
  let calls: Resource<UnitCalls>
  let history: Resource<CallHistory>

  var body: some View {
    let paper = calls.value?.hasPaper == true ? voice.speakingPaper(goalId: goalId) : nil
    let resources: [any CachedResource] = [calls, history] + (paper.map { [$0] } ?? [])

    PaneSplit(primaryShare: 0.55) {
      ZoonkList { choices(paper) }
    } secondary: {
      ZoonkList { past }
    } single: {
      ScrollViewReader { scroll in
        ZoonkList {
          choices(paper)
          past
        }
        .task(id: history.value?.items.first?.conversationId) {
          guard router.speakingShowsCalls, let first = history.value?.items.first else { return }
          router.speakingShowsCalls = false
          scroll.scrollTo(first.conversationId, anchor: .center)
        }
      }
    }
    .loads(resources)
    .onDisappear {
      more.leave()
      router.speakingShowsCalls = false
    }
  }

  @ViewBuilder private func choices(_ paper: Resource<Components.Schemas.SpeakingPaper>?)
    -> some View
  {
    Section {
      PageHeader(AppTab.speaking.title)
      if let value = calls.value {
        if value.call.paused {
          if paper?.value?.hasOpenTask(router.speakingTask) != true {
            CallsPaused()
          }
        } else {
          if let time = value.time?.value1 {
            CallTimeLeft(time: time)
              .task(id: time.resetsAt) {
                guard let reset = time.resetsAt, reset > .now else { return }
                try? await Task.sleep(for: .seconds(reset.timeIntervalSinceNow))
                if !Task.isCancelled { await calls.refresh() }
              }
          }
          if let limit = value.call.helpLimit {
            LimitNotice(limit: limit, kind: .callTime)
          }
        }
      }
    }
    switch calls.state {
    case .idle, .loading: ProgressView()
    case .empty, .failed(.notFound): NotFoundView()
    case .failed: retry(calls)
    case .loaded(let value):
      Section {
        if let current = value.current?.value1 {
          unit(current, lengths: value.call.minutes)
        }

        place(.personal(goalId: goalId, scenarioId: nil)) {
          ListRow(
            Text("Choose a situation", tableName: "Voice", comment: "Choose a private call topic")
          ) {
            RowSymbol("pencil")
          }
        }
        if let personal = value.personal?.value1 {
          place(.personal(goalId: goalId, scenarioId: personal.scenarioId)) {
            ListRow(personal.title) { RowSymbol("phone") }
          }
        }
      } header: {
        if !value.call.paused, value.call.limit == nil {
          SectionTitle(
            Text("Call now", tableName: "Voice", comment: "Practice calls available now"))
        }
      }

      if !value.earlier.isEmpty {
        Section {
          ForEach(value.earlier.prefix(expanded ? value.earlier.count : 5), id: \.chapterId) {
            unit($0, lengths: [])
          }
          if !expanded, value.earlier.count > 5 {
            Button {
              expanded = true
            } label: {
              showMore
            }
          }
        } header: {
          SectionTitle(
            Text("Earlier units", tableName: "Voice", comment: "Units previously studied"))
        }
      }

      if let mock = value.mock?.value1, mock != .unrecognized {
        Section {
          place(.speakingMock(goalId: goalId)) {
            ListRow(
              mock == .ielts
                ? Text("IELTS speaking mock", tableName: "Voice")
                : Text("TOEFL speaking mock", tableName: "Voice")
            ) {
              RowSymbol("mic")
            }
          }
        }
      }

      if let paper {
        switch paper.state {
        case .loaded(let paper):
          SpeakingPaperSection(
            paper: paper, goalId: goalId,
            title: Text(
              "Speaking exam", tableName: "Voice", comment: "Speaking tasks for this exam"),
            pausedAtHub: value.call.paused)
        case .failed: retry(paper)
        case .idle, .loading: ProgressView()
        case .empty: EmptyView()
        }
      }
    }
  }

  private var showMore: Text {
    Text("Show more", tableName: "Voice", comment: "Shows more calls")
  }

  private func retry(_ resource: any CachedResource) -> some View {
    Button {
      Task { await resource.refresh() }
    } label: {
      Text("Try again", tableName: "Voice", comment: "Loads calls again")
    }
  }

  private func place(_ source: CallSource, @ViewBuilder label: () -> some View) -> some View {
    Button {
      router.open(.call(source))
    } label: {
      label().disclosureChevron()
    }
  }

  private func unit(_ unit: Components.Schemas.UnitCall, lengths: [Int]) -> some View {
    place(.practice(chapterId: unit.chapterId, goalId: goalId)) {
      ListRow(
        unit.title,
        descriptionFacts: [unit.character, unit.role].compactMap(\.self)
      ) {
        RowSymbol("phone")
      } trailing: {
        if let low = lengths.min(), let high = lengths.max() {
          Text(speakingTaskMinutes(min: Double(low), max: Double(high)))
            .typeStyle(.note)
        }
      }
    }
  }

  @ViewBuilder private var past: some View {
    if history.value?.items.isEmpty != true {
      Section {
        switch history.state {
        case .idle, .loading: ProgressView()
        case .empty: EmptyView()
        case .failed: retry(history)
        case .loaded(let page):
          ForEach(page.items, id: \.conversationId) { call in
            Button {
              router.open(.conversation(conversationId: call.conversationId))
            } label: {
              ListRow(
                call.title,
                descriptionFacts: [
                  call.character, PlanDate.moment(call.endedAt),
                ]
              ) {
                RowSymbol("checkmark.circle")
              } trailing: {
                CallStanding(call: call)
              }
              .disclosureChevron()
            }
          }
          if page.nextCursor != nil {
            BusyButton(isBusy: more.isRunning) {
              more.run { await voice.moreCalls(goalId: goalId) }
            } label: {
              if more.outcome == false {
                Text("Try again", tableName: "Voice", comment: "Loads calls again")
              } else {
                showMore
              }
            }
          }
        }
      } header: {
        SectionTitle(Text("Your calls", tableName: "Voice", comment: "Past calls and feedback"))
      }
    }
  }
}

private struct CallStanding: View {
  let call: Components.Schemas.PastCall

  var body: some View {
    if let stars = call.stars {
      HStack(spacing: 4) {
        if call.goals > 0 {
          Text(verbatim: "\(call.met)/\(call.goals)")
            .accessibilityLabel(Text("\(call.met) of \(call.goals) goals", tableName: "Voice"))
        }
        HStack(spacing: 1) {
          ForEach(0..<3, id: \.self) { index in
            Image(systemName: index < stars ? "star.fill" : "star")
              .foregroundStyle(index < stars ? Color.success : .faint)
          }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(
          Text("\(stars) of 3 stars", tableName: "Voice", comment: "A call’s stars"))
      }
    } else if let low = call.bandLow, let high = call.bandHigh {
      Text(low == high ? low.formatted() : "\(low.formatted())–\(high.formatted())")
    } else if let atLevel = call.atLevel, let rated = call.rated, rated > 0 {
      Text(verbatim: "\(call.level) \(atLevel)/\(rated)")
    }
  }
}

func callTimeLeft(seconds: Int) -> Text {
  Text("\(callDuration(seconds: seconds)) left", tableName: "Voice", comment: "Remaining call time")
}

private func callDuration(seconds: Int) -> String {
  let short = seconds > 0 && seconds < 60
  return Measurement(
    value: Double(short ? seconds : seconds / 60),
    unit: short ? UnitDuration.seconds : .minutes
  ).formatted(.measurement(width: .abbreviated, usage: .asProvided).locale(.appLanguage))
}

private struct CallTimeLeft: View {
  let time: Components.Schemas.CallTime

  var body: some View {
    let duration = callDuration(seconds: time.seconds)
    VStack(alignment: .leading, spacing: 8) {
      BigQuantity(
        time.period == .rolling30Days
          ? String(
            localized: "\(duration) left this month", table: "Voice",
            comment: "Remaining call time over 30 days")
          : String(
            localized: "\(duration) left today", table: "Voice",
            comment: "Remaining call time today"))
      Meter(value: Double(time.seconds), total: Double(time.limit))
      if let reset = time.resetsAt, time.seconds > 0, time.seconds < time.limit {
        OpeningClock(availableAt: reset) { now in
          if reset > now {
            Text(
              HelpLimit.moreOn(
                HelpLimit.openingDay(reset, now: now, calendar: .current),
                mentionSubscription: false)
            )
            .typeStyle(.note).foregroundStyle(.mutedForeground)
          }
        }
      }
    }
    .accessibilityElement(children: .combine)
    .listRowSeparator(.hidden)
  }
}
