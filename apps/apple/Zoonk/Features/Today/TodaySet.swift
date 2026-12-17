import SwiftUI

struct TodaySetSection: View {
  @Environment(AppRouter.self) private var router

  let next: NextSet
  let goalID: String
  let missions: [StudyMission]
  let busy: TodayGoalView.Tap?
  let failed: TodayGoalView.Tap?
  let start: (GoalStop) -> Void

  var body: some View {
    if let mock = next.datedMock {
      Section {
        row(mock.stop)
      }
    }

    Section {
      ForEach(next.setStops) { stop in
        row(stop)
      }

      if let following = next.following {
        FollowingRow(following: following)
      }
    } header: {
      if let title = next.set.title {
        VStack(alignment: .leading, spacing: 10) {
          SectionTitle(Text(verbatim: title))
          Color.clear.frame(height: 6)
            .overlay { SetMeter(next: next) }
        }
        .padding(.bottom, 4)
      }
    }
  }

  @ViewBuilder
  private func row(_ stop: GoalStop) -> some View {
    let isNext = stop.key == next.nextKey
    let isLocked = stop.hold != nil

    if next.opens(stop), isNext || !isLocked {
      Button {
        start(stop)
      } label: {
        content(stop, isNext: isNext, isLocked: isLocked)
          .contentShape(.rect)
      }
      .tint(.primary)
      .disabled(busy != nil && busy != .stop(stop.key))
      .accessibilityBusy(busy == .stop(stop.key))
    } else if stop.kind == .lesson, stop.status == .done, let lessonID = stop.lessonId {
      Button {
        router.open(.lesson(lessonId: lessonID))
      } label: {
        content(stop, isNext: false, isLocked: false)
          .contentShape(.rect)
      }
      .tint(.primary)
    } else {
      content(stop, isNext: isNext, isLocked: isLocked)
    }
  }

  @ViewBuilder
  private func content(_ stop: GoalStop, isNext: Bool, isLocked: Bool) -> some View {
    let isBusy = busy == .stop(stop.key)
    let didFail = failed == .stop(stop.key)
    let request = StopRequest(stop, in: next, goalID: goalID)
    let mission = !stop.isOver && missions.contains { !$0.isDone && $0.opens?.stop == request }

    if isNext {
      StopTile(stop: stop, isLocked: isLocked, mission: mission, isBusy: isBusy, failed: didFail)
    } else {
      StopRow(stop: stop, isLocked: isLocked, mission: mission, isBusy: isBusy, failed: didFail)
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
  let offer: NextLevelOffer?

  var body: some View {
    Section {
      if let offer, !offer.isEmpty {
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
    if let stop = next.open?.next {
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
      LimitWayOn(limit: limit)
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
        .disabled(busy != nil)
    } else {
      if stop.isLongTask, stop.canSkip {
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
        if stop.needsIntro {
          Text(
            "View test", tableName: "Today", comment: "Opens the details before the clock starts."
          )
        } else if stop.status == .active {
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

  /// What brings more lessons to a goal with nothing open.
  @ViewBuilder
  private var lessonsAction: some View {
    switch next {
    case .preparing(writing: false, _, _):
      button(.prepare) {
        Text(
          "Get lessons", tableName: "Today",
          comment: "Asks for the next lessons, which aren't written yet")
      }
    case .finished(let offer?, _, _) where offer.isOneStep:
      button(.keepGoing) {
        Text(
          "Keep going", tableName: "Session",
          comment: "Starts the next level of a goal the learner finished.")
      }
    case .finished, .preparing, .set:
      EmptyView()
    }
  }

  /// Whether the bar holds a filled action, which an answer on the page gives way to.
  static func hasMainAction(next: GoalNext) -> Bool {
    if let stop = next.open?.next { return stop.hold?.helpLimit.hasWayOn ?? true }

    return switch next {
    case .set: false
    case .preparing(let writing, _, _): !writing
    case .finished(let offer, _, _): offer?.isOneStep == true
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
