import Testing

@testable import ZoonkCore

/// Main's `copied-parts.test.ts`.
@MainActor
struct CopiedPartsTests {
  private let code = """
    import { connection } from "next/server";

    export default async function Home() {
      const items = await getItems();
      const open = "{";
      return items;
    }
    """

  private func copies(_ marked: ClosedRange<Int>...) -> [Int: String] {
    let block = FencedCode(code: code, language: "ts", marked: marked)
    let scanner = CodeLanguages(catalog: .bundled).scanner(named: "ts")
    return block.copiedParts(in: CodeHighlight.lines(of: code, scanner: scanner))
  }

  @Test func offersLinesThatStandByThemselvesAndNeverHalfAFunction() {
    #expect(copies(1...1, 3...4, 4...5).keys.sorted() == [1, 4])
    #expect(copies(4...5)[4] == "  const items = await getItems();\n  const open = \"{\";")
    #expect(copies(3...7).keys.sorted() == [3])
  }

  @Test func leavesAFileThatsAllMarkedToItsOwnButton() {
    #expect(copies(1...7).isEmpty)
  }

  @Test func marksPastTheFilesEndStopAtIt() {
    #expect(copies(6...9).isEmpty)
    #expect(copies(4...4, 8...9).keys.sorted() == [4])
  }
}
