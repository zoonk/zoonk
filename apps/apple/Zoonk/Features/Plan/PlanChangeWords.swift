import Foundation

/// An operation of a plan change, read for the words that name it. Every field but `kind` belongs
/// to some kinds only.
struct PlanChangeOperation: Decodable, Equatable, Sendable {
  struct Part: Decodable, Equatable, Sendable {
    let area: String
    let name: String
  }

  struct Skill: Decodable, Equatable, Sendable {
    let name: String
  }

  struct BaseChoiceEntry: Decodable, Equatable, Sendable {
    let choice: BaseChoice
  }

  let kind: String
  var activities: [String]?
  var aim: String?
  var audience: String?
  var anchorLessonId: String?
  var areas: [String]?
  /// `easier`, `standard`, `harder`, `moreExplanation`, `balanced` or `morePractice`.
  var bias: String?
  var choices: [BaseChoiceEntry]?
  var estimated: Bool?
  /// `conversation` or `balanced`.
  var focus: String?
  var fullCourse: Bool?
  var group: String?
  var minutes: Int?
  var parts: [Part]?
  var skillIds: [String]?
  var skills: [Skill]?
  /// `pastBasics` or `basics`.
  var start: String?
  var startDate: String?
  var subjects: [String]?
  var targetDate: String?
  var to: String?
  var weekdays: [Int]?
}

/// Main's `useChangeWords`: a proposed change asks a question in the learner's words, once applied
/// it says what it did. What it moves is never said here: that's `PlanEffectDiff`.
enum PlanChangeWords {
  /// What a card shows: its title, and at most one sentence under it.
  struct Words: Equatable {
    let title: String
    let why: String?
  }

  static func words(
    kind: String, source: String, status: String, operations: [PlanChangeOperation],
    reason: String?, effect: PlanEffect?, dateKind: GoalDateKind, lessonsSkipped: Int = 0
  ) -> Words {
    if let system = systemSentence(kind: kind, effect: effect, lessonsSkipped: lessonsSkipped) {
      return Words(title: system, why: nil)
    }

    let first = operations.first

    if source == "ownLevel", first?.kind == "addSkills" {
      let skills = planTopicList((first?.skills ?? []).map(\.name))
      return Words(
        title: String(
          localized: "For your new level, these come first: \(skills).", table: "Plan"),
        why: nil)
    }

    if source == "focusTest", first?.kind == "focusAreas", let areas = first?.areas,
      !areas.isEmpty
    {
      return Words(
        title: String(
          localized:
            "Your Focus test suggests more time for \(areas.formatted(.list(type: .and))).",
          table: "Today", comment: "A focus the learner's Focus test answers propose; then subjects"
        ),
        why: nil)
    }

    if ["proposed", "declined", "replaced"].contains(status) {
      return asked(
        source: source, operations: operations, reason: reason, effect: effect, dateKind: dateKind)
    }

    return Words(
      title: operations.isEmpty
        ? String(localized: "Your plan changed.", table: "Plan", comment: "A plan change, applied")
        : statements(operations, dateKind: dateKind),
      why: nil)
  }

  /// Each operation's applied statement, one after the other.
  static func statements(_ operations: [PlanChangeOperation], dateKind: GoalDateKind) -> String {
    operations.map { statement($0, dateKind: dateKind) }.joinedSentences()
  }

  /// The line under a change once it's answered. A switch of whom the lessons are for has none:
  /// its new lessons are still being written, and the goal's rebuild says how that goes.
  static func appliedLine(todaySession: String?, switchesAudience: Bool = false) -> String? {
    if switchesAudience {
      return nil
    }

    return switch todaySession {
    case "changed":
      String(
        localized: "Done. Today's lessons changed too.", table: "Plan",
        comment: "A plan change was applied, and today's lessons follow it")
    case "unchanged":
      String(
        localized: "Done. The change starts on your next study day.", table: "Plan",
        comment: "A plan change was applied from the next study day")
    default:
      String(localized: "Done.", table: "Plan", comment: "A plan change was applied")
    }
  }

