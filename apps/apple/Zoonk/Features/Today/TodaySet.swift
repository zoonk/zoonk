import SwiftUI

/// Main's `TodayPathStage`: the stage of the plan the learner is in, its number, its count and a
/// part per lesson ending in what ends it.
struct TodayPathStageSection: View {
  let stage: PathStage
  /// How far the learner got in the lesson that comes next, which the bar's ring shows.
  let share: Double

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 10) {
        SectionTitle(Text(verbatim: stage.name), role: .section) {
          Text("\(stage.lessonsDone) of \(stage.lessonsTotal)", tableName: "DesignSystem")
        }
        .layoutBlock(.heading, text: Text(verbatim: stage.name))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(verbatim: stage.spoken))
        .accessibilityAddTraits(.isHeader)

        PathStageBar(stage: stage, share: share)
      }
      .listBlock()
    }
    .listRowSeparator(.hidden)
  }
}

/// Main's `TodayOwnStop`: a stop the goal offers outside the block, such as a mock the learner
/// dated or the stage's mistakes, over the block, since it isn't part of it.
struct TodayOwnStopSection: View {
  let stop: GoalStop
  let isNext: Bool
  let goalID: String
  let missions: [StudyMission]
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let start: (GoalStop) -> Void

  var body: some View {
    Section {
      TodayStopRow(
        stop: stop, isNext: isNext, mission: missions.open(stop, goalID: goalID), busy: busy,
        failed: failed, start: start)
    }
  }
}

/// Main's `TodaySet`: a lesson that came back, offered over the block it isn't part of, then the
/// block by the name of what it teaches, its stops with the next one as the tile, and what follows.
struct TodaySetSection: View {
  let next: StudyNext
  let goalID: String
  let missions: [StudyMission]
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let start: (GoalStop) -> Void

  var body: some View {
    if let returning = next.returning {
      Section {
        TodayReturningRow(stop: returning, busy: busy, failed: failed, start: start)
      }
    }

    Section {
      ForEach(next.blockStops) { stop in
        row(stop)
      }

      if let following = next.following, next.block.kind == .lessons {
        FollowingRow(following: following)
      }
    } header: {
      if let title = next.block.title {
        SectionTitle(Text(verbatim: title), alignment: .center) {
          if let subject = next.block.subject {
            Text(verbatim: subject)
              .chip()
          }
        }
        .padding(.bottom, 4)
      }
    }
  }

  private func row(_ stop: GoalStop) -> some View {
    TodayStopRow(
      stop: stop, isNext: stop.key == next.nextKey, mission: missions.open(stop, goalID: goalID),
      busy: busy, failed: failed, start: start)
  }
}

extension [StudyMission] {
  /// Whether a mission still to do opens the stop.
  fileprivate func open(_ stop: GoalStop, goalID: String) -> Bool {
    let place = StopPlace(stop, goalID: goalID)
    return !stop.isOver && contains { !$0.isDone && $0.opens?.stop == place }
  }
}

/// Main's `ReturningRow`: a lesson that came back, offered over the block, never counted in it.
private struct TodayReturningRow: View {
  let stop: GoalStop
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let start: (GoalStop) -> Void

  var body: some View {
    let isBusy = busy == .stop(stop.key)

    Button {
      start(stop)
    } label: {
      RowLayout {
        KindMark(kind: .review)
      } words: {
        let title = Text(verbatim: stop.displayTitle)

        title
          .layoutPart(.label, text: title)
          .typeStyle(.rowTitle)

        if failed == .stop(stop.key) {
          FailureLine(
            message: LocalizedStringResource(
              "We couldn’t open this step. Try again.", table: "Today",
              comment: "Under a step of the day, or a mission, that didn't open")
          )
          .layoutPart(.note)
          .typeStyle(.note)
        }
      } value: {
        EmptyView()
      }
      .coveredBySpinner(isBusy, alignment: .trailing)
      .contentShape(.rect)
    }
    .tint(.primary)
    .disabled(busy != nil && !isBusy)
    .accessibilityBusy(isBusy)
    .accessibilityLabel(
      Text(
        "\(stop.displayTitle), to study again", tableName: "Today",
        comment:
          "Read aloud for a lesson the learner studied before, offered over today's lessons to study again."
      ))
  }
}

private struct TodayStopRow: View {
  @Environment(AppRouter.self) private var router

  let stop: GoalStop
  var isNext = false
  var mission = false
  var detail: String?
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let start: (GoalStop) -> Void

  @ViewBuilder var body: some View {
    if stop.canStart {
      Button {
        start(stop)
      } label: {
        content
          .contentShape(.rect)
      }
      .tint(.primary)
      .disabled(busy != nil && busy != .stop(stop.key))
      .accessibilityBusy(busy == .stop(stop.key))
    } else if stop.kind == .lesson, stop.status == .done, let lessonID = stop.lessonId {
      Button {
        router.open(.lesson(lessonId: lessonID))
      } label: {
        content
          .contentShape(.rect)
      }
      .tint(.primary)
    } else {
      content
    }
  }

  @ViewBuilder
  private var content: some View {
    let isBusy = busy == .stop(stop.key)
    let didFail = failed == .stop(stop.key)

    if isNext {
      StopTile(stop: stop, mission: mission, isBusy: isBusy, failed: didFail)
    } else {
      StopRow(stop: stop, detail: detail, mission: mission, isBusy: isBusy, failed: didFail)
    }
  }
}

