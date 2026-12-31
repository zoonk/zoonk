import SwiftUI

extension GoalStop {
  var coverArt: StudyCover.Art {
    if kind != .lesson { return .activity(learnKind) }
    guard let picture else { return .lesson(nil, held: hold != nil) }
    return .icon(picture.url, held: hold != nil)
  }

  func cover(title: String? = nil, line: String? = nil) -> StudyCover {
    StudyCover(art: coverArt, title: title ?? displayTitle, line: line ?? coverLine)
  }

  private var coverLine: String {
    if let hold { return hold.helpLimit.heldLessonLine }
    if kind == .trickster {
      return String(
        localized: "“Think you know it? Show me.”", table: "Home",
        comment: "The Trickster invites the learner to a fight")
    }
    if let line { return line }
    switch kind {
    case .mock, .test, .essay:
      return [minutes.map { studyDuration(minutes: $0) }, questionCount].compactMap(\.self)
        .joinedFacts()
    case .review:
      guard let questions else { return summary ?? "" }
      return String(
        localized: "\(questions) questions on what you’ve learned.", table: "Home",
        comment: "The review on the cover")
    case .lesson where lessonId == nil && wait == .writing:
      return String(localized: "Getting your next lessons ready…", table: "Home")
    default:
      return summary ?? ""
    }
  }
}

extension Components.Schemas.StageCloser {
  var challenge: AppRoute? {
    guard kind == .trickster, let planItemId else { return nil }
    return .challenge(planItemId: planItemId)
  }
}

extension Components.Schemas.Road {
  func drawing(
    buddy: BuddyLook, title: String, days: String? = nil,
    progress: Components.Schemas.GoalNumber? = nil
  ) -> StudyRoad {
    var marks = [StudyRoad.Mark]()
    var here = current.map { StudyRoad.Place.stage($0.number) } ?? .flag
    for stage in stages {
      marks.append(
        .init(
          id: .stage(stage.number), title: stage.title, done: stage.state == .done,
          known: stage.known == true))
      if let closer = stage.closer?.value1 {
        if closer.state == .current { here = .closer(stage.number) }
        marks.append(
          .init(
            id: .closer(stage.number), title: "", call: closer.kind == .call,
            done: closer.state == .done, actionable: closer.challenge != nil))
      }
    }
    marks.append(.init(id: .flag, title: title))
    return StudyRoad(
      marks: marks, current: here, buddy: buddy, days: days,
      percent: progress.flatMap { $0.total > 0 ? $0.words : nil },
      continues: stages.last?.number != total)
  }
}

struct LearnStageView<Cover: View>: View {
  @Environment(\.listRowGutter) private var gutter
  @Environment(\.horizontalSizeClass) private var width
  @Environment(AppRouter.self) private var router
  let view: LearnView
  var pick: Resource<PickedStage>?
  private var picked: PickedStage? { pick?.value }
  private var selection: Components.Schemas.RoadStage? {
    guard pick != nil else { return nil }
    return road?.stages.first { $0.id == router.pickedStageID }
  }
  let buddy: BuddyLook
  let busy: String?
  let open: (GoalStop) -> Void
  let replay: (StopPlace) -> Void
  /// "Add back" on a stage that left the plan as known.
  let addBack: AddsBack
  @ViewBuilder let cover: () -> Cover

  struct AddsBack {
    let isBusy: Bool
    let failed: Bool
    let run: (GoalStop) -> Void
  }

