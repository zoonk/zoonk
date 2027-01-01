import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

@MainActor
struct CoveredChangeTests {
  /// A word is answered, help opens before the school says how it went, and the school goes on to the
  /// next word. The same for the last one, which opens a lesson.
  @Test func whatCameBackUnderAnotherPageIsThereWhenTheyReturn() async throws {
    let change = OneChange()
    let school = Held()
    var ended: [String] = []
    change.run("answer", "word") { _ in
      await school.answer()
    } then: {
      ended.append($0)
    }

    change.isCovered = true
    try await eventually { school.isAsked }
    school.say(.done(.done("next word")))
    try await eventually { change.running == nil }
    #expect(ended.isEmpty)

    change.isCovered = false
    #expect(ended == ["next word"])
  }

  @Test func whatDidntSaveIsSaidWhenTheyReturn() async throws {
    let change = OneChange()
    let school = Held()
    change.run("answer", "word") { _ in await school.answer() }

    change.isCovered = true
    try await eventually { school.isAsked }
    school.say(.failed(.network))
    try await eventually { change.running == nil }
    #expect(change.problem == nil)

    change.isCovered = false
    #expect(change.problem == .failed)
  }

  @Test func nothingOpensOncePeopleLeft() async throws {
    let change = OneChange()
    let school = Held()
    var ended: [String] = []
    change.run("answer", "word") { _ in
      await school.answer()
    } then: {
      ended.append($0)
    }

    change.isCovered = true
    try await eventually { school.isAsked }
    school.say(.done(.done("next word")))
    try await eventually { change.running == nil }
    change.leave()
    change.isCovered = false
    #expect(ended.isEmpty)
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
