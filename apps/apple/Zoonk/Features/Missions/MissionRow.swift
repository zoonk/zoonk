import SwiftUI

struct StudyMission: OmittableAPIContent, Hashable, Sendable {
  enum Kind: String, OmittableAPIContent, Sendable {
    case askBuddy
    case call
    case challenge
    case essay
    case finishChapter
    case mock
    case practice
    case practiceMistakes
    case pronunciation
    case review
    case somethingNew
    case weakSpot
    case weeklyChallenge
  }

  struct Detail: Decodable, Hashable, Sendable {
    let areaTitle: String?
    let chapterTitle: String?
    let count: Int?
    let rematch: Bool?
    let title: String?
  }

  /// A stop of a goal's path by its key, or the place that does the mission.
  /// One this version doesn't know leaves its row with nowhere to open.
  struct Opens: OmittableAPIContent, Hashable, Sendable {
    enum Kind: String, Decodable, Sendable {
      case areaPractice, buddy, call, mistakePractice, mockChooser, pronunciation, stop
    }

    let kind: Kind
    let areaId: String?
    let chapterId: String?
    let goalId: String?
    let stopKey: String?
  }

  let detail: Detail?
  let done: Int
  let kind: Kind
  let opens: Opens?
  enum Status: String, Decodable { case todo, done }

  let status: Status
  let total: Int

  var isDone: Bool { status == .done }
}

extension StudyMission {
  init?(_ mission: Components.Schemas.StudyMission) {
    guard let mission = try? StudyJSON.recode(mission, as: StudyMission.self) else {
      return nil
    }

    self = mission
  }
}

extension StudyMission {
  func name(buddy: String) -> String {
    switch kind {
    case .review:
      String(
        localized: "reviewMission", defaultValue: "Review", table: "Today",
        comment: "[mission] Mission: do the day's review")
    case .somethingNew:
      String(localized: "Do a new lesson", table: "Today", comment: "Mission: a new lesson")
    case .finishChapter:
      detail?.chapterTitle.map {
        String(localized: "Finish “\($0)”", table: "Today", comment: "Mission: finish a chapter")
      }
        ?? String(localized: "Finish the chapter", table: "Today", comment: "Mission")
    case .challenge, .weeklyChallenge:
      detail?.rematch == true
        ? String(
          localized: "Rematch the Trickster", table: "Today", comment: "Mission: a rematch")
        : String(
          localized: "Beat the Trickster", table: "Today",
          comment: "[label] Name of the mission to beat the Trickster.")
    case .mock:
      String(localized: "Take the mock exam", table: "Today", comment: "Mission: a mock exam")
    case .essay:
      String(localized: "Practice writing", table: "Today", comment: "Mission: write an essay")
    case .practice:
      String(localized: "Practice", table: "Today", comment: "[action] Mission: practice")
    case .pronunciation:
      String(
        localized: "Practice pronunciation", table: "Today", comment: "Mission: pronunciation")
    case .call:
      String(localized: "Have a call", table: "Today", comment: "Mission: a practice call")
    case .askBuddy:
      String(
        localized: "Ask \(buddy) something", table: "Today", comment: "Mission: ask the buddy")
    case .weakSpot:
      detail?.areaTitle.map {
        String(
          localized: "Practice \($0)", table: "Today",
          comment: "[mission] Mission: practice an area")
      } ?? String(localized: "Practice", table: "Today", comment: "[action] Mission: practice")
    case .practiceMistakes:
      String(
        localized: "Practice \(detail?.count ?? 0) mistakes", table: "Practice",
        comment:
          "Opens practice on the mistakes that are ready to fix, saying how many, such as “Practice 3 mistakes”."
      )
    }
  }
}

struct MissionRow: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @ScaledMetric(relativeTo: .body) private var faceSize = MarkColumnMetrics.width

  let mission: StudyMission
  let buddyName: String
  /// What the row is called when it isn't the mission's own name, as a first step's.
  var name: String?
  /// Its place among the missions a result just completed, which stamp in one after another.
  var justDone: Int?
  var isBusy = false
  var failed = false
  var open: (() -> Void)?

  private var opensSomewhere: Bool {
    open != nil && !mission.isDone && mission.opens != nil
  }

  var body: some View {
    let row = RowLayout(stackedMarkSpacing: 4) {
      mark
    } words: {
      text
    } value: {
      if justDone != nil {
        Text("Just done", tableName: "Today", comment: "A mission the result just completed")
          .typeStyle(.meta.weight(.medium))
          .foregroundStyle(.successText)
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityValue(
      mission.isDone && justDone == nil
        ? Text("Done", tableName: "Today", comment: "[completion-status] A mission that's done")
        : Text(""))

    if let open, opensSomewhere {
      // Its caller ignores a second tap while it opens, so it keeps its look.
      Button(action: open) {
        row
          .disclosureChevron(isBusy: isBusy)
      }
      .tint(.primary)
      .accessibilityBusy(isBusy)
    } else {
      row
    }
  }

  private var text: some View {
    let title = Text(name ?? mission.name(buddy: buddyName))
    return VStack(alignment: .leading, spacing: 2) {
      title
        .layoutPart(.label, text: title)
        .typeStyle(.rowTitle)
        .foregroundStyle(mission.isDone && justDone == nil ? .mutedForeground : Color(.foreground))

      if failed {
        FailureLine(
          message: LocalizedStringResource(
            "We couldn’t open this step. Try again.", table: "Today",
            comment: "Under a step of the day, or a mission, that didn't open")
        )
        .layoutPart(.note)
        .typeStyle(.note)
      }
    }
  }

  @ViewBuilder
  private var mark: some View {
    if let justDone {
      StatusMark(status: .done)
        .settles(delay: .beat + Double(justDone) * .stagger)
    } else if mission.isDone {
      StatusMark(status: .done)
    } else if mission.kind == .askBuddy {
      BuddyCharacter(
        look: learner.summary.value?.buddy ?? BuddyLook(), expression: .happy, crop: .face
      )
      .frame(width: faceSize, height: faceSize)
      .accessibilityHidden(true)
    } else if mission.kind == .challenge {
      TricksterCharacter(faceOnly: true)
        .frame(width: faceSize, height: faceSize)
        .accessibilityHidden(true)
    } else {
      KindMark(kind: mission.kind.learnKind)
    }
  }
}

extension StudyMission.Kind {
  /// Mirrors main's `MISSION_MARKS`.
  var learnKind: LearnKind {
    switch self {
    case .call: .conversation
    case .challenge, .weeklyChallenge: .challenge
    case .essay: .essay
    case .finishChapter, .somethingNew, .askBuddy: .lesson
    case .mock: .mock
    case .practice, .practiceMistakes, .weakSpot: .practice
    case .pronunciation, .review: .review
    }
  }

}