  private static func asked(
    source: String, operations: [PlanChangeOperation], reason: String?, effect: PlanEffect?,
    dateKind: GoalDateKind
  ) -> Words {
    if let around = estimatedDateQuestion(operations) {
      return Words(title: around, why: reason)
    }

    if source == "phaseDates" {
      let phaseDates = phaseDatesQuestion(effect)
      return Words(title: phaseDates.title, why: reason ?? phaseDates.why)
    }

    if let only = operations.first, operations.count == 1,
      let own = question(only, dateKind: dateKind)
    {
      return Words(title: own, why: reason ?? sourceReason(source))
    }

    return Words(
      title: String(
        localized: "Change your plan?", table: "Plan",
        comment: "Title of a plan change that makes several changes at once"),
      why: reason ?? (operations.isEmpty ? nil : statements(operations, dateKind: dateKind)))
  }

  /// Main's `useEstimatedDateQuestion`: a notice that gives only a likely date asks about that
  /// date; every other date reads as any date.
  private static func estimatedDateQuestion(_ operations: [PlanChangeOperation]) -> String? {
    guard let day = operations.first(where: { $0.kind == "setNoticeDate" }),
      day.estimated == true, let target = day.targetDate
    else {
      return nil
    }

    let date = PlanDate.format(target, .sentence, today: PlanDate.today())
    return String(localized: "Set your exam date to around \(date)?", table: "Plan")
  }

  /// Main's `useSourceReason`: why a proposal the plan made by itself is asked, where it saved no
  /// reason of its own.
  private static func sourceReason(_ source: String) -> String? {
    source == "unitCallSkips"
      ? String(
        localized: "You skipped most of your calls lately.", table: "Plan",
        comment:
          "Why Zoonk asks whether a language plan should practice every skill evenly instead of conversation: the learner skipped most of the short calls after their units."
      )
      : nil
  }

  /// A change the plan made by itself says why in one sentence.
  private static func systemSentence(kind: String, effect: PlanEffect?, lessonsSkipped: Int)
    -> String?
  {
    switch kind {
    case "testedOut":
      skippedSentence(lessonsSkipped)
    case "relearn":
      lessonsSkipped > 0
        ? [skippedSentence(lessonsSkipped), relearnSentence(effect)].joinedSentences()
        : relearnSentence(effect)
    case "missedDays":
      String(
        localized: "Your plan changed to make up for the days you missed.", table: "Plan",
        comment: "A plan change the plan made after missed study days")
    case "estimateUpdated":
      effect.map { $0.lessonsAdded != $0.lessonsRemoved } == true
        ? String(
          localized: "Your plan changed to match the time your lessons take.", table: "Plan",
          comment: "A plan change the plan made because lessons take more or less time than planned"
        )
        : nil
    case "coverageChanged":
      effect?.fromPlacement == true
        ? String(
          localized: "Your test answers changed your plan.", table: "Plan",
          comment: "A plan change the learner's test answers made")
        : String(localized: "Your plan changed.", table: "Plan", comment: "A plan change, applied")
    default:
      nil
    }
  }

  /// What a test or a day's checks took out of the plan.
  static func skippedSentence(_ lessons: Int) -> String {
    String(
      localized: "Skipped \(lessons) lessons you already know.", table: "Plan",
      locale: .appLanguage,
      comment: "One day's plan change: how many lessons the learner's answers took out of the plan")
  }

  /// Main's `useRelearnSentence`: the topics a missed question brought back, by name while they're
  /// few, else counted by subject.
  private static func relearnSentence(_ effect: PlanEffect?) -> String {
    let areas = effect?.topicsAdded ?? []
    let topics = areas.flatMap { $0.topics.map(planTopicWords) }

    guard topics.count > 3 else {
      let names = topics.formatted(.list(type: .and))

      return topics.count == 1
        ? String(
          localized: "\(names) is back in your plan: you missed a question on it.", table: "Plan",
          comment: "A plan change: a topic came back after a missed question; the topic's name")
        : String(
          localized: "\(names) are back in your plan: you missed questions on them.", table: "Plan",
          comment: "A plan change: topics came back after missed questions; their names")
    }

    let named = areas.prefix(3).map(\.area)
    let more = areas.count - named.count
    let others =
      more > 0
      ? [
        String(
          localized: "\(more) other subjects", table: "Plan",
          locale: .appLanguage,
          comment: "The rest of the subjects a plan change names, such as \"2 other subjects\"")
      ] : []
    let subjects = (named + others).formatted(.list(type: .and))

    let count = String(
      localized: "\(topics.count) topics", table: "Plan",
      locale: .appLanguage,
      comment: "How many topics a plan change brought back, such as \"5 topics\"")

    return String(
      localized: "\(count) from \(subjects) are back in your plan: you missed questions on them.",
      table: "Plan",
      comment:
        "A plan change: how many topics came back after missed questions, such as \"5 topics\", then their subjects"
    )
  }

