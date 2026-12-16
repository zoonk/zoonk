import Foundation

/// The words of a course's and a language's tests, shared by the plan's row, their screens and the
/// lesson's offer.
enum PlacementTestCopy {
  static func knownLessons(_ count: Int) -> LocalizedStringResource {
    count == 1
      ? LocalizedStringResource(
        "You already know it. It stays in your practice.", table: "Onboarding")
      : LocalizedStringResource(
        "You already know them. They stay in your practice.", table: "Onboarding")
  }

  static func lessonsRestored(_ count: Int) -> LocalizedStringResource {
    count == 1
      ? LocalizedStringResource("The lesson is back in your plan.", table: "Onboarding")
      : LocalizedStringResource("The lessons are back in your plan.", table: "Onboarding")
  }

  static let learnName = LocalizedStringResource(
    "Test what you know", table: "Onboarding")

  /// "Level" alone is the game's level, so the test says whose level it finds.
  static func levelTestName(_ language: String?) -> LocalizedStringResource {
    guard let language, !language.isEmpty else {
      return LocalizedStringResource("Language level test", table: "Onboarding")
    }
    return LocalizedStringResource(
      "\(Locale.current.languageName(language)) level test", table: "Onboarding",
      comment:
        "The test that finds a learner's level in a language, such as \"English level test\". {language} is a language name as in a sentence, like \"English\"."
    )
  }

  static let retakeTomorrow = LocalizedStringResource(
    "You undid these today. Answer again tomorrow to skip them.", table: "Onboarding")

  static func rangeFacts(_ ranges: [PlacementTestResult.SkillRange]) -> [String] {
    ranges.map { skillRange($0.skill, $0.range) }
  }

  static let notNow = LocalizedStringResource(
    "Not now", table: "Onboarding",
    comment: "Leaves the test taken from the plan, or a lesson's offer to check the level, for now")

  /// "40 lessons skipped": the title after a test or a part of it, or the caption under a course's
  /// line on its result.
  static func lessonsSkipped(_ count: Int) -> String {
    count == 0
      ? String(
        localized: "No lessons skipped", table: "Onboarding",
        comment: "The title after a placement test: how many lessons it took out of the plan.")
      : String(
        localized: "\(count) lessons skipped", table: "Onboarding",
        locale: .appLanguage,
        comment: "The title after a placement test: how many lessons it took out of the plan.")
  }

  /// Over the chapter's name on a course test's result.
  static let youStartHere = LocalizedStringResource(
    "You start here", table: "Onboarding",
    comment: "Over the name of the chapter a course's placement test starts the learner in.")

  /// The plan's last course result, when a new test can start.
  static let takeTestAgain = LocalizedStringResource(
    "Take the test again", table: "Onboarding",
    comment:
      "A quiet action on the result of a placement test opened again from the plan: it offers a new test."
  )

  static func skillRange(_ skill: LevelTest.Skill, _ range: LevelRange) -> String {
    switch skill {
    case .listening:
      String(
        localized: "Listening \(range.shown)", table: "Onboarding",
        comment: "A CEFR level range the test found for listening, such as \"B1–B2\"")
    default:
      String(
        localized: "Reading \(range.shown)", table: "Onboarding",
        comment: "A CEFR level range the test found for reading, such as \"B1–B2\"")
    }
  }

  static func levelLabel(_ code: String) -> String {
    let name: String
    switch code {
    case "A1": name = String(localized: "Beginner", table: "Onboarding")
    case "A2": name = String(localized: "Elementary", table: "Onboarding")
    case "B1": name = String(localized: "Intermediate", table: "Onboarding")
    case "B2": name = String(localized: "Upper intermediate", table: "Onboarding")
    case "C1": name = String(localized: "Advanced", table: "Onboarding")
    case "C2": name = String(localized: "Proficient", table: "Onboarding")
    default: return code
    }
    return "\(code) (\(name))"
  }

  static func spokenRange(_ range: LevelRange) -> String {
    range.high == range.low
      ? levelLabel(range.low)
      : String(
        localized: "\(levelLabel(range.low)) to \(levelLabel(range.high))", table: "Onboarding")
  }

  static func testOut(_ level: String) -> String {
    String(
      localized: "Test out of \(level)", table: "Onboarding",
      comment: "A short test of one language level, such as \"Test out of B2\"")
  }

  /// Main's row end: the next question of an open test, or the last one's result behind the row.
  static func rowEnd(_ test: PlanPlacementTest) -> String? {
    let open: (answered: Int, total: Int)? =
      if let attempt = test.attempt {
        (attempt.answered, attempt.questions)
      } else if test.kind == .language, test.state == .continue {
        test.answered.flatMap { answered in test.total.map { (answered, $0) } }
      } else {
        nil
      }

    // A question is named only while there's one to ask: at the ceiling the test is still open
    // until it's finished.
    if let open {
      return open.answered < open.total ? TestCopy.question(open.answered + 1, of: open.total) : nil
    }

    return test.result == nil ? nil : TestCopy.result
  }
}
