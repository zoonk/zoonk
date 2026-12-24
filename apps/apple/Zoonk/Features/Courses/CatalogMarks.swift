import SwiftUI

struct CourseSubjectLabel: View {
  let subject: CourseCategory

  var body: some View { SubjectLabel(subject: subject, words: Text(subject.localizedTitle)) }
}

struct CourseMark: View {
  let imageURL: URL?
  let languageFlag: String?
  let targetLanguage: String?

  @ScaledMetric(relativeTo: .body) private var size = 40

  var body: some View {
    if let flag = languageFlag.flatMap(flagEmoji) {
      Text(flag)
        .typeStyle(.heroTitle.weight(.regular))
        .minimumScaleFactor(0.5)
        .frame(width: size, height: size)
        .accessibilityLabel(Text(flagLabel))
    } else {
      CourseArtwork(imageURL: imageURL, cornerRadius: 8)
        .frame(width: size, height: size)
    }
  }

  /// The language the course teaches, never its flag's country.
  private var flagLabel: String {
    targetLanguage.map { Locale.current.languageTitle($0) } ?? ""
  }
}

extension CourseMark {
  init(_ course: CourseSummary) {
    self.init(
      imageURL: course.imageURL, languageFlag: course.languageFlag,
      targetLanguage: course.targetLanguage)
  }

  init(_ course: Course) {
    self.init(
      imageURL: course.imageURL, languageFlag: course.languageFlag,
      targetLanguage: course.targetLanguage)
  }
}

/// Nil for a region with no emoji, such as Catalonia or the Arab League.
func flagEmoji(_ code: String) -> String? {
  let letters = code.lowercased().unicodeScalars

  if letters.count == 2, letters.allSatisfy({ ("a"..."z").contains($0) }) {
    return String(
      String.UnicodeScalarView(letters.compactMap { Unicode.Scalar(0x1F185 + $0.value) }))
  }

  guard ["gb-eng", "gb-sct", "gb-wls"].contains(code) else {
    return nil
  }

  let tags = code.unicodeScalars.filter { $0 != "-" }.compactMap {
    Unicode.Scalar(0xE0000 + $0.value)
  }
  return "\u{1F3F4}" + String(String.UnicodeScalarView(tags)) + "\u{E007F}"
}

func catalogDurationText(minutes: Int) -> String {
  minutes < 60
    ? studyDuration(minutes: minutes)
    : "~\(studyDuration(minutes: Int((Double(minutes) / 60).rounded()) * 60))"
}

func firstSentence(_ text: String?) -> String? {
  guard let text = catalogText(text) else {
    return nil
  }

  var sentence: String?
  text.enumerateSubstrings(in: text.startIndex..., options: [.bySentences]) {
    substring, _, _, stop in
    sentence = substring?.trimmingCharacters(in: .whitespacesAndNewlines)
    stop = true
  }
  return sentence ?? text
}

/// A course for professionals says so; when another course for everyone shares its title, that one
/// says so too, so neither reads as a copy.
func courseCardFacts(_ course: CourseSummary) -> [FactSegments.Fact] {
  let audience: GoalAudience.Audience? =
    course.audience == "practitioner" ? .practitioner : course.audienceTwin ? .general : nil

  return audience.map { [audienceFact($0)] } ?? []
}

/// Two public courses can share a title: this tells whom each is written for, in the catalog and on
/// its page.
func audienceFact(_ audience: GoalAudience.Audience) -> FactSegments.Fact {
  FactSegments.Fact(
    text: AudienceWords.name(audience), face: .sans, symbol: AudienceWords.symbol(audience))
}
