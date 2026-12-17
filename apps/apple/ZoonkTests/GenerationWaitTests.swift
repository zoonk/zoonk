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
    XCTAssertTrue(GenerationFollower<EmptyView>.endsRun(APIError.notFound))
    XCTAssertTrue(GenerationFollower<EmptyView>.endsRun(GenerationStopped()))
    XCTAssertFalse(GenerationFollower<EmptyView>.endsRun(APIError.network))
  }

  /// Main's finding: a reconnect's own `Date` moved when the run began, and the time shown with it.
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

  func testAHeldBackChallengeKeepsFixingUntilItIsReady() {
    var wait = GenerationWait(kind: .challenge)

    XCTAssertEqual(wait.visiblePhases.map(\.id), ["plan", "write"])

    for (status, step) in [
      ("completed", "planChallenge"), ("completed", "writeChallenge"),
      ("completed", "reviewChallenge"), ("started", "fixChallenge"),
    ] {
      wait.apply(GenerationEvent(status: status, step: step))
    }

    XCTAssertEqual(wait.visiblePhases.map(\.id), ["plan", "write", "fix"])
    XCTAssertEqual(wait.visiblePhases.map(\.state), [.done, .done, .working])
    XCTAssertEqual(wait.workingLabel, "Fixing what the check found")
    XCTAssertEqual(wait.progress.share, 125.0 / 150.0, accuracy: 0.0001)

    for (status, step) in [
      ("completed", "fixChallenge"), ("started", "recheckChallenge"),
      ("completed", "recheckChallenge"),
    ] {
      wait.apply(GenerationEvent(status: status, step: step))
    }

    XCTAssertEqual(
      wait.visiblePhases.map(\.state), [.done, .done, .working],
      "the fix keeps working until the challenge is ready")
    XCTAssertFalse(wait.isDone)

    wait.apply(GenerationEvent(status: "completed", step: "lessonReady"))

    XCTAssertTrue(wait.isDone)
  }

  func testALessonsMarksAndPicturesEachFinishOnTheirOwnStepInEitherOrder() {
    for (first, second) in [("markLesson", "drawPictures"), ("drawPictures", "markLesson")] {
      var wait = GenerationWait(kind: .lesson)
      wait.apply(GenerationEvent(status: "completed", step: "writeLesson"))
      wait.apply(GenerationEvent(status: "started", step: first))

      XCTAssertEqual(
        wait.visiblePhases.map(\.state), [.done, .done, .working, .working],
        "\(first) starting starts the step beside it too")

      wait.apply(GenerationEvent(status: "started", step: second))
      wait.apply(GenerationEvent(status: "completed", step: first))

      let (done, running) = first == "markLesson" ? (2, 3) : (3, 2)
      XCTAssertEqual(wait.visiblePhases[done].state, .done)
      XCTAssertEqual(wait.visiblePhases[running].state, .working, "\(second) is still running")
      XCTAssertFalse(wait.isDone)

      wait.apply(GenerationEvent(status: "completed", step: second))

      XCTAssertEqual(wait.visiblePhases.map(\.state), [.done, .done, .done, .done])
      XCTAssertFalse(wait.isDone, "the lesson opens on lessonReady, after both")
      let phases = wait.visiblePhases
      let fills = GenerationWait.phaseFills(
        share: wait.shownShare(at: .now), weights: phases.map(\.seconds),
        states: phases.map(\.state))
      XCTAssertTrue(fills.contains { $0 < 1 })

      wait.apply(GenerationEvent(status: "completed", step: "lessonReady"))

      XCTAssertTrue(wait.isDone)
    }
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
