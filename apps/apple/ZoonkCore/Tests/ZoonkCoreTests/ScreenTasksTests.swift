import XCTest

@testable import ZoonkCore

/// A step's request can answer after the learner left it (Back during the last answer); what it
/// leads to then must not happen, so setup doesn't move from where the learner went.
@MainActor
final class ScreenTasksTests: XCTestCase {
  /// The old visit's late answer opens nothing, and canceling it leaves the new visit's alone.
  func testANewVisitIsNotCanceledByTheOldVisit() async throws {
    let old = ScreenTasks()
    let current = ScreenTasks()
    let (response, answer) = AsyncStream<Void>.makeStream()
    var ended = 0
    var wentOn: [String] = []

    for (owner, name) in [(old, "old"), (current, "current")] {
      owner.run {
        // The write finishes even for a caller that's gone, as the app's writes do.
        await Task {
          for await _ in response { break }
        }.value

        try? await goOnUnlessLeft { wentOn.append(name) }
        ended += 1
      }
    }

    old.cancel()
    answer.yield()
    answer.finish()
    try await waitForTestCondition("Both visits' work did not end") { ended == 2 }

    XCTAssertEqual(wentOn, ["current"])
  }
}