  // MARK: Questions

  /// Nil when the operation has no question of its own.
  static func question(_ operation: PlanChangeOperation, dateKind: GoalDateKind) -> String? {
    areaQuestion(operation) ?? timeQuestion(operation) ?? dateQuestion(operation, dateKind)
      ?? lessonsQuestion(operation)
  }

  private static func subjects(_ operation: PlanChangeOperation) -> String {
    let parts = operation.kind == "focusAreas" ? operation.parts ?? [] : []

    return (operation.areas ?? []).map { area in
      parts.first { $0.area == area }?.name ?? area
    }
    .formatted(.list(type: .and))
  }

  private static func areaQuestion(_ operation: PlanChangeOperation) -> String? {
    let subjects = subjects(operation)

    switch operation.kind {
    case "addSkills":
      let topics = planTopicList((operation.skills ?? []).map(\.name))
      return String(
        localized: "Add to your plan: \(topics)?", table: "Plan",
        comment:
          "Asks whether to add topics to the learner's plan. {topics} lists their names, which are often actions themselves, such as “Memorize An-Nahl”, so they stay after the colon rather than inside the sentence."
      )
    case "focusAreas":
      return (operation.areas ?? []).isEmpty
        ? String(
          localized: "Remove your focus?", table: "Plan",
          comment: "Asks to stop giving any subject more time")
        : String(
          localized: "Focus on \(subjects)?", table: "Plan",
          comment: "Asks to give these subjects more time")
    case "reduceAreas":
      return String(
        localized: "Less time for \(subjects)?", table: "Plan",
        comment: "Asks to give these subjects less time")
    case "skipAreas":
      return String(
        localized: "Take \(subjects) out of your plan?", table: "Plan",
        comment: "Asks to leave these subjects out of the plan")
    case "restoreAreas":
      return String(
        localized: "Add \(subjects) back to your plan?", table: "Plan",
        comment: "Asks to bring subjects the learner took out back into the plan")
    case "setAreaStart":
      return operation.start == "pastBasics"
        ? String(
          localized: "Skip the basics of \(subjects)?", table: "Plan",
          comment: "Asks to start these subjects past their basics")
        : String(
          localized: "Start \(subjects) from the basics?", table: "Plan",
          comment: "Asks to start these subjects from their basics")
    default:
      return nil
    }
  }

  private static func days(_ operation: PlanChangeOperation) -> String {
    (operation.weekdays ?? []).map(planWeekdayName).formatted(.list(type: .and))
  }

  private static func timeQuestion(_ operation: PlanChangeOperation) -> String? {
    let time = planDurationText(minutes: Double(operation.minutes ?? 0))
    let today = PlanDate.today()

    switch operation.kind {
    case "setDailyMinutes":
      return String(
        localized: "Study \(time) a day?", table: "Plan",
        comment: "Asks to change the time a day; the argument is a duration like \"30 min\"")
    case "setWeekdayMinutes":
      let days = days(operation)

      guard operation.minutes == 0 else {
        return String(
          localized: "Study \(time) on \(days)?", table: "Plan",
          comment:
            "Asks to change some weekdays' time; the first argument is a duration, the second weekdays"
        )
      }

      return String(
        localized: "Rest every \(days)?", table: "Plan",
        comment:
          "Asks whether to stop studying on these weekdays every week; the argument lists them, such as “Saturday” or “Saturday and Sunday”"
      )
    case "addLightWeek":
      let date = PlanDate.longDay(operation.startDate ?? today, today: today)
      return String(
        localized: "Take a lighter week from \(date), at half the time?", table: "Plan",
        comment: "Asks to study half the time for a week; the argument is a day like \"May 5\"")
    case "moveWeeklyEvent":
      let date = PlanDate.longDay(operation.to ?? today, today: today)
      return String(
        localized: "Move this week's challenge to \(date)?", table: "Plan",
        comment: "Asks to move the week's challenge; the argument is a day like \"May 5\"")
    default:
      return nil
    }
  }

