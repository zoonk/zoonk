import Foundation
import Testing
import ZoonkSchoolCore

/// What keeps somebody else's program from reading about a child is one page, the same on the web and
/// here.
struct TranslatorPageTests {
  @Test func theTranslatorsPageIsTheWebs() throws {
    let root = (0..<5).reduce(URL(filePath: #filePath)) { url, _ in url.deletingLastPathComponent()
    }
    let source = try String(
      contentsOf: root.appending(path: "schools/src/components/signing/translator-page.ts"),
      encoding: .utf8)
    let values = source.matches(of: /const (VLIBRAS|VLIBRAS_FILES) = "([^"]+)"/)
      .map { (name: String($0.1), value: String($0.2)) }
    let listed = try #require(
      source.firstMatch(of: /(?s)const VLIBRAS_RULES = \[(.*?)\]\.join/)?.1)
    let rules = listed.matches(of: /"([^"]*)"|`([^`]*)`/).map { String($0.1 ?? $0.2 ?? "") }
    let page = try #require(source.firstMatch(of: /(?s)const VLIBRAS_PAGE = `(.*?)`;/)?.1)
    let filled = values.reduce(
      page.replacingOccurrences(of: "${VLIBRAS_RULES}", with: rules.joined(separator: "; "))
    ) { $0.replacingOccurrences(of: "${\($1.name)}", with: $1.value) }

    #expect(TranslatorPage.vlibras == filled + "\n")
  }

  @Test func theFrameHasNoOriginAndItsPageCannotEndTheScriptItIsIn() {
    let page = TranslatorPage.around(TranslatorPage.vlibras, handler: "signing")
    #expect(page.contains(#"sandbox="allow-scripts""#))
    #expect(!page.contains("allow-same-origin"))
    #expect(page.components(separatedBy: "</script>").count == 2)
  }
}
