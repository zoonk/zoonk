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
    if let hold { return hold.helpLimit.words(.lessons).said }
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
    case .trickster:
      return String(
        localized: "“Think you’ve got all this? Show me.”", table: "Home",
        comment: "The Trickster invites the learner to a fight")
    case .lesson where lessonId == nil && wait == .writing:
      return String(localized: "Getting your next lessons ready…", table: "Home")
    default:
      return summary ?? ""
    }
  }
}

extension Components.Schemas.Road {
  func drawing(buddy: BuddyLook, title: String, days: String? = nil) -> StudyRoad {
    var marks = [StudyRoad.Mark]()
    var here = current.map { StudyRoad.Place.stage($0.number) } ?? .flag
    for stage in stages {
      marks.append(.init(id: .stage(stage.number), title: stage.title, done: stage.state == .done))
      if let closer = stage.closer?.value1 {
        if closer.state == .current { here = .closer(stage.number) }
        marks.append(
          .init(
            id: .closer(stage.number), title: "", call: closer.kind == .call,
            done: closer.state == .done))
      }
    }
    marks.append(.init(id: .flag, title: title))
    return StudyRoad(
      marks: marks, current: here, buddy: buddy, days: days,
      continues: stages.last?.number != total)
  }
}

struct LearnStageView<Cover: View>: View {
  @Environment(\.listRowGutter) private var gutter
  @Environment(AppRouter.self) private var router
  let view: LearnView
  var picked: PickedStage?
  let buddy: BuddyLook
  let open: (GoalStop) -> Void
  @ViewBuilder let cover: () -> Cover

  private var road: Components.Schemas.Road? { picked?.road ?? view.road }
  private var stage: LearnStage? { picked?.stage ?? view.stage }
  private var days: String? {
    guard let countdown = view.countdown, (2...30).contains(countdown.daysLeft) else { return nil }
    return String(
      localized: "\(countdown.daysLeft) days", table: "Home",
      comment: "Days until the exam below the flag")
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      if let road {
        StageRoad(
          road: road.drawing(buddy: buddy, title: view.goal.displayName, days: days),
          selected: picked?.stage.number
        ) { place in
          switch place {
          case .stage(let number), .closer(let number):
            guard let id = road.stages.first(where: { $0.number == number })?.id else { return }
            if id == road.current?.id {
              router.showRoot(of: .learn)
            } else {
              router.open(.stage(id))
            }
          case .flag: router.open(.stages())
          }
        }
        .padding(.horizontal, -gutter)

      }

      AccessibilityStack(alignment: .firstTextBaseline, spacing: 12) {
        Group {
          if let stage {
            ViewThatFits(in: .horizontal) {
              HStack {
                name(stage).fixedSize()
                subject(stage).fixedSize()
              }
              VStack(alignment: .leading) {
                name(stage)
                subject(stage)
              }
            }
          } else {
            Text(view.goal.displayName).typeStyle(.sectionTitle).accessibilityAddTraits(.isHeader)
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        Button {
          router.open(.stages())
        } label: {
          HStack(spacing: 4) {
            Text(StagesScreen.title).typeStyle(.note.weight(.medium))
            Image(systemName: "chevron.forward").imageScale(.small)
          }
          .frame(minHeight: 44)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      }
      if picked == nil { cover() }
      if let stage {
        let remaining = stage.stops.filter {
          $0.key != view.coverStop?.key || view.shownCover != .stop
        }
        let rows =
          picked == nil
          ? remaining.filter { !$0.isOver } + remaining.filter(\.isOver)
          : stage.stops
        StageLessons(
          lessons: rows.map {
            .init(id: $0.key, title: $0.displayTitle, art: $0.coverArt, done: $0.isOver)
          }
        ) { lesson in
          if let stop = rows.first(where: { $0.key == lesson.id }) { open(stop) }
        }
      }
    }
    .fixedSize(horizontal: false, vertical: true)
  }

  private func name(_ stage: LearnStage) -> some View {
    Text(withSigns: stage.title)
      .typeStyle(.sectionTitle)
      .wholeWords(stage.title, in: .sectionTitle)
      .accessibilityAddTraits(.isHeader)
  }

  @ViewBuilder private func subject(_ stage: LearnStage) -> some View {
    if let subject = stage.subject { Text(subject).chip(wraps: true) }
  }
}
