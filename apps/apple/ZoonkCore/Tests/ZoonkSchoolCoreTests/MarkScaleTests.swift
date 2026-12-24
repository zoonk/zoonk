import Foundation
import Testing
import ZoonkSchoolCore

struct MarkScaleTests {
  private let tenths = MarkScale.number(.init(min: 0, max: 10, step: 0.5))
  private let letters = MarkScale.number(
    .init(
      min: 0, max: 100, step: 1,
      bands: [.init(from: 90, label: "A"), .init(from: 80, label: "B"), .init(from: 0, label: "F")])
  )
  private let lowIsBest = MarkScale.number(
    .init(
      min: 1, max: 6, step: 1, resultStep: 0.1, isLowerBetter: true,
      bands: [.init(from: 1.5, label: "sehr gut"), .init(from: 2.5, label: "gut")]))
  private let words = MarkScale.levels([
    .init(key: "starting", label: ["en": "Starting", "pt": "Começando"], value: 1),
    .init(key: "there", label: ["en": "There"], value: 2),
  ])

  @Test func aMarkReadsAsItsPlaceWritesItInTheReadersOwnNumbers() {
    let (pt, us) = (Locale(identifier: "pt"), Locale(identifier: "en_US"))
    #expect(tenths.show(7.5, locale: pt) == "7,5")
    #expect(letters.show(86, locale: us) == "86 B")
    #expect(lowIsBest.show(2.3, locale: Locale(identifier: "de_DE")) == "2,3 gut")
    #expect(words.show(.level("starting"), locale: pt) == "Começando")
    #expect(words.show(2, locale: pt) == "There")
    // Halfway belongs to the later level, as on the web.
    #expect(words.show(1.5, locale: us) == "There")
    #expect(MarkScale.comment.show(1, locale: us) == nil)
  }

  @Test func theBestMarkFillsTheLineAlsoWhereTheLowestNumberIsTheBest() {
    #expect(lowIsBest.share(of: 1) == 1)
    #expect(lowIsBest.share(of: 6) == 0)
    #expect(tenths.share(of: 7.5) == 0.75)
    #expect(words.share(of: 2) == 1)
  }
}
