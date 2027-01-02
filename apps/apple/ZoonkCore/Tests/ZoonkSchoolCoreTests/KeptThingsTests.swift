import Foundation
import Testing
import ZoonkSchoolCore

@MainActor
struct KeptThingsTests {
  @Test func whatSomebodyLeftGoesAfterTwoDaysThoughTheyNeverCameBack() async throws {
    let files = MemoryFiles()
    var now = Date(timeIntervalSince1970: 0)
    let kept = KeptThings(files: files, now: { now })
    kept.keep("I saw a fox.", as: "draft:ava", of: "ava")
    await kept.settle()

    now += 36 * 3600
    kept.keep("Two jugs.", as: "draft:ben", of: "ben")
    kept.forgetExpired()
    await kept.settle()
    #expect(await files.names == ["draft:ava", "draft:ben"])

    now += 24 * 3600
    kept.forgetExpired()
    await kept.settle()
    #expect(await files.names == ["draft:ben"])
  }

  @Test func whoeverLeavesLeavesOnlyWhatTheSchoolDoesntHave() async throws {
    let files = MemoryFiles()
    let kept = KeptThings(files: files)
    kept.keep(["Ana", "Bo"], as: "day:grace", of: "grace")
    kept.keep(["Ana"], as: "roll:3A", of: "grace", isUnsent: true)
    kept.keep(["Cy"], as: "day:henry", of: "henry")
    kept.forgetCopies(exceptOf: ["henry"])
    await kept.settle()
    #expect(await files.names == ["roll:3A", "day:henry"])
  }
}