  private static func dateQuestion(_ operation: PlanChangeOperation, _ dateKind: GoalDateKind)
    -> String?
  {
    let today = PlanDate.today()

    switch operation.kind {
    case "setTargetDate", "setNoticeDate":
      guard let target = operation.targetDate else {
        return String(
          localized: "Study without an end date?", table: "Plan",
          comment: "Asks to drop the goal's date")
      }

      let date = PlanDate.longDay(target, today: today)

      switch dateKind {
      case .exam:
        return String(
          localized: "Move your exam date to \(date)?", table: "Plan",
          comment: "Asks to move the exam's date; the argument is a day like \"May 5\"")
      case .goal:
        return String(
          localized: "Move your end date to \(date)?", table: "Plan",
          comment: "Asks to move the goal's end date; the argument is a day like \"May 5\"")
      case .unknown:
        return String(
          localized: "Move your date to \(date)?", table: "Plan",
          comment: "Asks to move the goal's date; the argument is a day like \"May 5\"")
      }
    case "setFullCourse":
      return operation.fullCourse == true
        ? String(
          localized: "Keep studying after the exam?", table: "Plan",
          comment: "Asks to keep studying what's left after the exam")
        : String(
          localized: "End your plan at the exam?", table: "Plan",
          comment: "Asks to stop the plan at the exam")
    default:
      return nil
    }
  }

  private static func lessonsQuestion(_ operation: PlanChangeOperation) -> String? {
    switch operation.kind {
    case "skipActivities":
      let activities = (operation.activities ?? []).map(planActivityName)
        .formatted(.list(type: .and))
      return String(
        localized: "Take \(activities) out of your lessons?", table: "Plan",
        comment: "Asks to leave practice activities out of the lessons, such as Listening")
    case "restoreActivities":
      let activities = (operation.activities ?? []).map(planActivityName)
        .formatted(.list(type: .and))
      return String(
        localized: "Bring \(activities) back to your lessons?", table: "Plan",
        comment: "Asks to bring practice activities back to the lessons, such as Listening")
    case "setPracticeBias":
      return operation.bias == "morePractice"
        ? String(localized: "More practice?", table: "Plan", comment: "Asks for more practice")
        : String(
          localized: "More explanation?", table: "Plan", comment: "Asks for more explanation")
    case "setDifficultyBias":
      switch operation.bias {
      case "harder":
        return String(
          localized: "Harder lessons?", table: "Plan", comment: "Asks for harder lessons")
      case "easier":
        return String(
          localized: "Easier lessons?", table: "Plan", comment: "Asks for easier lessons")
      default:
        return String(
          localized: "Back to the usual difficulty?", table: "Plan",
          comment: "Asks to go back to lessons at the usual difficulty")
      }
    case "setBaseChoices":
      return String(
        localized: "Change your prerequisites?", table: "Plan",
        comment: "Asks to change how much of the prerequisites the plan studies")
    case "setAudience":
      return AudienceWords.question(GoalAudience.Audience(operation: operation.audience))
    case "setAim":
      return String(
        localized: "Study up to \(operation.aim ?? "")?", table: "Plan",
        comment:
          "Asks to change the level a language course goes up to; the argument is a level like B1"
      )
    case "setLanguageFocus":
      return operation.focus == "conversation"
        ? String(
          localized: "Practice conversation most?", table: "Plan",
          comment:
            "Asks whether a language plan should practice speaking with people most, with short calls and practice said out loud."
        )
        : String(
          localized: "Practice reading, listening, writing and speaking evenly?", table: "Plan",
          comment:
            "Asks whether a language plan should practice every skill (reading, listening, writing, speaking) evenly."
        )
    case "fitLessons":
      return String(
        localized: "Add the lessons that fit your time?", table: "Plan",
        comment: "Asks to bring in the lessons the learner's time fits")
    case "setExtras":
      return operation.skillIds?.isEmpty == false
        ? String(localized: "Study exam strategy too?", table: "Plan")
        : String(localized: "Take exam strategy out of your plan?", table: "Plan")
    default:
      return nil
    }
  }

