import XCTest

@testable import Zoonk

/// Main's `topic-number.test.ts`, on the device's regex engine.
final class TopicNumbersTests: XCTestCase {
  func testNestsTheNoticesSubItemsUnderTheirItemAndDropsTheNumbers() {
    XCTAssertEqual(
      outline([
        "1 Estado", "1.1 Princípios", "1.1.1 Legalidade", "2 Ato administrativo", "Licitações",
      ]),
      [
        Outline(
          "Estado", "1", [Outline.Child(1, "Princípios", "1.1"), .init(2, "Legalidade", "1.1.1")]),
        Outline("Ato administrativo", "2", []),
        Outline("Licitações", nil, []),
      ])
  }

  func testReadsNumbersWithOrWithoutATrailingDotAndNeverAYear() {
    XCTAssertEqual(
      outline(["5 Pontuação", "5.7. Emprego da crase", "Ortografia oficial", "2026 em números"]),
      [
        Outline("Pontuação", "5", [.init(1, "Emprego da crase", "5.7")]),
        Outline("Ortografia oficial", nil, []),
        Outline("2026 em números", nil, []),
      ])
  }

  func testNestsANoticesCodesUnderANamedItem() {
    XCTAssertEqual(
      outline([
        "Competência de área 1 - Aplicar as tecnologias da comunicação",
        "H1 - Identificar as diferentes linguagens",
        "H2 – Recorrer aos conhecimentos",
        "Competência de área 2 - Conhecer e usar língua estrangeira",
      ]),
      [
        Outline(
          "Competência de área 1 - Aplicar as tecnologias da comunicação", nil,
          [
            .init(1, "Identificar as diferentes linguagens", "H1"),
            .init(1, "Recorrer aos conhecimentos", "H2"),
          ]),
        Outline("Competência de área 2 - Conhecer e usar língua estrangeira", nil, []),
      ])
  }

  func testTakesAListStartingBelowTheTopAsItsOwnTopLevel() {
    XCTAssertEqual(
      outline(["1.1 Coesão", "1.2\u{00A0}Coerência"]),
      [Outline("Coesão", "1.1", []), Outline("Coerência", "1.2", [])])
  }

  private struct Outline: Equatable {
    struct Child: Equatable {
      let depth: Int
      let text: String
      let number: String?

      init(_ depth: Int, _ text: String, _ number: String?) {
        self.depth = depth
        self.text = text
        self.number = number
      }
    }

    let text: String
    let number: String?
    let children: [Child]

    init(_ text: String, _ number: String?, _ children: [Child]) {
      self.text = text
      self.number = number
      self.children = children
    }
  }

  private func outline(_ names: [String]) -> [Outline] {
    groupTopics(names) { $0 }.map { group in
      Outline(
        group.text, group.number,
        group.children.map { Outline.Child($0.depth, $0.text, $0.number) })
    }
  }
}
