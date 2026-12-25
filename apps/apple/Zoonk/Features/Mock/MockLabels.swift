import SwiftUI

enum MockLabels {
  static func writtenPlace(_ prompt: WritingPrompt?, area: String?) -> String {
    let name = prompt?.part ?? area ?? String(localized: "Written part", table: "Mock")
    guard let place = prompt?.place, place.total > 1 else { return name }
    let position = String(
      localized: "\(String(place.number)) of \(String(place.total))", table: "Mock",
      comment: "A written test question's place, like '1 of 2'")
    return [name, position].joinedFacts()
  }

  /// How many of the section's questions are answered, beside the answer sheet's title.
  static func answered(_ count: Int) -> LocalizedStringResource {
    count == 0
      ? LocalizedStringResource("0 answered", table: "Mock")
      : LocalizedStringResource("\(count) answered", table: "Mock", locale: .appLanguage)
  }

  /// Never 0: the answer sheet says it only once the learner marked one.
  static func unsure(_ count: Int) -> LocalizedStringResource {
    LocalizedStringResource(
      "\(count) not sure", table: "Mock",
      locale: .appLanguage,
      comment:
        "On the mock exam's answer sheet, after \"34 answered ·\": how many answers the learner marked with the \"Not sure\" button, as in \"34 answered · 3 not sure\". Keep it as short as the English. The number is 1 or more."
    )
  }

  /// The section's questions, on the question map and the answer sheet.
  static var questions: Text {
    Text(
      "Questions", tableName: "Mock", comment: "[question-label] The answer sheet's questions")
  }

  /// A question cell the learner marked "Not sure", by its name.
  static func unsureCell(_ name: String) -> Text {
    Text(
      "\(name), not sure", tableName: "Mock",
      comment:
        "A cell of the mock exam's answer sheet the learner marked with the \"Not sure\" button. %@ is \"Question 12\" or \"Written part\", so use a form that agrees with both."
    )
  }

  static var answeredMark: Text { Text("Answered", tableName: "Mock") }
  static var blankMark: Text { Text("Unanswered", tableName: "Mock") }

  static func title(number: Int) -> String {
    String(
      localized: "Mock exam \(number)", table: "Mock", locale: .appLanguage,
      comment: "A mock exam's name, by its number")
  }

  static func sectionTitle(_ section: MockSection) -> String {
    section.name
      ?? String(
        localized: "Section \(section.index + 1)", table: "Mock",
        locale: .appLanguage, comment: "A section without a name")
  }

  static func questionPlace(number: Int, total: Int, area: String? = nil) -> LocalizedStringResource
  {
    if let area {
      return LocalizedStringResource(
        "Question \(number) of \(total)\u{00A0}· \(area)", table: "Mock",
        locale: .appLanguage, comment: "A question's place in the mock, with its subject")
    }

    return LocalizedStringResource(
      "Question \(number) of \(total)", table: "Mock", locale: .appLanguage,
      comment: "A question's place in the mock")
  }

  static func daySize(fullLength: Bool, day: Int?) -> String {
    switch (fullLength, day) {
    case (true, let day?):
      String(
        localized: "Day \(day)", table: "Mock",
        locale: .appLanguage,
        comment: "A mock exam of one whole day of an exam held over several days")
    case (false, let day?):
      String(
        localized: "Half of day \(day)", table: "Mock",
        locale: .appLanguage,
        comment: "A mock exam of half of one day of an exam held over several days")
    case (true, nil):
      String(localized: "The full exam", table: "Mock", comment: "A mock exam of the whole exam")
    case (false, nil):
      String(localized: "Half the exam", table: "Mock", comment: "A mock exam of half the exam")
    }
  }

  /// An exam of several tests: the full option names each, and each can be taken alone.
  static func examTests(_ options: [MockOption]) -> Int {
    let offersEachTest = options.contains { $0.kind == .objective }
    return offersEachTest ? (options.first { $0.kind == .full }?.sections?.count ?? 0) : 0
  }

  static func questionCount(_ questions: Int) -> String {
    String(
      localized: "\(questions) questions", table: "Mock",
      comment: "[assessment-count] The number of questions in a mock exam.")
  }