  /// One thing moves: which, and why in the learner's terms.
  private static func phaseDatesQuestion(_ effect: PlanEffect?) -> Words {
    let moves = effect?.phaseEnds ?? []
    let late = moves.filter { $0.lessonsFirst == true }
    let resting = moves.filter { $0.restDay == true }

    if late.count > 1 {
      return Words(
        title: String(
          localized: "Move your phase dates later?", table: "Plan",
          comment: "Asks to move several phases' ends later"),
        why: String(
          localized: "That gives you time to finish each phase's lessons.", table: "Plan",
          comment: "Why moving several phases' ends later"))
    }

    if let first = late.first {
      let days = PlanDate.days(from: first.before, to: first.after)

      return Words(
        title: String(
          localized: "Move the end of \(first.name) \(days) days later?", table: "Plan",
          locale: .appLanguage,
          comment: "Asks to move a phase's end later; the first argument is the phase's name"),
        why: String(
          localized: "That gives you time to finish its lessons.", table: "Plan",
          comment: "Why moving a phase's end later"))
    }

    if resting.count > 1 {
      return Words(
        title: String(
          localized: "Move your phase dates off rest days?", table: "Plan",
          comment: "Asks to move phases' ends off days the learner doesn't study"),
        why: nil)
    }

    if let rest = resting.first {
      let day = PlanDate.weekdayName(rest.before)

      return Words(
        title: String(
          localized: "Move the end of \(rest.name) off \(day)?", table: "Plan",
          comment: "Asks to move a phase's end off a weekday; the second argument is a weekday"),
        why: String(
          localized: "\(day.labelCased()) is a day you don't study.", table: "Plan",
          comment: "Why moving a phase's end; the argument is a weekday"))
    }

    return Words(
      title: String(
        localized: "Move your phase dates?", table: "Plan", comment: "Asks to move the phases' ends"
      ),
      why: nil)
  }

  // MARK: Applied statements

