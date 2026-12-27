import SwiftUI
import XCTest

@testable import Zoonk

final class GenerationWaitTests: XCTestCase {
  func testShowsTheExamDatesStepOnlyOnceTheRunReportsIt() {
    var wait = GenerationWait(kind: .understanding)

    XCTAssertEqual(wait.visiblePhases.map(\.id), ["read"])

    wait.apply(GenerationEvent(status: "started", step: "readGoal"))
    wait.apply(GenerationEvent(status: "started", step: "findExamDates"))

    XCTAssertEqual(wait.visiblePhases.map(\.id), ["read", "dates"])
    XCTAssertEqual(wait.visiblePhases.map(\.state), [.done, .working])
    XCTAssertFalse(wait.isDone)

    wait.apply(GenerationEvent(status: "completed", step: "understandingReady"))

    XCTAssertTrue(wait.isDone)
  }

  /// A seeded goal names a run the API answers 404 for: Reconnect could never reach it, so the wait
  /// offers Try again, which starts it again.
  @MainActor
  func testARunTheAPICantFindIsStartedAgainNotReconnected() {
    XCTAssertTrue(GenerationStopped.endsRun(APIError.notFound))
    XCTAssertTrue(GenerationStopped.endsRun(GenerationStopped()))
    XCTAssertFalse(GenerationStopped.endsRun(APIError.network))
  }

  func testAReconnectsClockNeverMovesWhenTheRunBegan() {
    let began = Date(timeIntervalSince1970: 1_760_000_000)
    var wait = GenerationWait(kind: .curriculum)

    wait.apply(
      GenerationEvent(at: began, status: "started", step: "understandGoal", clockOffset: 0))
    wait.apply(
      GenerationEvent(
        at: began.addingTimeInterval(20), status: "started", step: "buildSkillGraph",
        clockOffset: 6))

    XCTAssertEqual(wait.runStartedAt, began)
  }

  /// Onboarding's plan wait and Today's wait for the first lessons both end once the plan is saved.
  func testAPlanIsReadyOnceItIsSavedWhileOutlinesGoOn() {
    for (kind, last) in [(GenerationWait.Kind.curriculum, "plan"), (.firstLesson, "day")] {
      var wait = GenerationWait(kind: kind)

      wait.apply(GenerationEvent(status: "completed", step: "buildSkillGraph"))
      wait.apply(GenerationEvent(status: "started", step: "createPlan"))

      XCTAssertFalse(wait.isDone)
      XCTAssertEqual(wait.visiblePhases.map(\.id), ["goal", "skills", last])
      XCTAssertEqual(wait.visiblePhases.map(\.state), [.done, .done, .working])

      wait.apply(GenerationEvent(status: "completed", step: "createPlan"))

      XCTAssertTrue(wait.isDone)
    }
  }

  func testAnExplanationCanBeReadOnceItIsWritten() {
    var wait = GenerationWait(kind: .explanation)

    wait.apply(GenerationEvent(status: "completed", step: "findExplanation"))

    XCTAssertEqual(
      wait.visiblePhases.map(\.state), [.done, .done, .working],
      "a finished stage starts the next, as main's wait does")
    XCTAssertFalse(wait.isDone)

    wait.apply(GenerationEvent(status: "completed", step: "writeExplanation"))

    XCTAssertTrue(wait.isDone)
  }

  func testALessonShowsOnlyWhatsGoingOnOfItsDrawingAndWriting() {
    func states(_ wait: GenerationWait) -> [String] {
      wait.visiblePhases.map { "\($0.id):\($0.state)" }
    }

    var wait = GenerationWait(kind: .lesson)
    wait.apply(GenerationEvent(status: "completed", step: "planLesson"))
    XCTAssertEqual(states(wait), ["plan:done", "draw:working", "write:working"])

    var written = wait
    wait.apply(GenerationEvent(status: "started", step: "drawPictures"))
    XCTAssertEqual(states(wait), ["plan:done", "draw:working", "write:waiting"])
    XCTAssertEqual(wait.progress.target, 1, "the bar still counts the writing beside it")

    wait.apply(GenerationEvent(status: "completed", step: "drawPictures"))
    XCTAssertEqual(states(wait), ["plan:done", "draw:done", "write:waiting"])
    XCTAssertEqual(wait.progress.runningSeconds, 60)

    wait.apply(GenerationEvent(status: "started", step: "writeLesson"))
    XCTAssertEqual(states(wait), ["plan:done", "draw:done", "write:working"])

    wait.apply(GenerationEvent(status: "completed", step: "writeLesson"))
    XCTAssertFalse(wait.isDone, "the lesson opens on lessonReady")

    wait.apply(GenerationEvent(status: "completed", step: "lessonReady"))
    XCTAssertTrue(wait.isDone)

    written.apply(GenerationEvent(status: "completed", step: "writeLesson"))
    written.apply(GenerationEvent(status: "started", step: "markLesson"))
    XCTAssertEqual(
      states(written), ["plan:done", "draw:waiting", "write:done", "mark:working"],
      "a lesson that isn't drawn first is marked, which only its own step shows")
  }