  /// Its questions and time, as the picked mock says them over Start.
  static func size(_ option: MockOption) -> String {
    [
      option.questions > 0 ? questionCount(option.questions) : nil,
      studyDuration(minutes: option.minutes),
    ].compactMap(\.self).joinedFacts()
  }

  static func optionName(_ option: MockOption, severalDays: Bool, tests: Int = 0) -> String {
    if option.kind == .objective || option.kind == .written {
      let names = option.sections?.map(\.name) ?? option.written
      return names.isEmpty
        ? String(localized: "Written part", table: "Mock")
        : names.formatted(.list(type: .and).locale(.appLanguage))
    }

    if !severalDays, option.kind == .full, tests > 1 {
      return tests == 2
        ? String(localized: "Both tests", table: "Mock", comment: "A mock exam of both tests")
        : String(
          localized: "All \(tests) tests", table: "Mock",
          comment: "A mock exam of every test of an exam")
    }

    if option.kind == .area {
      return option.areas.first ?? option.area
        ?? String(localized: "One subject", table: "Mock", comment: "A one-subject mock")
    }

    let unpicked = option.leftOut.compactMap { $0.part == .choice ? $0.name : nil }

    if option.kind == .full, !unpicked.isEmpty {
      let names = unpicked.formatted(.list(type: .and))

      return severalDays
        ? String(
          localized: "Day \(option.day ?? 1), without \(names)", table: "Mock",
          locale: .appLanguage,
          comment:
            "A mock exam of one whole day, of an exam held over several days, without the tests the learner hasn't picked an option for yet"
        )
        : String(
          localized: "The full exam, without \(names)", table: "Mock",
          comment:
            "A mock exam of the whole exam without the tests the learner hasn't picked an option for yet"
        )
    }

    return daySize(
      fullLength: option.kind == .full, day: severalDays ? (option.day ?? 1) : nil)
  }

  /// What a mock exam leaves out, in Details. Numeric and short answers say nothing: they're
  /// asked as choices.
  static func leftOut(_ leftOut: MockLeftOut) -> String? {
    switch (leftOut.part, leftOut.name) {
    case (.choice, let name):
      String(
        localized: "\(name ?? "") isn’t in your mock exams until you pick which one you take.",
        table: "Mock",
        comment:
          "The argument is a part of the exam, such as a specialty's own test, that the learner hasn't picked an option for yet"
      )
    case (.listening, let name?), (.speaking, let name?), (.written, let name?):
      String(localized: "\(name) isn’t in mock exams yet.", table: "Mock")
    case (.practical, let name?):
      String(localized: "\(name) can’t be part of a mock exam.", table: "Mock")
    case (.listening, nil):
      String(localized: "Listening isn’t in mock exams yet.", table: "Mock")
    case (.speaking, nil):
      String(localized: "The speaking part isn’t in mock exams yet.", table: "Mock")
    case (.practical, nil):
      String(localized: "The practical test can’t be part of a mock exam.", table: "Mock")
    case (.written, nil):
      nil
    case (.numeric, _), (.shortAnswer, _):
      nil
    case (.writtenInFull, let name):
      String(
        localized: "\(name ?? "") is only in full mock exams.", table: "Mock",
        comment: "A written part only full mock exams ask")
    }
  }

  static func number(_ value: Double, locale: Locale = .appLanguage) -> String {
    ActivityNumberFormat.format(value, digits: 2, locale: locale)
  }

  static func points(_ value: Double) -> String {
    let rounded = (value * 100).rounded() / 100

    return rounded == rounded.rounded()
      ? String(
        localized: "\(Int(rounded)) points", table: "Mock", locale: .appLanguage,
        comment: "A number of points")
      : String(
        localized: "\(number(rounded)) points", table: "Mock",
        comment: "A number of points with decimals, like 2.5 points")
  }

  static func points(_ value: Double, of total: Double) -> String {
    points(number(value), of: total)
  }

  static func points(_ value: String, of total: Double) -> String {
    String(
      localized: "\(value) of \(number(total))", table: "Mock",
      comment: "Points of a total, like '182 of 260'")
  }

