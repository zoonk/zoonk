import Foundation
import Testing
import ZoonkCore
import ZoonkSchoolCore

@MainActor
struct KeptLessonsTests {
  @Test func whatAStudentAnsweredIsThereWhenTheyComeBackAndNobodyElseSeesIt() async throws {
    let files = MemoryFiles()
    let before = KeptLessons(kept: KeptThings(files: files))
    await before.load()
    before.lessons(of: "ava").keep(Data("9 of 12".utf8), forKey: "lesson.held.ava.jugs")

    // The app was closed, and Ava's tablet went to Ben.
    let kept = KeptThings(files: files)
    let after = KeptLessons(kept: kept)
    kept.forgetCopies(exceptOf: ["ben"])
    await after.load()
    #expect(after.lessons(of: "ben").data(forKey: "lesson.held.ava.jugs") == nil)
    #expect(after.lessons(of: "ava").data(forKey: "lesson.held.ava.jugs") == Data("9 of 12".utf8))

    after.lessons(of: "ava").keep(nil, forKey: "lesson.held.ava.jugs")
    await kept.settle()
    #expect(await files.names.isEmpty)
  }
}
