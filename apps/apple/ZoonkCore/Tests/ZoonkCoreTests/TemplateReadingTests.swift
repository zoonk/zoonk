import Testing

@testable import ZoonkCore

/// The cases of main's `template-romanization.test.ts`.
struct TemplateReadingTests {
  @Test(arguments: [
    ("o", "okane o onegai shimasu.", "okane ____ onegai shimasu."),
    ("o", "o, sore wa ii desu.", "____, sore wa ii desu."),
    ("o", "o o shimasu", "____ o shimasu"),
    ("(world)", "say hello (world) now", "say hello ____ now"),
    ("o", "okane onegai shimasu", "okane onegai shimasu"),
    ("ōkii", "tōkyō wa ōkii desu.", "tōkyō wa ____ desu."),
    ("ohayō gozaimasu", #"Asa hachi-ji desu. "Ohayō gozaimasu.""#, #"Asa hachi-ji desu. "____.""#),
  ])
  func hidesTheAnswersOwnReading(answer: String, sentence: String, shown: String) {
    #expect(LanguageExercise.gapped(sentence, answer: answer) == shown)
  }

  @Test func showsNothingWithoutAReading() {
    #expect(LanguageExercise.gapped(nil, answer: "o") == nil)
  }
}