  static func percent(_ value: Double, locale: Locale = .appLanguage) -> String {
    ActivityNumberFormat.percent(value / 100, digits: 1, locale: locale)
  }

  /// A points minimum is its number alone: the sentence around it says it's points.
  static func minimum(_ minimum: PointsMinimum) -> String {
    minimum.unit == .percent ? percent(minimum.value) : number(minimum.value)
  }

  static func range(low: Double, high: Double) -> String {
    let first = number(low)
    let last = number(high)
    return first == last
      ? first
      : String(
        localized: "\(first)–\(last)", table: "Mock",
        comment: "An estimated score range, low to high")
  }
}

extension MockView {
  var handInLabel: Text {
    isLastSectionCurrent
      ? Text("Hand in", tableName: "Mock", comment: "Hands in the last section")
      : Text("Hand in section", tableName: "Mock", comment: "Hands in a section")
  }

  var handInTitle: Text {
    isLastSectionCurrent
      ? Text("Hand in the mock exam?", tableName: "Mock", comment: "Confirms handing in a mock")
      : Text("Hand in this section?", tableName: "Mock", comment: "Confirms handing in a section")
  }
}

/// Says where a mock's size comes from whenever it isn't the notice, so a number is never made up.
struct MockSizeNote: View {
  let minutes: Int
  let questions: Int
  let source: MockSizeSource

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let edition = source.pastEdition {
        QuestionsSourceText(edition: edition.edition, url: edition.url)
      }

      ForEach(lines, id: \.self) { Text($0) }
    }
  }

  /// One line at most: the size the mock exam chose when the exam's own isn't stated.
  private var lines: [String] {
    guard source.questions != .notice || source.time != .notice else {
      return []
    }

    let time = studyDuration(minutes: minutes)

    if source.material {
      return [
        String(
          localized:
            "Your material doesn’t say the test’s size, so this mock exam used \(questions) questions in \(time).",
          table: "Mock",
          locale: .appLanguage,
          comment:
            "A mock exam's size when the learner's material for a class test doesn't state it")
      ]
    }

    return [
      String(
        localized:
          "The official guide doesn’t say the exam’s size, so this mock exam used \(questions) questions in \(time).",
        table: "Mock", locale: .appLanguage,
        comment: "A mock exam's size when the exam's official guide doesn't state it"
      )
    ]
  }

}

/// Main's `QuestionsSourceText`: where the questions per subject come from, its publisher linked.
struct QuestionsSourceText: View {
  let edition: String?
  let url: String

  var body: some View {
    if let sentence {
      Text(sentence)
    }
  }

  private var sentence: AttributedString? {
    guard let link = URL(string: url) else {
      return nil
    }

    let publisher = sourceHost(link)
    return linkingSource(
      edition.map {
        String(
          localized: "Questions per subject in the \($0), as counted by \(publisher).",
          table: "Mock", comment: "Where a mock's question counts come from")
      }
        ?? String(
          localized: "Questions per subject in the latest exam, as counted by \(publisher).",
          table: "Mock", comment: "Where a mock's question counts come from"),
      publisher: publisher, url: link)
  }
}

/// Main's `getSourceHost`: a source by its site, without "www.".
func sourceHost(_ url: URL) -> String {
  url.host(percentEncoded: false)?.replacing(/^www\./, with: "") ?? url.absoluteString
}

/// A sentence that cites a source, its site (the last time the sentence names it) linked and
/// underlined, as main's source notes link it.
func linkingSource(_ sentence: String, publisher: String, url: URL) -> AttributedString {
  var text = AttributedString(sentence)

  if let range = text.range(of: publisher, options: .backwards) {
    text[range].link = url
    text[range].underlineStyle = .softLink
  }

  return text
}

extension FactSegments.Fact {
  /// A result's mark on an answer the learner pressed "Not sure" on.
  static var unsure: FactSegments.Fact {
    FactSegments.Fact(
      text: String(
        localized: "Not sure", table: "Mock",
        comment:
          "A toggle button in a mock exam: marks the current answer as one the learner isn't sure of, to check before handing in. Its label stays the same when pressed."
      ),
      color: .warningText, symbol: "bookmark.fill", symbolColor: .warning)
  }
}