  func testLessonOneIsReadyOnceTheRunOrTheReadSaysSo() {
    var wait = GenerationWait(kind: .curriculum)
    let writing = GenerationEvent(
      lessonID: "lesson", lessonTitle: "Why birds sing at dawn", lessonMinutes: 3,
      status: "started", step: "writeFirstLesson")

    wait.apply(writing)
    XCTAssertEqual(wait.firstLesson?.isReady, false)

    let ready = GenerationWait.FirstLesson(
      id: "lesson", title: "Why birds sing at dawn", minutes: 2, isReady: true)
    XCTAssertEqual(wait.firstLesson(read: ready)?.isReady, true)
    // The stream names the minutes planned; the written lesson's own are the read's.
    XCTAssertEqual(wait.firstLesson(read: ready)?.minutes, 2)

    wait.apply(GenerationEvent(lessonID: "lesson", status: "completed", step: "firstLessonReady"))
    // A reconnection replays the lesson being picked after it was ready.
    wait.apply(writing)
    XCTAssertEqual(wait.firstLesson?.isReady, true)
    XCTAssertEqual(wait.firstLesson(read: ready)?.isDone, false)

    // Finished, as only the read knows: the stream's replayed ready never offers it again.
    var done = ready
    done.isDone = true
    XCTAssertEqual(wait.firstLesson(read: done)?.isDone, true)
  }

  func testOffersOnlyTheLessonTheGoalStillOpensOn() {
    var wait = GenerationWait(kind: .curriculum)
    wait.apply(
      GenerationEvent(
        lessonID: "beginner", lessonTitle: "Hello and thank you", status: "started",
        step: "writeFirstLesson"))
    wait.apply(GenerationEvent(lessonID: "beginner", status: "completed", step: "firstLessonReady"))

    // "I know it well" cleared the beginner opening: until the read names it, it's never offered.
    XCTAssertNil(wait.firstLesson(read: nil))

    // The answer replaced it: the goal's own lesson 1 is the read's, written or not.
    let replaced = GenerationWait.FirstLesson(
      .init(id: "advanced", minutes: 4, status: .writing, title: "At the market"))
    XCTAssertEqual(wait.firstLesson(read: replaced)?.id, "advanced")
    XCTAssertEqual(wait.firstLesson(read: replaced)?.isReady, false)
  }

  func testIgnoresStepsItDoesntKnow() {
    let fresh = GenerationWait(kind: .curriculum)
    var wait = fresh

    wait.apply(GenerationEvent(status: "started", step: "somethingNew"))

    XCTAssertEqual(wait, fresh)
  }
  func testReadyFromEitherSourceOutranksStoppedAndANewerReadRecoversWriting() {
    var wait = GenerationWait(kind: .curriculum)
    wait.apply(
      GenerationEvent(
        lessonID: "lesson", lessonTitle: "Dawn", status: "started", step: "writeFirstLesson"))
    let stopped = GenerationWait.FirstLesson(
      .init(id: "lesson", minutes: 4, status: .stopped, title: "Dawn"))
    XCTAssertEqual(wait.firstLesson(read: stopped)?.isStopped, true)
    let writing = GenerationWait.FirstLesson(
      .init(id: "lesson", minutes: 4, status: .writing, title: "Dawn"))
    XCTAssertEqual(wait.firstLesson(read: writing)?.isStopped, false)
    wait.apply(GenerationEvent(lessonID: "lesson", status: "completed", step: "firstLessonReady"))
    XCTAssertEqual(wait.firstLesson(read: stopped)?.isReady, true)
    XCTAssertEqual(wait.firstLesson(read: stopped)?.isStopped, false)
  }

  func testANewRunResetsThePreviousRunsStoppedRead() {
    var wait = GenerationWait(kind: .curriculum)
    wait.apply(
      GenerationEvent(
        lessonID: "lesson", lessonTitle: "Dawn", status: "started", step: "writeFirstLesson"))
    let read = GenerationWait.FirstLesson(
      .init(id: "lesson", minutes: 4, status: .stopped, title: "Dawn"))
    XCTAssertEqual(
      wait.firstLesson(read: read, readGenerationID: "old", generationID: "old")?.isStopped, true)
    XCTAssertEqual(
      wait.firstLesson(read: read, readGenerationID: "old", generationID: "new")?.isStopped, false)
    XCTAssertEqual(
      wait.firstLesson(read: read, readGenerationID: "new", generationID: "new")?.isStopped, true)
  }
}