  private var road: Components.Schemas.Road? { picked?.road ?? view.road }
  /// None once nothing on the path is left, which a skip's answer says before the next read does.
  private var stage: LearnStage? {
    if pick != nil { return picked?.stage }
    return view.shownCover == .finished ? nil : view.stage
  }
  /// What the shelf's lessons stand for: the stage's, or a finished goal's fights still to win.
  private var stops: [GoalStop] {
    let isCovered = pick == nil && [.stop, .finished].contains(view.shownCover)
    let stops = stage?.stops ?? (pick == nil ? view.shownFinish?.fights : nil) ?? []
    return stops.filter { !isCovered || $0.key != view.coverStop?.key }
  }
  private var lessons: [StageLessons.Lesson] {
    if let stage { return stage.lessons(stops) }
    return stops.map {
      .init(
        id: $0.key, title: $0.displayTitle, art: $0.coverArt, done: false,
        detail: $0.stage.map(PathStage.name))
    }
  }
  private var days: String? {
    guard let countdown = view.countdown, (2...30).contains(countdown.daysLeft) else { return nil }
    return String(
      localized: "\(countdown.daysLeft) days", table: "Home",
      comment: "Days until the exam below the flag")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      if let road {
        StageRoad(
          road: road.drawing(
            buddy: buddy, title: view.goal.displayName, days: days, progress: view.progress),
          selected: selection?.number
        ) { place in
          switch place {
          case .closer(let number):
            if let challenge = road.stages.first(where: { $0.number == number })?.closer?.value1
              .challenge
            {
              router.open(challenge)
            }
          case .stage(let number):
            guard let id = road.stages.first(where: { $0.number == number })?.id else { return }
            router.showStage(id == road.current?.id ? nil : id)
          case .flag: router.open(.stages())
          }
        }
        .padding(.horizontal, -gutter)
        .layoutBlock(.graphic)
      }

      LearnHeading(leadsToStages: view.goal.kind != .explain) { style in
        if let stage {
          ViewThatFits(in: .horizontal) {
            HStack {
              name(stage, in: style).fixedSize()
              subject(stage).fixedSize()
            }
            VStack(alignment: .leading) {
              name(stage, in: style)
              subject(stage)
            }
          }
        } else {
          Text(selection?.title ?? view.goal.displayName).typeStyle(style)
            .accessibilityAddTraits(.isHeader)
        }
      }
      .padding(.top, road == nil ? 0 : width == .regular ? 28 : 10)
      if let pick {
        switch pick.state {
        case .idle, .loading: ProgressView().frame(maxWidth: .infinity)
        case .failed: GoalLoadFailure { await pick.refresh() }
        case .loaded, .empty: EmptyView()
        }
        if !lessons.isEmpty {
          CoverShelf(lessons: lessons, busy: busy, open: start) { EmptyView() }
        }
      } else {
        CoverShelf(lessons: lessons, busy: busy, open: start) { cover() }
      }
      if pick != nil {
        FlowLayout(spacing: 8, rowSpacing: 8) {
          backToStage
          if stage?.known == true, let stop = stops.first(where: { $0.status == .known }) {
            BusyButton(isBusy: addBack.isBusy) {
              addBack.run(stop)
            } label: {
              Text(
                "Add back", tableName: "Plan",
                comment:
                  "Brings a skipped lesson, chapter or subject back to its place on the learner's plan."
              )
            }
            .buttonStyle(.outline)
            .controlSize(.large)
          }
        }
        .padding(.top, 24)
        if addBack.failed { FailureLine(message: .didntSave).padding(.top, 8) }
      }
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private var backToStage: some View {
    Button {
      router.showStage(nil)
    } label: {
      Label {
        if let current = view.road?.current {
          Text(
            "Back to Stage \(current.number)", tableName: "Home",
            comment: "Returns to the learner’s current stage")
        } else {
          let page = String(localized: AppTab.learn.title)
          Text(
            "Back to \(page)", tableName: "Home",
            comment: "Returns to the named page, such as Learn"
          )
        }
      } icon: {
        Image(systemName: "chevron.backward")
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)
  }

  private func start(_ lesson: StageLessons.Lesson) {
    if let stop = stops.first(where: { $0.key == lesson.id }) {
      open(stop)
    } else {
      replay(StopPlace(goalID: view.goal.id, stopKey: lesson.id))
    }
  }

  private func name(_ stage: LearnStage, in style: TypeStyle) -> some View {
    Text(withSigns: stage.title)
      .typeStyle(style)
      .wholeWords(stage.title, in: style)
      .dynamicTypeSize(...DynamicTypeSize.accessibility2)
      .accessibilityAddTraits(.isHeader)
      .layoutBlock(.heading, text: Text(withSigns: stage.title))
  }

  /// A mock, a test or an essay comes before the stage's lessons, and isn't on their subject.
  private var coversLongTask: Bool {
    pick == nil && view.shownCover == .stop && view.coverStop?.isLongTask == true
  }

  @ViewBuilder private func subject(_ stage: LearnStage) -> some View {
    if let subject = stage.subject, !coversLongTask {
      Text(subject).chip(wraps: true).dynamicTypeSize(...DynamicTypeSize.accessibility2)
    }
  }
}

/// What Learn is on, the stage or a new plan's lesson 1, with "All stages" across from it.
struct LearnHeading<Name: View>: View {
  var leadsToStages = true
  @ViewBuilder let name: (TypeStyle) -> Name

  @Environment(\.stacksContent) private var stacks
  @Environment(\.horizontalSizeClass) private var width

  var body: some View {
    AccessibilityStack(alignment: .firstTextBaseline, spacing: 12) {
      Group { name(width == .regular ? .section : .snugReading.weight(.semibold)) }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.bottom, stacks ? 0 : 12)

      if leadsToStages {
        AllStagesLink()
      }
    }
    .padding(.bottom, stacks ? 12 : 0)
  }
}

struct AllStagesLink: View {
  @Environment(AppRouter.self) private var router

  var body: some View {
    Button {
      router.open(.stages())
    } label: {
      HStack(spacing: 0) {
        Text(StagesScreen.title).typeStyle(.note.weight(.medium))
        DisclosureChevron()
      }
      .dynamicTypeSize(...DynamicTypeSize.accessibility2)
      .frame(minHeight: 44)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}

extension LearnStage {
  fileprivate func lessons(_ rows: [GoalStop]) -> [StageLessons.Lesson] {
    let ordered = rows.filter { !$0.isLearned } + rows.filter(\.isLearned)
    var lessons = ordered.map {
      StageLessons.Lesson(
        id: $0.key, title: $0.displayTitle, art: $0.coverArt, done: $0.isLearned,
        known: $0.status == .known)
    }
    if let closer, closer.state == .skipped, closer.kind != .unrecognized {
      let kind: GoalStop.Kind = closer.kind == .call ? .call : .trickster
      lessons.append(
        .init(id: closer.stopKey, title: kind.name, art: .activity(kind.learnKind), done: false))
    }
    return lessons
  }
}
