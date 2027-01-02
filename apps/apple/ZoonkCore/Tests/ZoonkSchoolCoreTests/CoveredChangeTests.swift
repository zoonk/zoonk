import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

@MainActor
final class CoveredChangeTests {
  private var ended: [String] = []

  /// A word is answered, help opens before the school says how it went, and the school goes on to the
  /// next word. The same for the last one, which opens a lesson.
  @Test func whatCameBackUnderAnotherPageIsThereWhenTheyReturn() async throws {
    try await answer(.done(.done("next word"))) { change in
      change.isCovered = false
      #expect(ended == ["next word"])
    }
  }

  @Test func whatDidntSaveIsSaidWhenTheyReturn() async throws {
    try await answer(.failed(.network)) { change in
      change.isCovered = false
      #expect(change.problem == .failed)
    }
  }

  @Test func nothingOpensOncePeopleLeft() async throws {
    try await answer(.done(.done("next word"))) { change in
      change.leave()
      change.isCovered = false
      #expect(ended.isEmpty)
    }
  }

  /// The school answers while another page stands over theirs, where nothing shows yet.
  private func answer(
    _ answer: MutationResult<SchoolAnswer<String>>, then next: (OneChange) -> Void
  ) async throws {
    let change = OneChange()
    let school = Held()
    change.run("answer", "word") { _ in
      await school.answer()
    } then: {
      self.ended.append($0)
    }

    change.isCovered = true
    try await eventually { school.isAsked }
    school.say(answer)
    try await eventually { change.running == nil }
    #expect(ended.isEmpty && change.problem == nil)
    next(change)
  }
}

/// A school that answers when it's told to.
@MainActor
private final class Held {
  private var waiting: CheckedContinuation<MutationResult<SchoolAnswer<String>>, Never>?

  var isAsked: Bool { waiting != nil }

  func answer() async -> MutationResult<SchoolAnswer<String>> {
    await withCheckedContinuation { waiting = $0 }
  }

  func say(_ answer: MutationResult<SchoolAnswer<String>>) {
    waiting?.resume(returning: answer)
    waiting = nil
  }
}