struct TodayNextWait: View {
  let isWriting: Bool

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 24) {
        StopsLine(
          stops: [.init(.later), .init(.later), .init(.later)], next: 0,
          state: isWriting ? .waiting : .ready, runsOn: true, label: Text(verbatim: "")
        )
        .accessibilityHidden(true)
        .padding(.top, 20)

        Text(title)
          .typeStyle(.section)
          .accessibilityAddTraits(.isHeader)
      }
      .announcesStatus(String(localized: title))
    }
    .listRowSeparator(.hidden)
  }

  private var title: LocalizedStringResource {
    isWriting
      ? LocalizedStringResource(
        "Getting your next lessons ready…", table: "Today",
        comment: "On Today, while the lessons the learner studies next are being made ready")
      : LocalizedStringResource(
        "Your next lessons", table: "Today",
        comment:
          "On Today, over the button that makes them ready: the lessons the learner studies next.")
  }
}

/// Under Today's title, as main's: the way on the story of the goal's last stop offered, else that the
/// plan is finished.
struct TodayFinished: View {
  let next: FinishedNext
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let start: (GoalStop) -> Void

  var body: some View {
    Section {
      if let offer = next.offer, !offer.isEmpty {
        NextLevelStage(offer: offer, isUnderTitle: true)
      } else {
        ListRow(
          Text(
            "You finished your plan.", tableName: "Today",
            comment:
              "On Today, under its title, once a goal's every lesson is done and nothing follows it"
          )
        ) {
          Image(systemName: "party.popper")
        }
      }
    }
    .listRowSeparator(.hidden)

    // The fights still to win are open rows, each free to start.
    if !next.stops.isEmpty {
      Section {
        ForEach(next.stops) { stop in
          TodayStopRow(
            stop: stop.asOpen, detail: stop.stage.map(PathStage.name), busy: busy, failed: failed,
            start: start)
        }
      }
    }
  }
}

extension GoalStop {
  fileprivate var asOpen: GoalStop {
    var stop = self
    if stop.status == .skipped { stop.status = .todo }
    return stop
  }
}

extension NextLevelOffer {
  fileprivate var isEmpty: Bool {
    if case .related(let related) = self { related.courses.isEmpty } else { false }
  }
}

struct TodayActions: View {
  let next: GoalNext
  let busy: TodayGoalView.Tap?
  let tap: (TodayGoalView.Tap) -> Void

  var body: some View {
    if let stop = next.upNext {
      stopActions(stop)
    } else {
      lessonsAction
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
    }
  }

  @ViewBuilder
  private func stopActions(_ stop: GoalStop) -> some View {
    if let limit = stop.hold?.helpLimit {
      LimitLogIn(limit: limit)
        .disabled(busy != nil)

      LimitWayOn(limit: limit)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .disabled(busy != nil)
    } else {
      if stop.practiceInstead != nil {
        button(.practiceInstead) {
          Text(
            "Practice instead", tableName: "Today",
            comment:
              "A button beside Start on a unit's call: starts the unit's practice in the call's place."
          )
        }
        .buttonStyle(.outline)
      } else if stop.isLongTask, stop.canSkip {
        button(.skip) {
          Text(
            "Skip", tableName: "Today",
            comment:
              "Leaves out a long task, such as a mock exam, and goes on to the next lessons."
          )
        }
        .buttonStyle(.outline)
      }

      button(.main) {
        if stop.status == .active {
          Text("Continue", tableName: "Today", comment: "Continues today's session")
        } else {
          Text("Start", tableName: "Today", comment: "[start-button] Starts today's session")
        }
      }
      .accessibilityValue(Text(verbatim: stop.displayTitle))
      .buttonStyle(.mainAction)
      .keyboardShortcut(.defaultAction)
    }
  }

  /// What brings more lessons to a goal with nothing to start.
  @ViewBuilder
  private var lessonsAction: some View {
    switch next {
    case .preparing(writing: false, _, _, _, _):
      button(.prepare) {
        Text(
          "Get lessons", tableName: "Today",
          comment: "Asks for the next lessons, which aren't written yet")
      }
    case .finished(let finished, _) where finished.offer?.isOneStep == true:
      button(.keepGoing) {
        Text(
          "Keep going", tableName: "Session",
          comment: "Starts the next level of a goal the learner finished.")
      }
    case .finished, .preparing, .study:
      EmptyView()
    }
  }

  /// Whether the bar holds a filled action, which an answer on the page gives way to.
  static func hasMainAction(next: GoalNext) -> Bool {
    if let stop = next.upNext { return stop.hold?.helpLimit.hasWayOn ?? true }

    return switch next {
    case .study: false
    case .preparing(let writing, _, _, _, _): !writing
    case .finished(let finished, _): finished.offer?.isOneStep == true
    }
  }

  private func button<Label: View>(_ action: TodayGoalView.Tap, @ViewBuilder label: () -> Label)
    -> some View
  {
    BusyButton(isBusy: busy == action) {
      tap(action)
    } label: {
      label()
    }
    .disabled(busy != nil && busy != action)
  }
}