  static func statement(_ operation: PlanChangeOperation, dateKind: GoalDateKind) -> String {
    let subjects = subjects(operation)
    let count = (operation.areas ?? []).count
    let time = planDurationText(minutes: Double(operation.minutes ?? 0))
    let today = PlanDate.today()

    switch operation.kind {
    case "addSkills":
      return addedStatement(
        planTopicList((operation.skills ?? []).map(\.name)), count: (operation.skills ?? []).count)
    case "focusAreas":
      return count > 0
        ? String(
          localized: "Your focus: \(subjects).", table: "Plan",
          comment: "Says the plan gives these subjects more time")
        : String(
          localized: "Your plan has no focus.", table: "Plan",
          comment: "Says the plan no longer gives any subject more time")
    case "reduceAreas":
      return String(
        localized: "Less time for \(subjects).", table: "Plan",
        comment: "Says the plan gives these subjects less time")
    case "skipAreas":
      return count == 1
        ? String(
          localized: "\(subjects) isn't in your plan.", table: "Plan",
          comment: "Says one subject left the plan")
        : String(
          localized: "\(subjects) aren't in your plan.", table: "Plan",
          comment: "Says several subjects left the plan")
    case "restoreAreas":
      return addedStatement(subjects, count: count)
    case "setAreaStart":
      if operation.start == "pastBasics" {
        return String(
          localized: "Your plan skips the basics of \(subjects).", table: "Plan",
          comment: "Says the plan starts these subjects past their basics")
      }

      return count == 1
        ? String(
          localized: "\(subjects) starts from the basics.", table: "Plan",
          comment: "Says one subject starts from its basics")
        : String(
          localized: "\(subjects) start from the basics.", table: "Plan",
          comment: "Says several subjects start from their basics")
    case "setDailyMinutes":
      return String(
        localized: "You now study \(time) a day.", table: "Plan",
        comment: "Says the time a day changed; the argument is a duration like \"30 min\"")
    case "setWeekdayMinutes":
      let days = days(operation).labelCased()

      return operation.minutes == 0
        ? String(
          localized: "\(days): rest day.", table: "Plan",
          comment: "Says weekdays became rest days; the argument lists weekdays")
        : String(
          localized: "\(days): \(time) a day.", table: "Plan",
          comment: "Says weekdays' time changed; the first argument lists weekdays")
    case "addLightWeek":
      return String(
        localized:
          "A lighter week from \(PlanDate.longDay(operation.startDate ?? today, today: today)), at half the time.",
        table: "Plan", comment: "Says a week at half the time starts; the argument is a day")
    case "moveWeeklyEvent":
      return String(
        localized:
          "This week's challenge moved to \(PlanDate.longDay(operation.to ?? today, today: today)).",
        table: "Plan", comment: "Says the week's challenge moved; the argument is a day")
    case "setTargetDate", "setNoticeDate":
      return dateStatement(operation.targetDate, dateKind: dateKind)
    case "setFullCourse":
      return fullCourseStatement(operation.fullCourse == true)
    case "skipActivities":
      return String(
        localized:
          "Your lessons no longer have \((operation.activities ?? []).map(planActivityName).formatted(.list(type: .and))).",
        table: "Plan", comment: "Says practice activities left the lessons, such as Listening")
    case "restoreActivities":
      return String(
        localized:
          "\((operation.activities ?? []).map(planActivityName).formatted(.list(type: .and))) back in your lessons.",
        table: "Plan", comment: "Says practice activities are back in the lessons")
    case "setPracticeBias":
      return operation.bias == "morePractice"
        ? String(
          localized: "More practice from now on.", table: "Plan",
          comment: "Says the lessons have more practice")
        : String(
          localized: "More explanation from now on.", table: "Plan",
          comment: "Says the lessons have more explanation")
    case "setDifficultyBias":
      switch operation.bias {
      case "harder":
        return String(
          localized: "Harder lessons from now on.", table: "Plan",
          comment: "Says the lessons are harder")
      case "easier":
        return String(
          localized: "Easier lessons from now on.", table: "Plan",
          comment: "Says the lessons are easier")
      default:
        return String(
          localized: "Lessons at the usual difficulty from now on.", table: "Plan",
          comment: "Says the lessons are back at the usual difficulty")
      }
    case "setBaseChoices":
      return planBaseChoicesStatement((operation.choices ?? []).map(\.choice))
    case "setAudience":
      return AudienceWords.statement(GoalAudience.Audience(operation: operation.audience))
    case "setAim":
      return aimStatement(operation.aim ?? "")
    case "setLanguageFocus":
      return operation.focus == "conversation"
        ? String(localized: "Your plan now practices conversation most.", table: "Plan")
        : String(
          localized: "Your plan now practices reading, listening, writing and speaking evenly.",
          table: "Plan")
    case "fitLessons":
      return String(
        localized: "Lessons added to your plan.", table: "Plan",
        comment: "Says the lessons the learner's time fits joined the plan")
    case "setExtras":
      return operation.skillIds?.isEmpty == false
        ? String(localized: "Exam strategy added to your plan.", table: "Plan")
        : String(localized: "Exam strategy isn't in your plan.", table: "Plan")
    case "fitPhaseDates":
      return String(
        localized: "Your phase dates moved.", table: "Plan", comment: "Says the phases' ends moved")
    case "setExamChoice":
      return String(
        localized:
          "\(operation.group ?? ""): \((operation.subjects ?? []).formatted(.list(type: .and))).",
        table: "Plan",
        comment:
          "Says which options the plan studies for an exam's choice: the choice, like its foreign language, then the options"
      )
    default:
      return String(
        localized: "Your plan changed.", table: "Plan", comment: "A plan change, applied")
    }
  }

  private static func addedStatement(_ names: String, count: Int) -> String {
    count == 1
      ? String(
        localized: "\(names) added to your plan.", table: "Plan",
        comment: "[single-topic] Says one topic or subject joined the plan")
      : String(
        localized: "planChangeSeveralAdded", defaultValue: "\(names) added to your plan.",
        table: "Plan",
        comment: "[topic-list] Says several topics or subjects joined the plan, named as a list")
  }

