import Foundation
import Testing
import ZoonkCore

struct CodeHintTests {
  @Test func everyDifferingRowKeepsItsSharedPrefixAndSuffix() {
    let rows = CodeOutputRow.compare(
      expected: "🧪 test\n  too!\nabc\nend", output: "\n🧪 test \t\n  two!\nabbc\n")
    #expect(rows.map(\.matches) == [true, false, false, false])
    #expect(rows[1].expectedRange == 3..<4)
    #expect(rows[1].printedRange == 3..<4)
    #expect(rows[2].expectedRange == nil)
    #expect(rows[2].printedRange == 2..<3)
    #expect(rows[3].printed == nil)
    #expect(rows[3].expectedRange == 0..<3)
    #expect(CodeOutputRow.compare(expected: "x", output: nil).first?.matches == nil)
    let extra = CodeOutputRow.compare(expected: "é", output: "e\u{301}\nmore")
    #expect(extra.map(\.matches) == [false, false])
    #expect(extra[1].expected == nil)
  }

  @Test func onlyANewMatchOrResolvedErrorRestartsTheOfferClock() throws {
    let root = URL(filePath: #filePath).deletingLastPathComponent()
      .appendingPathComponent(
        "../../../../../packages/player/src/activities/_utils/run-progress.ts")
    let source = try String(contentsOf: root, encoding: .utf8)
    let thresholds = try #require(
      source.firstMatch(of: /HINT_OFFER = \{ runs: (\d+), seconds: (\d+)/))
    let seconds = try #require(Int(thresholds.2))
    let runs = try #require(Int(thresholds.1))
    #expect(CodeHintProgress.runs == runs)
    #expect(CodeHintProgress.seconds == seconds)
    var progress = CodeHintProgress()
    progress.elapsed(.seconds(seconds - 1))
    progress.finish(error: true, matches: [])
    progress.finish(error: false, matches: [])
    progress.elapsed(.seconds(seconds - 1))
    progress.finish(error: false, matches: [2])
    progress.elapsed(.seconds(seconds - 1))
    #expect(!progress.offered)
    var timed = progress
    timed.elapsed(.seconds(1))
    #expect(timed.offered)
    for _ in 0..<runs {
      #expect(!progress.offered)
      progress.finish(error: false, matches: [2])
    }
    #expect(progress.offered)
  }

  @Test func twoConsecutiveFailuresOfferTheSolutionWithoutSpendingHints() {
    var hints = CodeHintProgress()
    #expect(hints.ask() == true)
    hints.failed(refused: false)
    #expect(hints.ask() == true)
    #expect(hints.receive("Read the input") == true)
    #expect(hints.ask() == true)
    hints.failed(refused: false)
    #expect(hints.visible == nil)
    #expect(hints.previous == "Read the input")
    #expect(hints.ask() == true)
    hints.cancel()
    #expect(hints.ask() == true)
    hints.failed(refused: false)
    #expect(hints.solution)
    #expect(hints.written == 1)
  }

  @Test func duplicateAndStaleHintsNeverReplaceTheLastShownHint() {
    var hints = CodeHintProgress()
    #expect(hints.ask() == true)
    #expect(hints.ask() == false)
    hints.cancel()
    #expect(!hints.asked)
    #expect(hints.ask() == true)
    #expect(hints.receive("Read the input") == true)
    #expect(hints.visible == "Read the input")
    hints.change()
    #expect(hints.visible == nil)
    #expect(hints.usedHelp)
    #expect(hints.ask() == true)
    #expect(hints.visible == nil)
    hints.change()
    #expect(hints.receive("Old work") == false)
    #expect(hints.visible == nil)
    #expect(hints.previous == "Read the input")
    #expect(hints.solution)
    #expect(hints.ask() == false)
    var refused = CodeHintProgress()
    #expect(refused.ask() == true)
    refused.failed(refused: true)
    #expect(refused.solution)
  }
}
