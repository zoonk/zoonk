import Testing

@testable import ZoonkCore

struct EditorRunTests {
  @Test func undoRestoresAStaleResultForTheExactProgramThatRan() {
    var run = EditorRun()
    let code = "print('é')"
    let changed = "print('e\u{301}')"

    run.show(ran: code, current: changed)
    #expect(run.isStale)

    run.edit(code)
    #expect(!run.isStale)
    run.edit(changed)
    #expect(run.isStale)
    run.edit(code)
    #expect(!run.isStale)
  }

  @Test func aReopenedResultWithNoRecordedProgramCountsUntilAnEdit() {
    var run = EditorRun()
    #expect(!run.isStale)

    run.edit("SELECT 1")
    #expect(run.isStale)
  }
}