  static func dateStatement(_ target: String?, dateKind: GoalDateKind) -> String {
    guard let target else {
      return String(
        localized: "Your plan has no end date.", table: "Plan",
        comment: "Says the goal no longer has a date")
    }

    let date = PlanDate.longDay(target, today: PlanDate.today())

    switch dateKind {
    case .exam:
      return String(
        localized: "Exam date: \(date).", table: "Plan",
        comment: "Says the exam's date changed; the argument is a day like \"May 5\"")
    case .goal:
      return String(
        localized: "End date: \(date).", table: "Plan",
        comment: "Says the goal's end date changed; the argument is a day like \"May 5\"")
    case .unknown:
      return String(
        localized: "Date moved to \(date).", table: "Plan",
        comment: "Says the goal's date changed; the argument is a day like \"May 5\"")
    }
  }

  static func fullCourseStatement(_ on: Bool) -> String {
    on
      ? String(
        localized: "Your plan goes on after the exam.", table: "Plan",
        comment: "Says the plan keeps studying after the exam")
      : String(
        localized: "Your plan ends at the exam.", table: "Plan",
        comment: "Says the plan stops at the exam")
  }

  static func aimStatement(_ aim: String) -> String {
    String(
      localized: "You now study up to \(aim).", table: "Plan")
  }
}

/// "Prerequisites: 8 with every lesson, 3 with the first lessons only and 2 skipped."
func planBaseChoicesStatement(_ choices: [BaseChoice]) -> String {
  let count = { (choice: BaseChoice) in choices.filter { $0 == choice }.count }
  let deep = count(.deep)
  let essential = count(.essential)
  let quick = count(.quick)
  let skip = count(.skip)
  let parts = [
    deep > 0
      ? String(
        localized: "\(deep) with every lesson", table: "Plan",
        locale: .appLanguage,
        comment: "Part of the prerequisites statement: how many are studied with every lesson")
      : nil,
    essential > 0
      ? String(
        localized: "\(essential) with the first lessons only", table: "Plan",
        locale: .appLanguage,
        comment:
          "Part of the prerequisites statement: how many are studied with their first lessons only")
      : nil,
    quick > 0
      ? String(
        localized: "\(quick) with one short lesson", table: "Plan",
        locale: .appLanguage,
        comment: "Part of the prerequisites statement: how many are studied with one short lesson")
      : nil,
    skip > 0
      ? String(
        localized: "\(skip) skipped", table: "Plan",
        locale: .appLanguage, comment: "Part of the prerequisites statement: how many are skipped")
      : nil,
  ].compactMap(\.self)

  return String(
    localized: "Prerequisites: \(parts.formatted(.list(type: .and))).", table: "Plan",
    comment: "Says how the plan studies its prerequisites; the argument lists the choices")
}

/// A language plan's activities, in the order its settings list them.
let planActivities = ["vocabulary", "listening", "writing", "speaking"]

/// A weekday every week, as a plan's mock exams come on it; Sunday counted 0.
func planWeekdays(_ weekday: Int) -> String {
  switch weekday {
  case 0:
    String(
      localized: "Sundays", table: "Plan", comment: "Every Sunday, as in 'Mock exams: Sundays'")
  case 1:
    String(
      localized: "Mondays", table: "Plan", comment: "Every Monday, as in 'Mock exams: Mondays'")
  case 2:
    String(
      localized: "Tuesdays", table: "Plan", comment: "Every Tuesday, as in 'Mock exams: Tuesdays'")
  case 3:
    String(
      localized: "Wednesdays", table: "Plan",
      comment: "Every Wednesday, as in 'Mock exams: Wednesdays'")
  case 4:
    String(
      localized: "Thursdays", table: "Plan",
      comment: "Every Thursday, as in 'Mock exams: Thursdays'")
  case 5:
    String(
      localized: "Fridays", table: "Plan", comment: "Every Friday, as in 'Mock exams: Fridays'")
  default:
    String(
      localized: "Saturdays", table: "Plan",
      comment: "Every Saturday, as in 'Mock exams: Saturdays'")
  }
}

func planActivityName(_ activity: String) -> String {
  switch activity {
  case "vocabulary": String(localized: "New words", table: "Plan", comment: "Practice activity")
  case "listening": String(localized: "Listening", table: "Plan", comment: "Practice activity")
  case "writing": String(localized: "Writing", table: "Plan", comment: "Practice activity")
  default: String(localized: "Speaking", table: "Plan", comment: "Practice activity")
  }
}
