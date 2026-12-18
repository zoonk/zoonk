import XCTest

@testable import ZoonkCore

final class LessonPlayerStateTests: XCTestCase {
  func testALateRunsFirstMissSurvivesCheckingAPreservedCorrectDraft() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    state.select(.check(optionId: "right"), for: "check")
    state.startRun(runId: "run", answers: [runAnswer("check", isCorrect: false)], keepsScreen: true)
    XCTAssertEqual(state.answers["check"], .check(optionId: "right"))
    XCTAssertNil(state.results["check"])
    try answerCheck(&state, optionId: "right")
    XCTAssertEqual(state.firstVerdicts["check"], false)
    XCTAssertEqual(state.results["check"]?.isCorrect, true)
  }

  func testCatalogGuessOpensRevealedWithoutScoringOrStartingARun() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(guessHook), try step(check(id: "check"))])
    state.pickFirst("wrong")
    XCTAssertEqual(state.currentAnswer, .hookGuess(optionId: "wrong"))
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.currentResult?.correctAnswer, "Four")
    XCTAssertTrue(state.firstVerdicts.isEmpty)
    XCTAssertEqual(state.run, .idle)
  }

  func testCatalogCheckIsEditableAndCannotReplaceWorkOrResume() throws {
    let steps = [try step(check(id: "check")), try step(check(id: "second"))]
    var state = LessonPlayerState(lessonId: "lesson", steps: steps)
    state.pickFirst("stale")
    XCTAssertNil(state.currentAnswer)
    state.pickFirst("wrong")
    XCTAssertEqual(state.currentAnswer, .check(optionId: "wrong"))
    XCTAssertEqual(state.phase, .playing)
    state.select(.check(optionId: "right"), for: "check")
    state.pickFirst("wrong")
    XCTAssertEqual(state.currentAnswer, .check(optionId: "right"))

    var resumed = LessonPlayerState(lessonId: "lesson", steps: steps)
    resumed.resume(from: [runAnswer("check", isCorrect: true)])
    resumed.pickFirst("wrong")
    XCTAssertEqual(resumed.currentStep?.id, "second")
    XCTAssertNil(resumed.currentAnswer)
  }

  func testReadsAnswersAndEndsInOrder() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())

    XCTAssertEqual(state.currentStep?.id, "hook")
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "explanation")
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "check")

    try answerCheck(&state, optionId: "right")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.currentResult?.isCorrect, true)

    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "summary")
    state.continueLesson()

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.status, .saving)
    XCTAssertEqual(state.firstVerdicts, ["check": true])
  }

  func testMissedCheckComesBackOnceAndKeepsItsFirstVerdict() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()

    try answerCheck(&state, optionId: "wrong")
    XCTAssertEqual(state.currentResult?.correctAnswer, "Paris")
    state.continueLesson()
    state.continueLesson()

    XCTAssertEqual(state.currentStep?.id, "check", "a missed check returns after the summary")
    try answerCheck(&state, optionId: "wrong")
    state.continueLesson()

    XCTAssertEqual(state.phase, .completed, "it comes back only once")
    XCTAssertEqual(state.firstVerdicts, ["check": false])
  }

  func testSegmentsShowWhatARefusedFinishAlreadyHasAheadOfTheMissingScreen() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()

    state.resync(answers: [runAnswer("second", isCorrect: true)])

    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.segments, [.done, .done, .current, .done, .right, .done])
    XCTAssertEqual(state.progress, 5 / 6)

    try answerCheck(&state, optionId: "right")
    XCTAssertEqual(state.segments, [.done, .done, .right, .done, .right, .done])
    XCTAssertEqual(state.progress, 1)
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed, "it ends where the bar does")
  }

  func testWorkedExampleRevealsOnePartPerContinue() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(workedExample)])

    XCTAssertEqual(state.revealed["worked"] ?? 1, 1)
    state.continueLesson()
    XCTAssertEqual(state.revealed["worked"], 2)
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)
  }

  func testPendingWordOrdersWaitForTheServerOnlyOnALocalMiss() throws {
    let pending = try step(
      reading.replacingOccurrences(of: "\"ordersPending\": false", with: "\"ordersPending\": true"))
    let ready = try step(reading)
    let wrong = LessonAnswer.reading(arrangedWords: ["suis", "Je", "Marie"])
    let right = LessonAnswer.reading(arrangedWords: ["Je", "suis", "Marie"])

    XCTAssertNil(LessonGrading.grade(wrong, step: pending))
    XCTAssertEqual(LessonGrading.grade(right, step: pending)?.isCorrect, true)
    XCTAssertEqual(LessonGrading.grade(wrong, step: ready)?.isCorrect, false)
  }

  func testEveryReplyMissWaitsForTheServer() throws {
    let reply = try step(spanishReply("reply", sentence: "Está bien, gracias."))

    XCTAssertNil(
      LessonGrading.grade(.reply(arrangedWords: ["gracias", "bien"]), step: reply),
      "a reply nobody listed may still be right where it was sent")
    XCTAssertEqual(
      LessonGrading.grade(.reply(arrangedWords: ["Está", "bien,", "gracias."]), step: reply)?
        .isCorrect, true)
    XCTAssertEqual(
      LessonGrading.grade(.reply(arrangedWords: ["bien", "gracias"]), step: reply)?.isCorrect, true)
  }

  func testAReplyTheServerDidNotCheckLeavesTheRowUnmarked() throws {
    let reply = try step(spanishReply("reply", sentence: "Está bien, gracias."))
    guard case .language(let exercise, _) = reply.content else { return XCTFail() }
    var unchecked = LessonStepResult(
      isCorrect: false, answerText: "gracias bien", correctAnswer: "Está bien, gracias.",
      feedback: nil)
    unchecked.checked = false

    XCTAssertNil(
      LessonGrading.arrangedWordMarks(["gracias", "bien"], exercise: exercise, result: unchecked))
  }

  func testAListeningMissMarksOnlyTheWrongWord() throws {
    let listening = try step(
      language(
        "listen", kind: "listening", content: "{}",
        sentence: #"""
          {"id": "s", "sentence": "Je suis Marie.", "translation": "I am Marie.", "explanation": null,
           "audioUrl": null, "romanization": null, "distractors": [], "translationDistractors": [],
           "ordersPending": false, "otherSentenceOrders": [], "otherTranslationOrders": [],
           "readsItself": false}
          """#,
        wordBank: #"[{"word": "I"}, {"word": "am"}, {"word": "Marie."}, {"word": "Paul."}]"#))
    guard case .language(let exercise, _) = listening.content else { return XCTFail() }
    let placed = ["I", "am", "Paul."]
    let miss = LessonStepResult(
      try XCTUnwrap(LessonGrading.grade(.listening(arrangedWords: placed), step: listening)))

    XCTAssertEqual(
      LessonGrading.arrangedWordMarks(placed, exercise: exercise, result: miss),
      [true, true, false])
  }

  func testSkippingAReplayShowsTheSampleInTheLanguageBeingAskedFor() throws {
    let spoken = try step(spokenStep("say", listening: true, dictation: false))
    let mode = spoken.spokenAnswerMode(
      canSpeak: false, cantTalk: false, cantListen: false, answer: nil, heard: nil)
    XCTAssertTrue(spoken.hasWordBank(answer: nil, spokenMode: mode))
    XCTAssertEqual(spoken.spokenSampleAnswer(mode: mode), "Hello there!")
    XCTAssertEqual(spoken.spokenSampleAnswer(mode: .speak), "Bonjour")
  }

  func testListeningInsteadGetsOneCorrectionEvenAcrossResume() throws {
    let spoken = try step(spokenStep("say", listening: true, dictation: false))
    XCTAssertFalse(spoken.isUnanswerableAloud(canSpeak: false, cantListen: true))
    let answer = LessonAnswer.listening(arrangedWords: ["Hello", "Hello"])
    let miss = LessonStepResult(try XCTUnwrap(LessonGrading.grade(answer, step: spoken)))
    XCTAssertEqual(miss.answerText, "Hello Hello")
    var state = LessonPlayerState(lessonId: "lesson", steps: [spoken])
    state.select(answer, for: "say")
    state.resolve("say", result: miss)
    XCTAssertTrue(state.isSelfCorrecting)
    let fixed = LessonAnswer.listening(arrangedWords: ["Hello", "there!"])
    state.select(fixed, for: "say")
    XCTAssertFalse(state.isSelfCorrecting)
    state.resolve(
      "say", result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(fixed, step: spoken))))
    XCTAssertEqual(state.currentResult?.isCorrect, true)
    XCTAssertEqual(state.firstVerdicts, ["say": false])

    let saved = LessonRunAnswer(stepId: "say", answeredAt: .now, answer: answer, result: miss)
    var resumed = LessonPlayerState(lessonId: "lesson", steps: [spoken])
    resumed.resume(from: [saved])
    XCTAssertTrue(resumed.isSelfCorrecting)
    XCTAssertEqual(resumed.currentAnswer, answer)
    XCTAssertEqual(resumed.firstVerdicts, ["say": false])
    resumed.tryAgain()
    resumed.resolve("say", result: miss)
    XCTAssertEqual(resumed.phase, .feedback)

    var inFlight = LessonPlayerState(lessonId: "lesson", steps: [spoken])
    inFlight.select(answer, for: "say")
    inFlight.startRun(runId: "run", answers: [saved], keepsScreen: true)
    inFlight.resolve("say", result: miss)
    XCTAssertEqual(inFlight.phase, .feedback, "A late first miss does not grant another retry")

    var done = LessonPlayerState(lessonId: "lesson", steps: [spoken])
    done.resume(from: [saved, saved])
    XCTAssertEqual(done.phase, .completed)
  }

  func testBuiltLanguageAnswerGetsOneChanceToSelfCorrect() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(fillBlank)])
    let step = try XCTUnwrap(state.currentStep)

    let first = try XCTUnwrap(LessonGrading.grade(.fillBlank(userAnswers: ["est"]), step: step))
    state.resolve(step.id, result: LessonStepResult(first))
    XCTAssertEqual(state.phase, .playing)
    XCTAssertTrue(state.isSelfCorrecting)
    XCTAssertEqual(state.firstVerdicts, [step.id: false])

    let second = try XCTUnwrap(LessonGrading.grade(.fillBlank(userAnswers: [" Suis "]), step: step))
    state.resolve(step.id, result: LessonStepResult(second))
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertFalse(state.isSelfCorrecting)
    XCTAssertEqual(state.firstVerdicts, [step.id: false], "the first verdict still counts")
  }

  func testAFirstMissStaysOpenAndItsFirstChangeDoesWhatTryAgainDoes() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(fillBlank)])
    let step = try XCTUnwrap(state.currentStep)
    let built = LessonAnswer.fillBlank(userAnswers: ["est"])
    state.select(built, for: step.id)
    state.resolve(
      step.id, result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(built, step: step))))

    XCTAssertEqual(state.missedTry?.isCorrect, false, "its blanks show their marks")
    XCTAssertTrue(state.isSelfCorrecting)

    state.select(built, for: step.id)
    XCTAssertTrue(state.isSelfCorrecting, "the same answer leaves the verdict where it is")

    state.select(.fillBlank(userAnswers: ["suis"]), for: step.id)
    XCTAssertFalse(state.isSelfCorrecting)
    XCTAssertNil(state.missedTry)

    var pressed = LessonPlayerState(lessonId: "lesson", steps: [step])
    pressed.select(built, for: step.id)
    pressed.resolve(
      step.id, result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(built, step: step))))
    pressed.tryAgain()
    XCTAssertFalse(pressed.isSelfCorrecting)
    XCTAssertEqual(pressed.currentAnswer, built, "Try again gives the answer back to change")
  }

  func testALateVerdictForAScreenTheLearnerLeftChangesNothing() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    state.goBack()
    let shown = state

    state.resolve(
      "check",
      result: LessonStepResult(
        isCorrect: true, answerText: "Paris", correctAnswer: nil, feedback: nil))

    XCTAssertEqual(state, shown)
  }

  func testPreviousGoesBackFromAResultThroughEarlierAnsweredScreens() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    let atResult = state

    XCTAssertEqual(state.phase, .feedback)
    XCTAssertTrue(state.canGoBack)
    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "explanation-2")
    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertTrue(state.reviewing)
    XCTAssertEqual(
      state.segments, [.done, .done, .right, .done, .right, .ahead],
      "the screens gone back over stay finished")

    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "second")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertTrue(state.reviewing)
    XCTAssertEqual(state.results, atResult.results)
    XCTAssertEqual(state.answers, atResult.answers)
  }

  func testARetryKeepsItsAnswerWhenTheLearnerGoesBackPastItAndReturns() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "wrong")
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right", attemptId: "retry")
    let retried = state

    state.goBack()
    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.segments, [.done, .done, .wrong, .done, .right])
    state.continueLesson()
    state.continueLesson()

    XCTAssertEqual(state.position, retried.position)
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertTrue(state.reviewing)
    XCTAssertEqual(state.results["check"], retried.results["check"])
    XCTAssertEqual(state.rounds, retried.rounds)

    state.goBack()
    state.goBack()
    XCTAssertEqual(state.position, 2)
    XCTAssertEqual(state.showingAttemptInView().currentResult?.isCorrect, false)
  }

  /// What the learner did on a canvas lasts exactly as long as the screen's answer (its round).
  func testAScreensRoundLastsAsLongAsItsAnswer() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.continueLesson()
    state.continueLesson()
    let round = state.rounds["check"]

    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "second")
    state.select(.check(optionId: "wrong"), for: "second")
    let second = state.rounds["second"]

    state.goBack()
    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.rounds["check"], round, "Previous shows the answer with what was done")

    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "second")
    XCTAssertEqual(state.rounds["second"], second, "the screen left unchecked comes back as left")
    XCTAssertEqual(state.currentAnswer, .check(optionId: "wrong"))
  }

  func testAnAlphabetSwitchDuringARetryRewritesItsFirstAttempt() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "wrong")
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertNil(state.results["check"])

    state.showWords(of: try lessonSteps(wrongReason: "To je Lion."))
    state.goBack()
    state.goBack()

    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(
      state.showingAttemptInView().currentResult?.feedback, "To je Lion.",
      "the earlier copy shows its first attempt in the new letters")
  }

  func testAnAlphabetSwitchKeepsARightRetryTheServerHasNotSavedOverItsSavedMiss() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "wrong")
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right", attemptId: "retry")

    state.showWords(of: try lessonSteps(wrongReason: "To je Lion."))

    XCTAssertEqual(state.results["check"]?.isCorrect, true)
    XCTAssertEqual(state.results["check"]?.attemptId, "retry")
    XCTAssertEqual(state.answers["check"], .check(optionId: "right"))
  }

  func testAnAlphabetSwitchRewritesACheckedAnswerTheServerDoesNotHaveYet() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(serbianBlank("сам", "Ја"))])
    let blank = try XCTUnwrap(state.currentStep)
    let answer = LessonAnswer.fillBlank(userAnswers: ["сам"])
    state.select(answer, for: blank.id)
    state.resolve(
      blank.id, result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(answer, step: blank))))

    state.showWords(of: [try step(serbianBlank("sam", "Ja"))])
    XCTAssertEqual(state.answers[blank.id], .fillBlank(userAnswers: ["sam"]))
    XCTAssertEqual(state.results[blank.id]?.isCorrect, true)

    state.showWords(of: [try step(serbianBlank("сам", "Ја"))])
    XCTAssertEqual(state.answers[blank.id], .fillBlank(userAnswers: ["сам"]))
  }

  func testAnAlphabetSwitchRewritesEachScreenFromItsOwnWordsOnly() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [try step(serbianBlank("a", "Ti")), try step(serbianBlank("a", "I", id: "english"))])

    for id in ["blank", "english"] {
      let screen = try XCTUnwrap(state.currentStep)
      XCTAssertEqual(screen.id, id)
      let answer = LessonAnswer.fillBlank(userAnswers: ["a"])
      state.select(answer, for: id)
      state.resolve(
        id, result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(answer, step: screen))))
      state.continueLesson()
    }

    state.showWords(of: [
      try step(serbianBlank("а", "Ти")), try step(serbianBlank("a", "I", id: "english")),
    ])

    XCTAssertEqual(state.answers["blank"], .fillBlank(userAnswers: ["а"]))
    XCTAssertEqual(
      state.answers["english"], .fillBlank(userAnswers: ["a"]),
      "a screen the switch didn't rewrite keeps its words")
  }

  func testPreviousGoesBackPastARetryStillToAnswerShowingItsFirstAttempt() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "wrong")
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "check")
    state.select(.check(optionId: "right"), for: "check")
    let retry = state

    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "summary")
    XCTAssertTrue(state.canGoBack, "the earlier copy shows its first attempt")
    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertTrue(state.reviewing)
    let shown = state.showingAttemptInView()
    XCTAssertEqual(shown.currentAnswer, .check(optionId: "wrong"))
    XCTAssertEqual(shown.currentResult?.isCorrect, false)

    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.position, retry.position)
    XCTAssertEqual(state.phase, .playing)
    XCTAssertEqual(state.currentAnswer, .check(optionId: "right"))
    XCTAssertNil(state.currentResult)
    XCTAssertEqual(state.rounds, retry.rounds)
    XCTAssertEqual(state.showingAttemptInView(), state)
  }

  func testAPendingSelfCorrectionComesBackWithItsNotice() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(explanation), try step(fillBlank)])
    state.continueLesson()
    let step = try XCTUnwrap(state.currentStep)
    let built = LessonAnswer.fillBlank(userAnswers: ["est"])
    state.select(built, for: step.id)
    state.resolve(
      step.id, result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(built, step: step))))
    XCTAssertTrue(state.isSelfCorrecting)

    state.goBack()
    XCTAssertFalse(state.isSelfCorrecting)
    XCTAssertEqual(state.segments, [.current, .wrong])
    state.continueLesson()

    XCTAssertTrue(state.isSelfCorrecting)
    XCTAssertEqual(state.currentAnswer, built)
  }

  func testAQuestionMissedOnTheLastScreenComesBackForANewRound() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(explanation), try step(check(id: "check"))])
    state.continueLesson()
    let round = state.rounds["check"]

    try answerCheck(&state, optionId: "wrong")
    XCTAssertEqual(state.rounds["check"], round, "a verdict keeps the round")

    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertNotEqual(state.rounds["check"], round)
    XCTAssertNil(state.currentAnswer)
    XCTAssertTrue(state.canGoBack, "its earlier copy shows the first attempt")
  }

  func testResumedRunOpensAfterTheReadingBeforeTheFirstOpenScreen() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))

    state.startRun(
      runId: "run",
      answers: [runAnswer("check", isCorrect: false)])

    XCTAssertEqual(state.runId, "run")
    XCTAssertEqual(state.currentStep?.id, "explanation-2", "the reading before the open question")
    XCTAssertEqual(state.queue.last, "check", "a check missed once comes back at the end")
    XCTAssertEqual(state.firstVerdicts, ["check": false])
  }

  func testAnswersTheDeviceStillHoldsPlaceTheLearnerWithTheRunsOwn() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))

    state.startRun(
      runId: "run",
      answers: [runAnswer("check", isCorrect: true)],
      held: [runAnswer("second", isCorrect: false)])

    XCTAssertEqual(state.firstVerdicts, ["check": true, "second": false])
    XCTAssertEqual(state.queue.last, "second", "a held miss comes back at the end")
    XCTAssertEqual(state.currentStep?.id, "summary")
  }

  func testRunWithEveryScreenAnsweredIsReadyToFinish() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(check(id: "check"))])

    state.startRun(
      runId: "run", answers: [runAnswer("check", isCorrect: true)])

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.status, .ready)
  }

  func testSavedReadingKeepsTheGuessAndWorkedExampleWithoutSkippingAnEarlierCheck() throws {
    let steps = try [guessHook, explanation, workedExample, check(id: "check"), summary].map {
      try step($0)
    }
    var first = LessonPlayerState(lessonId: "lesson", steps: steps)
    first.dontKnow("guess")
    first.continueLesson()
    first.continueLesson()
    first.continueLesson()
    let place = try XCTUnwrap(first.place())
    let encoded =
      try JSONSerialization.jsonObject(with: JSONEncoder().encode(place.guesses))
      as? [[String: Any]]
    XCTAssertTrue(encoded?.first?["optionId"] is NSNull)
    first.goBack()
    XCTAssertEqual(first.place(after: place), place)

    var resumed = LessonPlayerState(lessonId: "lesson", steps: steps)
    resumed.resume(from: [], place: place)
    XCTAssertEqual(resumed.currentStep?.id, "worked")
    XCTAssertEqual(resumed.revealed["worked"], 2)
    resumed.goBack()
    resumed.goBack()
    XCTAssertEqual(resumed.currentResult?.correctAnswer, "Four")
    XCTAssertTrue(resumed.reviewing)
    XCTAssertEqual(resumed.answeredCount, 0)

    first.continueLesson()
    first.continueLesson()
    let checked = first.place()
    try answerCheck(&first, optionId: "right")
    first.continueLesson()
    let saved = [runAnswer("check", isCorrect: true)]
    resumed.startRun(runId: "run", answers: [], place: first.place())
    XCTAssertEqual(resumed.currentStep?.id, "check")
    resumed.startRun(runId: "run", answers: saved, place: checked)
    XCTAssertEqual(resumed.currentStep?.id, "summary")
    resumed.goBack()
    XCTAssertEqual(resumed.currentStep?.id, "check")
    XCTAssertEqual(resumed.currentResult?.isCorrect, true)
    resumed.startRun(runId: "run", answers: saved)
    XCTAssertEqual(resumed.currentStep?.id, "summary")
  }

  func testAChallengeRestoresOnlyConfirmedChoicesUntilTheSavedVerdict() throws {
    let steps = [try step(challenge), try step(summary)]
    var first = LessonPlayerState(lessonId: "lesson", steps: steps)
    first.continueLesson()
    first.select(.challenge(choiceIds: ["bad"]), for: "challenge")
    var resumed = LessonPlayerState(lessonId: "lesson", steps: steps)
    resumed.resume(from: [], place: first.place())
    XCTAssertEqual(resumed.revealed["challenge"], 1)
    XCTAssertNil(resumed.currentAnswer)

    first.continueLesson()
    let place = try XCTUnwrap(first.place())
    resumed.startRun(runId: "run", answers: [], place: place)
    XCTAssertEqual(resumed.challengePicks("challenge"), ["bad"])
    XCTAssertEqual(resumed.revealed["challenge"], 2)
    XCTAssertTrue(resumed.reviewing)
    XCTAssertNil(resumed.currentResult)
    var stale = place
    stale.challenges[0].choiceIds = ["gone"]
    resumed.startRun(runId: "run", answers: [], place: stale)
    XCTAssertNil(resumed.revealed["challenge"])
    let ending = LessonStepResult(
      isCorrect: true, answerText: "Ask", correctAnswer: nil, feedback: "Shipped.")
    resumed.startRun(
      runId: "run",
      answers: [
        LessonRunAnswer(
          stepId: "challenge", answeredAt: .now, answer: .challenge(choiceIds: ["good", "send"]),
          result: ending)
      ], place: place)
    XCTAssertEqual(resumed.currentResult, ending)
    XCTAssertEqual(resumed.challengePicks("challenge"), ["good", "send"])

    for ids in [["gone"], ["good"]] {
      resumed.startRun(
        runId: "run",
        answers: [
          LessonRunAnswer(
            stepId: "challenge", answeredAt: .now, answer: .challenge(choiceIds: ids),
            result: ending)
        ], place: place)
      XCTAssertEqual(resumed.challengeProgress, .intro)
      XCTAssertNil(resumed.currentResult)
      resumed.continueLesson()
      XCTAssertEqual(resumed.challengeScreen, 1)
    }
  }

  func testASampleReturnsAtTheSummaryAndARealAnswerReplacesIt() throws {
    let steps = [try step(typedAnswer), try step(summary)]
    var first = LessonPlayerState(lessonId: "lesson", steps: steps, hasMap: true)
    first.dontKnow("typed")
    first.continueLesson()
    var resumed = LessonPlayerState(lessonId: "lesson", steps: steps, hasMap: true)
    resumed.startRun(runId: "run", answers: [], place: first.place())
    XCTAssertEqual(resumed.currentStep?.id, "summary")
    XCTAssertEqual(resumed.skippedWritingStepIds, ["typed"])
    XCTAssertEqual(resumed.answeredCount, 0)
    resumed.goBack()
    XCTAssertEqual(resumed.currentResult?.correctAnswer, "Because.")
    XCTAssertTrue(resumed.reviewing)

    first.continueLesson()
    let result = LessonStepResult(
      isCorrect: true, answerText: "Because", correctAnswer: nil, feedback: nil)
    resumed.startRun(
      runId: "run",
      answers: [
        LessonRunAnswer(
          stepId: "typed", answeredAt: .now, answer: .typedAnswer(text: "Because"), result: result)
      ], place: first.place())
    XCTAssertEqual(resumed.phase, .map)
    XCTAssertEqual(resumed.skippedWritingStepIds, [])
    XCTAssertEqual(resumed.results["typed"], result)
    XCTAssertEqual(resumed.answeredCount, 1)
  }

  func testRunStartedAfterAnAnswerKeepsTheLearnersScreen() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")

    state.startRun(
      runId: "run", answers: [runAnswer("check", isCorrect: false)], keepsScreen: true)

    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.firstVerdicts["check"], false)
  }

  func testRunStartedAfterTheLearnerActedShowsItsAnswersOnScreensTheyHaveNotTouched() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    let lessonQueue = state.queue

    state.startRun(
      runId: "run",
      answers: [runAnswer("check", isCorrect: false), runAnswer("second", isCorrect: false)],
      keepsScreen: true)

    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.results["check"]?.isCorrect, true)
    XCTAssertEqual(state.answers["second"], .check(optionId: "wrong"))
    XCTAssertEqual(state.results["second"]?.isCorrect, false)
    XCTAssertEqual(state.firstVerdicts, ["check": false, "second": false])
    XCTAssertEqual(
      state.queue, lessonQueue + ["second"], "a check missed once comes back at the end")
  }

  func testOptionalScreensAreLeftOut() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())

    state.startRun(runId: "run", answers: [], optionalStepIds: ["check"])

    XCTAssertEqual(state.queue, ["hook", "explanation", "summary"])
  }

  func testIncompleteCompletionReturnsToTheMissingScreen() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.startRun(runId: "run", answers: [])
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)

    state.resync(answers: [])

    XCTAssertEqual(state.currentStep?.id, "check", "nothing reached the server: its one question")
    XCTAssertEqual(state.notice, .answerNotSaved)
    XCTAssertEqual(state.phase, .playing)
    XCTAssertEqual(state.queue, ["hook", "explanation", "check", "summary"])

    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "explanation", "its reading is still there")
  }

  func testResyncWithEveryAnswerSavedMarksTheCompletionFailed() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()

    state.resync(answers: [runAnswer("check", isCorrect: true)])

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.status, .failed)
  }

  func testResyncMissingOnlyAScreenLeftOutHereMarksTheCompletionFailed() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(textHook), try step(explanation), try step(check(id: "check")), try step(summary),
      ])
    state.startRun(runId: "run", answers: [])
    state.skipSteps(["check"])
    state.continueLesson()
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)

    state.resync(answers: [])

    XCTAssertEqual(state.phase, .completed, "going back can't answer a screen it can't show")
    XCTAssertEqual(state.completion?.status, .failed)
  }

  func testResyncBringsBackAQuestionWhosePictureCameAfterItWasLeftOut() throws {
    let lost = check(id: "numbered").replacingOccurrences(
      of: "\"imagePending\": false",
      with: #""imagePending": true, "picture": {"alt": "A flower", "required": true}"#)
    let drawn = try step(
      check(id: "numbered").replacingOccurrences(
        of: "\"image\": null",
        with:
          #""image": {"id": "img", "url": "https://example.com/a.png", "alt": "A flower", "width": 4, "height": 3}"#
      ))
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(check(id: "check")), try step(lost), try step(summary)])
    state.startRun(runId: "run", answers: [])
    state.leaveOutLostPictures(openedAt: Date.now.addingTimeInterval(-10 * 60))
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)

    let saved = [runAnswer("check", isCorrect: true)]
    var optional = state
    optional.resync(answers: saved, optionalStepIds: ["numbered"], lesson: [drawn])
    XCTAssertEqual(optional.completion?.status, .failed, "the run no longer needs it")

    state.resync(answers: saved, lesson: [drawn])

    XCTAssertEqual(state.currentStep?.id, "numbered")
    XCTAssertEqual(state.currentStep?.image?.url, "https://example.com/a.png")
    XCTAssertEqual(state.notice, .pictureReady)
    var reopened = LessonPlayerState(
      lessonId: "lesson", steps: [try step(check(id: "check")), drawn, try step(summary)])
    reopened.startRun(runId: "another", answers: saved, place: state.place())
    XCTAssertEqual(reopened.currentStep?.id, "numbered")
    XCTAssertEqual(reopened.notice, .pictureReady)
    XCTAssertEqual(state.phase, .playing)
  }

  func testLateConfirmationOfAnEarlierAttemptChangesNothing() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "wrong", attemptId: "second")
    var saved = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: nil, feedback: nil)
    saved.savedMistake = true

    state.confirm("check", attemptId: "first", answer: .check(optionId: "wrong"), verdict: saved)
    XCTAssertEqual(state.currentResult?.savedMistake, false)

    state.confirm("check", attemptId: "second", answer: .check(optionId: "wrong"), verdict: saved)
    XCTAssertEqual(state.currentResult?.savedMistake, true)
  }

  func testServerGradedAnswerWaitsAndCanBeRetried() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(typedAnswer)])

    state.select(.typedAnswer(text: "Because"), for: "typed")
    XCTAssertNotNil(state.startChecking())
    XCTAssertEqual(state.phase, .checking)
    state.failChecking()
    XCTAssertEqual(state.phase, .playing)
    XCTAssertTrue(state.checkFailed)
    XCTAssertEqual(state.currentAnswer, .typedAnswer(text: "Because"), "the answer stays to resend")
  }

  /// #2293: the question answered before the lesson closed comes back answered.
  func testAResumedRunGoesBackToTheQuestionAnsweredBeforeWithItsAnswer() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.startRun(runId: "run", answers: [runAnswer("check", isCorrect: true)])
    XCTAssertEqual(state.currentStep?.id, "explanation-2")

    XCTAssertTrue(state.canGoBack)
    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertTrue(state.reviewing)
    XCTAssertEqual(state.currentAnswer, .check(optionId: "right"))
    XCTAssertEqual(state.currentResult?.isCorrect, true)

    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "explanation-2")
    XCTAssertEqual(state.firstVerdicts, ["check": true])
  }

  /// #2074: a screen answered after the one the lesson reopens before shows its answer too.
  func testContinueOntoAScreenAnsweredInAnEarlierSittingShowsItAnswered() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.startRun(runId: "run", answers: [runAnswer("second", isCorrect: true)])
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()

    XCTAssertEqual(state.currentStep?.id, "second")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertTrue(state.reviewing, "an answer from before plays no sound")
    XCTAssertEqual(state.currentAnswer, .check(optionId: "right"))

    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "summary")
  }

  func testAMissedCheckComingBackAfterAResumeStartsOver() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps())
    state.startRun(runId: "run", answers: [runAnswer("check", isCorrect: false)])
    XCTAssertEqual(state.queue, ["hook", "explanation", "check", "summary", "check"])

    state.goBack()
    XCTAssertEqual(state.currentResult?.isCorrect, false, "its first copy shows the miss")
    state.continueLesson()
    state.continueLesson()

    XCTAssertEqual(state.position, 4)
    XCTAssertEqual(state.phase, .playing)
    XCTAssertNil(state.currentAnswer)
    XCTAssertNil(state.currentResult)
  }

  func testIKnowThisAfterAResumeAsksAMissedCheckAgain() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.startRun(runId: "run", answers: [runAnswer("check", isCorrect: false)])
    XCTAssertEqual(state.currentStep?.id, "explanation-2")

    state.knowThis()

    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.phase, .playing)
    XCTAssertNil(state.currentAnswer)
  }

  func testAChallengeAnsweredBeforeOpensOnItsEnding() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [try step(explanation), try step(challenge), try step(check(id: "check"))])
    let ending = LessonStepResult(
      isCorrect: true, answerText: "Ask", correctAnswer: nil, feedback: "Shipped.")
    state.startRun(
      runId: "run",
      answers: [
        LessonRunAnswer(
          stepId: "challenge", answeredAt: .now, answer: .challenge(choiceIds: ["good", "send"]),
          result: ending)
      ])

    XCTAssertEqual(state.currentStep?.id, "challenge")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.challengeScreen, 5)
    guard case .ended(_, let figures) = state.challengeProgress else {
      return XCTFail("opens on the ending")
    }
    XCTAssertEqual(figures.flatMap(\.metrics).map(\.value), ["0"])
    state.continueLesson()
    state.goBack()
    XCTAssertEqual(state.currentResult, ending)
  }

  func testAHeldAnswerComesBackWithItsDeviceGradeUntilTheServerTakesIt() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    let grade = try XCTUnwrap(
      LessonGrading.grade(.check(optionId: "wrong"), step: try XCTUnwrap(state.steps["check"])))
    let held = HeldAnswer(
      stepId: "check", answer: .check(optionId: "wrong"), attemptId: "held", runId: "run",
      durationMs: 1000, usedHelp: false, grade: grade, answeredAt: .now)

    state.startRun(runId: "run", answers: [], held: [held.runAnswer])
    state.goBack()

    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.currentAnswer, .check(optionId: "wrong"))
    XCTAssertEqual(state.currentResult?.correctAnswer, "Paris")
    XCTAssertEqual(state.currentResult?.feedback, "That's Lyon.")

    var saved = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: "Paris", feedback: nil)
    saved.savedMistake = true
    state.confirm("check", attemptId: "held", answer: .check(optionId: "wrong"), verdict: saved)
    XCTAssertEqual(state.currentResult?.savedMistake, true)
  }

  func testATypedAnswerSentAgainKeepsItsAttemptWhileItHasNoVerdict() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(typedAnswer)])
    state.select(.typedAnswer(text: "Because"), for: "typed")

    XCTAssertEqual(state.startChecking(newAttemptId: "first"), "first")
    state.failChecking()
    XCTAssertEqual(
      state.startChecking(newAttemptId: "second"), "first",
      "the reply was lost: the server replays its saved verdict")
    state.failChecking()

    state.select(.typedAnswer(text: "Because it is"), for: "typed")
    XCTAssertEqual(state.startChecking(newAttemptId: "third"), "third", "a new answer")
  }

  /// #2074: a finish the server refused goes through each screen it's missing, each with why,
  /// then through the questions that came back, then finishes.
  func testARefusedFinishGoesFromOneMissingScreenToTheNext() throws {
    let lost = check(id: "numbered").replacingOccurrences(
      of: "\"imagePending\": false",
      with: #""imagePending": true, "picture": {"alt": "A flower", "required": true}"#)
    let drawn = try step(
      check(id: "numbered").replacingOccurrences(
        of: "\"image\": null",
        with:
          #""image": {"id": "img", "url": "https://example.com/a.png", "alt": "A flower", "width": 4, "height": 3}"#
      ))
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(check(id: "check")), try step(lost), try step(explanation),
        try step(typedAnswer), try step(summary),
      ])
    state.startRun(runId: "run", answers: [])
    state.leaveOutLostPictures(openedAt: Date.now.addingTimeInterval(-10 * 60))
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    state.select(.typedAnswer(text: "Because"), for: "typed")
    _ = state.startChecking()
    state.resolve(
      "typed",
      result: LessonStepResult(
        isCorrect: true, answerText: "Because", correctAnswer: nil, feedback: nil))
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)

    state.resync(answers: [runAnswer("check", isCorrect: true)], lesson: [drawn])

    XCTAssertEqual(state.currentStep?.id, "numbered")
    XCTAssertEqual(state.notice, .pictureReady)
    XCTAssertEqual(state.queue, ["check", "numbered", "explanation", "typed", "summary"])
    state.goBack()
    XCTAssertEqual(state.currentAnswer, .check(optionId: "right"), "the saved answer shows")
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "numbered")
    XCTAssertEqual(state.notice, .pictureReady)

    try answerCheck(&state, optionId: "wrong")
    XCTAssertEqual(state.notice, .pictureReady, "its line keeps its room through the verdict")
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "typed", "the reading between is already saved")
    XCTAssertEqual(state.notice, .answerNotSaved)

    state.select(.typedAnswer(text: "Because"), for: "typed")
    _ = state.startChecking()
    state.failChecking()
    XCTAssertEqual(state.notice, .answerNotSaved, "a failed check keeps why")
    _ = state.startChecking()
    state.resolve(
      "typed",
      result: LessonStepResult(
        isCorrect: true, answerText: "Because", correctAnswer: nil, feedback: nil))
    XCTAssertEqual(state.notice, .answerNotSaved, "its line keeps its room through the verdict")

    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "numbered", "the question missed again comes back")
    XCTAssertNil(state.currentResult)
    XCTAssertNil(state.notice, "its answer reached the server")
    try answerCheck(&state, optionId: "right")
    state.continueLesson()

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.status, .saving)
  }

  func testARefusedFinishKeepsTheOpeningGuessMadeHere() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [try step(guessHook), try step(explanation), try step(check(id: "check"))])
    state.startRun(runId: "run", answers: [])
    let guess = try XCTUnwrap(
      LessonGrading.grade(.hookGuess(optionId: "wrong"), step: try XCTUnwrap(state.currentStep)))
    state.select(.hookGuess(optionId: "wrong"), for: "guess")
    state.resolve("guess", result: LessonStepResult(guess), counts: false)
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()

    state.resync(answers: [])
    state.goBack()
    state.goBack()

    XCTAssertEqual(state.currentStep?.id, "guess")
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.currentAnswer, .hookGuess(optionId: "wrong"))
  }

  func testIKnowThisDuringARefusedFinishAsksEveryCheckNotYetRight() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "wrong")
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)

    state.resync(answers: [runAnswer("second", isCorrect: false)])
    XCTAssertEqual(state.currentStep?.id, "check")
    state.goBack()
    state.knowThis()
    XCTAssertEqual(state.segments, [.current, .ahead], "the saved miss is still to answer")
    try answerCheck(&state, optionId: "right")
    state.continueLesson()

    XCTAssertEqual(state.currentStep?.id, "second", "the saved miss is asked again")
    XCTAssertNil(state.currentResult)
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.testedOut, true)
  }

  func testIKnowThisDuringARefusedFinishBringsBackOnlyTheChecksItMissed() throws {
    var finished = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    finished.continueLesson()
    finished.continueLesson()
    try answerCheck(&finished, optionId: "right")
    finished.continueLesson()
    finished.continueLesson()
    try answerCheck(&finished, optionId: "right")
    finished.continueLesson()
    finished.continueLesson()

    var quick = finished
    quick.resync(answers: [runAnswer("second", isCorrect: false)])
    quick.goBack()
    quick.knowThis()

    var missedSecond = quick
    try answerCheck(&missedSecond, optionId: "right")
    missedSecond.continueLesson()
    try answerCheck(&missedSecond, optionId: "wrong")
    missedSecond.continueLesson()
    missedSecond.continueLesson()

    XCTAssertEqual(missedSecond.currentStep?.id, "second", "a check the quick check missed")
    XCTAssertEqual(missedSecond.phase, .playing)

    var missedFirst = quick
    try answerCheck(&missedFirst, optionId: "wrong")
    missedFirst.continueLesson()
    missedFirst.continueLesson()

    XCTAssertEqual(missedFirst.currentStep?.id, "second", "the saved miss's retry, never asked")
    try answerCheck(&missedFirst, optionId: "right")
    missedFirst.continueLesson()
    XCTAssertEqual(missedFirst.currentStep?.id, "check")
    XCTAssertEqual(missedFirst.phase, .playing)
    XCTAssertNil(missedFirst.notice)
  }

  func testAHeldAnswerBehindTheRunsRightAnswerIsLeftOut() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    let miss = runAnswer("check", isCorrect: false)

    state.startRun(
      runId: "run", answers: [miss, runAnswer("check", isCorrect: true)], held: [miss])

    XCTAssertEqual(state.currentStep?.id, "explanation-2")
    XCTAssertEqual(state.queue, state.lessonOrder)
    XCTAssertEqual(state.results["check"]?.isCorrect, true)
    XCTAssertEqual(state.answers["check"], .check(optionId: "right"))
  }

  func testARefusedFinishStartsOverOnlyTheScreensItIsMissing() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try lessonSteps(extraCheck: true))
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    try answerCheck(&state, optionId: "right")
    state.continueLesson()
    state.continueLesson()
    let rounds = state.rounds

    state.resync(answers: [runAnswer("check", isCorrect: true)])

    XCTAssertEqual(state.currentStep?.id, "second")
    XCTAssertEqual(state.rounds["check"], rounds["check"], "its saved answer keeps its work")
    XCTAssertEqual(state.rounds["explanation"], rounds["explanation"])
    XCTAssertNotEqual(state.rounds["second"], rounds["second"], "the missing screen starts over")
  }

  private func answerCheck(
    _ state: inout LessonPlayerState, optionId: String, attemptId: String? = nil
  ) throws {
    let step = try XCTUnwrap(state.currentStep)
    state.select(.check(optionId: optionId), for: step.id)
    let grade = try XCTUnwrap(LessonGrading.grade(.check(optionId: optionId), step: step))
    state.resolve(step.id, result: LessonStepResult(grade, attemptId: attemptId))
  }

  private func lessonSteps(extraCheck: Bool = false, wrongReason: String = "That's Lyon.") throws
    -> [LessonStep]
  {
    var steps = [
      try step(textHook), try step(explanation),
      try step(check(id: "check", wrongReason: wrongReason)),
    ]

    if extraCheck {
      steps.append(
        try step(
          explanation.replacingOccurrences(
            of: "\"id\": \"explanation\"", with: "\"id\": \"explanation-2\"")))
      steps.append(try step(check(id: "second")))
    }

    return steps + [try step(summary)]
  }
}

final class LessonGradingTests: XCTestCase {
  func testRepeatedTilesKeepTheirOwnSlotsAndRestoreOnlyOnce() throws {
    let bank = try JSONDecoder().decode(
      [LanguageExercise.WordOption].self,
      from: Data(
        #"[{"word":"Have","tileWord":"have"},{"word":"had"},{"word":"had"}]"#.utf8))
    XCTAssertEqual(bank.slots(for: ["had", ""], picked: [2, nil]), [2, nil])
    XCTAssertEqual(bank.slots(for: ["had", "had"], picked: []), [1, 2])
    XCTAssertEqual(bank.slots(for: ["had", "had", "had"], picked: []), [1, 2, nil])
    XCTAssertEqual(bank[0].tileWord, "have")
    XCTAssertEqual(bank[0].word, "Have")
  }

  func testMarksKeepTheLongestInOrderMatchIncludingRepeatedWords() {
    let expected = ["How", "much", "is", "the", "rent?"]
    XCTAssertEqual(
      LessonGrading.arrangedWordMarks(
        ["how", "much", "the", "rent", "is"], expected: expected, isCorrect: false),
      [true, true, true, true, false])
    XCTAssertEqual(
      LessonGrading.arrangedWordMarks(
        ["a", "b", "a", "a"], expected: ["b", "a", "a"], isCorrect: false),
      [false, true, true, true])
    XCTAssertEqual(
      LessonGrading.arrangedWordMarks(
        ["al", "mercato", "sono", "andato"], expected: ["sono", "andato", "al", "mercato"],
        isCorrect: false),
      [false, false, true, true])
  }

  func testMatchColumnsCreditsOneCorrectionOnlyOnTheWholeBoard() throws {
    let pairs = ["uno", "dos", "tres", "cuatro", "cinco"].enumerated().map {
      LessonAnswer.Pair(left: $0.element, right: String($0.offset + 1))
    }
    let json = String(decoding: try JSONEncoder().encode(["pairs": pairs]), as: UTF8.self)
    let step = try step(language("match", kind: "matchColumns", content: json))
    func grade(_ answer: [LessonAnswer.Pair], mistakes: Int) -> LocalGrade? {
      LessonGrading.grade(.matchColumns(userPairs: answer, mistakes: mistakes), step: step)
    }

    let corrected = try XCTUnwrap(grade(pairs.reversed(), mistakes: 1))
    XCTAssertTrue(corrected.isCorrect)
    XCTAssertNil(corrected.feedback)
    XCTAssertEqual(grade(pairs, mistakes: 2)?.isCorrect, false)
    XCTAssertEqual(grade(pairs.dropLast() + [pairs[0]], mistakes: 1)?.isCorrect, false)
  }

  func testArrangedWordsIgnorePunctuationAndCase() throws {
    let step = try step(reading)

    let right = LessonGrading.grade(.reading(arrangedWords: ["je", "suis", "Marie"]), step: step)
    let wrong = LessonGrading.grade(.reading(arrangedWords: ["suis", "je", "Marie"]), step: step)

    XCTAssertEqual(right?.isCorrect, true)
    XCTAssertNil(right?.correctAnswer, "the lesson's own order needs no other version")
    XCTAssertEqual(wrong?.isCorrect, false)
    XCTAssertEqual(wrong?.correctAnswer, "Je suis Marie.")
  }

  func testArrangedWordsInAnotherStoredOrderAreRightAndShowTheLessonsOrder() throws {
    let step = try step(reading)

    let other = LessonGrading.grade(.reading(arrangedWords: ["Marie", "je", "suis"]), step: step)
    let unlisted = LessonGrading.grade(
      .reading(arrangedWords: ["Marie", "suis", "je"]), step: step)

    XCTAssertEqual(other?.isCorrect, true)
    XCTAssertEqual(other?.correctAnswer, "Je suis Marie.")
    XCTAssertEqual(unlisted?.isCorrect, false, "only the orders the lesson lists are right")
  }

  func testArrangedTextWithoutSpacesIsTheSameAnswerHoweverItsTilesSplitIt() throws {
    let step = try step(japaneseExercise(kind: "reading"))

    let olderSplit = LessonGrading.grade(
      .reading(arrangedWords: ["私", "は", "学", "生", "です。"]), step: step)
    let right = LessonGrading.grade(.reading(arrangedWords: ["私", "は", "学生", "です"]), step: step)
    let wrong = LessonGrading.grade(.reading(arrangedWords: ["学生", "は", "私", "です"]), step: step)

    XCTAssertEqual(
      olderSplit?.isCorrect, true, "a bank split before a fix still spells the sentence")
    XCTAssertEqual(right?.isCorrect, true)
    XCTAssertEqual(wrong?.isCorrect, false)
  }

  func testJapaneseReplyKeepsTheAnswerTogether() throws {
    let reply = try step(japaneseExercise(kind: "reply"))
    let grade = LessonGrading.grade(.reply(arrangedWords: ["私", "は", "学生", "です。"]), step: reply)

    XCTAssertEqual(grade?.isCorrect, true)
    XCTAssertEqual(grade?.answerText, "私は学生です。")
  }

  func testTheChatShowsTheAcceptedReplyTheLearnerSent() throws {
    let first = try step(spanishReply("first", sentence: "Está bien, gracias."))
    let second = try step(spanishReply("second", sentence: "Al museo, por favor."))
    func answered(_ step: LessonStep, _ words: [String]) throws -> LessonRunAnswer {
      let answer = LessonAnswer.reply(arrangedWords: words)
      let grade = try XCTUnwrap(LessonGrading.grade(answer, step: step))
      return LessonRunAnswer(
        stepId: step.id, answeredAt: .now, answer: answer, result: LessonStepResult(grade))
    }

    var state = LessonPlayerState(lessonId: "lesson", steps: [first, second])
    state.resume(from: [try answered(first, ["bien", "gracias"])])
    XCTAssertEqual(state.sentReplies(in: second), ["Está bien, gracias.": "Bien, gracias."])

    var missed = LessonPlayerState(lessonId: "lesson", steps: [first, second])
    missed.resume(from: [
      LessonRunAnswer(
        stepId: first.id, answeredAt: .now, answer: .reply(arrangedWords: ["gracias"]),
        result: LessonStepResult(
          isCorrect: false, answerText: "gracias", correctAnswer: "Está bien, gracias.",
          feedback: nil))
    ])
    XCTAssertEqual(missed.sentReplies(in: second), [:], "a miss keeps the lesson's sentence")
  }

  func testTheChatShowsTheTilesOfAReplyTheServerAcceptedFromOrdersThisCopyLoadedWithout() throws {
    let bank = [("grazie.", "grazie"), ("Solo", "solo"), ("andata,", "andata")].map {
      #"{"word": "\#($0.0)", "tileWord": "\#($0.1)", "audioUrl": null, "romanization": null, "translation": null}"#
    }
    let first = try step(
      language(
        "first", kind: "reply",
        content: #"{"partner": "Ticket clerk", "thread": [], "cue": "Ask."}"#,
        sentence: """
          {"id": "first", "sentence": "Solo andata, grazie.", "translation": "-", "explanation": null,
           "audioUrl": null, "romanization": null, "distractors": [], "translationDistractors": [],
           "ordersPending": true, "otherSentenceOrders": [], "otherTranslationOrders": [],
           "readsItself": false}
          """, sentenceWords: ["Solo", "andata,", "grazie."],
        wordBank: "[\(bank.joined(separator: ", "))]"))
    let second = try step(
      language(
        "second", kind: "reply",
        content: #"{"partner": "Ticket clerk", "thread": [], "cue": "Ask."}"#
      ))
    let answer = LessonAnswer.reply(arrangedWords: ["grazie.", "Solo", "andata,"])
    let accepted = LessonStepResult(
      isCorrect: true, answerText: nil, correctAnswer: nil, feedback: nil)

    var state = LessonPlayerState(lessonId: "lesson", steps: [first, second])
    state.resume(from: [
      LessonRunAnswer(stepId: first.id, answeredAt: .now, answer: answer, result: accepted)
    ])

    XCTAssertEqual(state.sentReplies(in: second), ["Solo andata, grazie.": "grazie solo andata"])
  }

  func testRepeatedMatchLabelsEachTakeOneTile() {
    let board = MatchColumnsBoard(
      pairs: [
        .init(left: "A", right: "1"), .init(left: "A", right: "1"), .init(left: "B", right: "2"),
      ],
      rightItems: ["1", "2", "1"], matched: [.init(left: "A", right: "1")])

    XCTAssertEqual(board.matchedLeft, [0], "the other A is still open")
    XCTAssertEqual(board.matchedRight, [0], "and so is the other 1")
    XCTAssertTrue(board.isRight(.init(left: "A", right: "1")), "the second A → 1 is still to match")
  }

  func testAMatchedPairCountsAgainstHowOftenTheExerciseHasIt() {
    let board = MatchColumnsBoard(
      pairs: [
        .init(left: "A", right: "1"), .init(left: "B", right: "1"), .init(left: "A", right: "2"),
      ],
      rightItems: ["1", "1", "2"], matched: [.init(left: "A", right: "1")])

    XCTAssertFalse(
      board.isRight(.init(left: "A", right: "1")), "a second A → 1 would leave B stuck")
    XCTAssertTrue(board.isRight(.init(left: "B", right: "1")))
  }

  func testNumericActivityAnswerWithinTolerance() throws {
    let step = try step(numericActivity)

    XCTAssertEqual(LessonGrading.grade(.activity(.numeric(10.4)), step: step)?.isCorrect, true)
    XCTAssertEqual(LessonGrading.grade(.activity(.numeric(11)), step: step)?.isCorrect, false)
    XCTAssertNil(
      LessonGrading.grade(.activity(.choice(optionId: "a")), step: step),
      "an answer that doesn't fit the check isn't graded")
  }

  // Mirrors core's `activity-answers.unit.test.ts` and `@zoonk/utils` `rounded-answer.test.ts`.
  func testANumberRoundedToThePlacesTypedIsRightWithTwoSignificantDigits() {
    let rise = { (typed: Double) in
      LessonGrading.isNumericAnswerRight(
        typed, expected: 11.88, tolerance: .init(kind: .absolute, value: 0.1),
        minTolerance: nil)
    }
    let share = { (typed: Double) in
      LessonGrading.isNumericAnswerRight(
        typed, expected: 0.38, tolerance: .init(kind: .absolute, value: 0.001),
        minTolerance: nil)
    }

    XCTAssertEqual([12, 11.9, 11.88].map(rise), [true, true, true])
    XCTAssertEqual([11, 13, 10].map(rise), [false, false, false])
    XCTAssertEqual([0.38, 0.4, 0].map(share), [true, false, false])

    XCTAssertTrue(LessonGrading.isRoundedAnswer(-12, expected: -11.88))
    XCTAssertTrue(LessonGrading.isRoundedAnswer(2.35, expected: 2.345))
    XCTAssertFalse(LessonGrading.isRoundedAnswer(11.8, expected: 11.88))
    XCTAssertFalse(LessonGrading.isRoundedAnswer(11.87, expected: 11.88))
    XCTAssertFalse(LessonGrading.isRoundedAnswer(11.88, expected: 12))
    XCTAssertFalse(LessonGrading.isRoundedAnswer(0.4, expected: 0.38))
    XCTAssertFalse(LessonGrading.isRoundedAnswer(1200, expected: 1234))
    XCTAssertEqual(
      [2, 0.667, 11.9, -3.25, 1e-7].map(LessonGrading.countDecimalPlaces), [0, 3, 1, 2, 7])
  }

  func testAGuessOnTheScaleCountsWithinATenthOrTheChecksWiderTolerance() {
    let guess = { (typed: Double, tolerance: Double) in
      LessonGrading.isNumericAnswerRight(
        typed, expected: 700_000, tolerance: .init(kind: .relative, value: tolerance),
        minTolerance: .init(kind: .relative, value: 0.1))
    }

    XCTAssertTrue(guess(710_000, 0.01))
    XCTAssertTrue(guess(660_000, 0.01))
    XCTAssertFalse(guess(790_000, 0.01))
    XCTAssertTrue(guess(790_000, 0.25))
    XCTAssertFalse(
      LessonGrading.isNumericAnswerRight(
        710_000, expected: 700_000, tolerance: .init(kind: .relative, value: 0.01),
        minTolerance: nil),
      "without a floor, the check's own tolerance decides")
  }

  func testANumericVerdictWritesTheRightAnswerAtTheRoundingItsHintNames() throws {
    let numeric = { (answer: Double, tolerance: Double, rounded: String) in
      try step(
        teaching(
          "rounded", kind: "activity", roundedAnswer: rounded,
          content: #"""
            {"template": "formulaModel", "prompt": "Slide", "fields": {},
             "check": {"kind": "numeric", "question": "How much?", "answer": \#(answer),
               "explanation": "Why.", "tolerance": {"kind": "absolute", "value": \#(tolerance)}}}
            """#))
    }
    let whole = try numeric(251.54, 0.5, #"{"places": 0, "value": 252}"#)
    let hundredths = try numeric(0.1667, 0.005, #"{"places": 2, "value": 0.17}"#)

    XCTAssertEqual(
      LessonGrading.grade(.activity(.numeric(240)), step: whole)?.correctAnswer, "252",
      "a whole-number hint writes the right answer as a whole number")
    XCTAssertEqual(
      LessonGrading.grade(.activity(.numeric(0.2)), step: hundredths)?.correctAnswer, "0.17")
    XCTAssertEqual(
      LessonGrading.grade(.activity(.numeric(0.168)), step: hundredths)?.answerText, "0.17",
      "a right answer is written at the hint's places too")
    XCTAssertEqual(
      LessonGrading.grade(.activity(.numeric(0.174)), step: hundredths)?.answerText, "0.174",
      "a wrong answer keeps the digits that tell it from the right one")
  }

  /// Core's `getCheckedAnswerDigits`: the hint's places while the rounded number keeps its grade,
  /// else the fewest digits that do, rounded half away from zero as the web writes them.
  func testACheckedNumberIsWrittenAtTheFewestDigitsThatKeepItsGrade() throws {
    let written = { (answer: Double, tolerance: Double, rounded: String, value: Double) in
      LessonGrading.grade(
        .activity(.numeric(value)),
        step: try step(
          teaching(
            "digits", kind: "activity", roundedAnswer: rounded,
            content: #"""
              {"template": "formulaModel", "prompt": "Slide", "fields": {},
               "check": {"kind": "numeric", "question": "How much?", "answer": \#(answer),
                 "explanation": "Why.", "tolerance": {"kind": "absolute", "value": \#(tolerance)}}}
              """#)))?.answerText
    }
    let whole = #"{"places": 0, "value": 252}"#
    let hundredths = #"{"places": 2, "value": 0.13}"#

    XCTAssertEqual(try written(251.54, 0.05, whole, 251.495), "251.5")
    XCTAssertEqual(try written(251.5421, 0.05, whole, 251.4922), "251.4922")
    XCTAssertEqual(try written(251.5421, 0.05, whole, 251.49301), "251.493")
    XCTAssertEqual(try written(251.54, 0.05, whole, 251.54 - 0.0499), "251.49")
    XCTAssertEqual(
      try written(40.7747, 0.01, #"{"places": 0, "value": 41}"#, 40.7849), "40.785",
      "a near miss keeps the digit that tells it from the right answer")
    XCTAssertEqual(try written(0.125, 0.0001, hundredths, 0.1254), "0.1254")
    XCTAssertEqual(try written(0.125, 0.0001, hundredths, 0.126), "0.126")
    XCTAssertEqual(
      try written(0.1183, 0.005, #"{"places": 2, "value": 0.12}"#, 0.125), "0.13",
      "a tie rounds away from zero, so a wrong 0.125 doesn't read as the right 0.12")
    // Two places that a binary double can't hold exactly (0.14, 0.57, 0.44, 0.22, 0.88): each
    // expected text is what core's `getCheckedAnswerDigits` writes for the same check.
    let hundredthsOf = { (value: Double) in #"{"places": 2, "value": \#(value)}"# }
    XCTAssertEqual(
      try written(0.1412, 0.0005, hundredthsOf(0.14), 0.144), "0.144",
      "a near miss doesn't read as the right 0.14")
    XCTAssertEqual(try written(0.5683, 0.0005, hundredthsOf(0.57), 0.565), "0.565")
    XCTAssertEqual(
      try written(0.4412, 0.0005, hundredthsOf(0.44), 0.4415), "0.44",
      "a right answer is written at the hint's places")
    XCTAssertEqual(try written(0.2187, 0.0005, hundredthsOf(0.22), 0.2163), "0.2163")
    XCTAssertEqual(try written(0.8762, 0.0005, hundredthsOf(0.88), 0.8791), "0.8791")
  }

  func testAnActivityIsGradedWithTheToleranceFloorItsScreenCarries() throws {
    let guess = { (floor: String) in
      try step(
        teaching(
          "guess", kind: "activity", minTolerance: floor,
          content: #"""
            {"template": "guessReveal", "prompt": "Guess", "fields": {},
             "check": {"kind": "numeric", "question": "How many?", "answer": 700000,
               "explanation": "Atoms.", "tolerance": {"kind": "relative", "value": 0.01}}}
            """#))
    }
    let floored = try guess(#"{"kind": "relative", "value": 0.1}"#)
    let strict = try guess("null")

    XCTAssertEqual(
      LessonGrading.grade(.activity(.numeric(710_000)), step: floored)?.isCorrect, true)
    XCTAssertEqual(
      LessonGrading.grade(.activity(.numeric(790_000)), step: floored)?.isCorrect, false)
    XCTAssertEqual(
      LessonGrading.grade(.activity(.numeric(710_000)), step: strict)?.isCorrect, false,
      "a screen without a floor holds the guess to its check's tolerance")
  }

  func testAGuessExactlyATenthAwayCountsDespiteFloatingPoint() {
    let guess = { (typed: Double, expected: Double) in
      LessonGrading.isNumericAnswerRight(
        typed, expected: expected, tolerance: .init(kind: .relative, value: 0.01),
        minTolerance: .init(kind: .relative, value: 0.1))
    }

    XCTAssertTrue(guess(1.1, 1))
    XCTAssertTrue(guess(0.9, 1))
    XCTAssertFalse(guess(1.1001, 1))

    for expected in [1e-8, 1e-7] {
      XCTAssertTrue(guess(expected * 1.1, expected))
      XCTAssertTrue(guess(expected * 0.9, expected))
      XCTAssertFalse(guess(expected * 1.2, expected))
      XCTAssertFalse(guess(expected * 0.8, expected))
    }
  }

  func testInteractionActivityIsGradedByItsRendererOrTheServer() throws {
    let step = try step(interactionActivity)
    let answer = LessonAnswer.activity(
      ActivityAnswer(value: .object(["kind": .string("order"), "ids": .array([.string("b")])])))

    XCTAssertNil(LessonGrading.grade(answer, step: step))
    XCTAssertEqual(
      LessonGrading.grade(answer, step: step, gradeActivity: { _, _ in true })?.isCorrect, true)
  }

  func testBackKeepsConfirmedChoicesLockedAndTheNextPickEditable() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(challenge)])
    XCTAssertEqual(state.segments, [.ahead, .ahead, .ahead])
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.challengeScreen, 1)
    state.select(.challenge(choiceIds: ["good"]), for: "challenge")
    state.continueLesson()
    XCTAssertEqual(state.segments, [.right, .ahead])
    state.continueLesson()
    let draft = LessonAnswer.challenge(choiceIds: ["good", "send"])
    state.select(draft, for: "challenge")
    XCTAssertNil(state.startChecking())
    state.goBack()
    state.goBack()
    state.select(.challenge(choiceIds: ["bad"]), for: "challenge")
    XCTAssertEqual(state.currentAnswer, draft)
    XCTAssertEqual(state.segments, [.right, .current])
    state.goBack()
    XCTAssertFalse(state.canGoBack)
    state.continueLesson()
    state.continueLesson()
    XCTAssertTrue(state.reviewing)
    XCTAssertEqual(state.place()?.challenges.first?.choiceIds, ["good"])
    state.continueLesson()
    XCTAssertFalse(state.reviewing)
    XCTAssertEqual(state.currentAnswer, draft)
    state.select(.challenge(choiceIds: ["good", "wait"]), for: "challenge")
    state.continueLesson()
    XCTAssertEqual(state.segments, [.right, .almost])
    XCTAssertEqual(state.place()?.challenges.first?.choiceIds, ["good", "wait"])
  }

  func testOnlyTheLastChallengeResultSubmitsAndARetryKeepsItsAttempt() throws {
    let step = try step(challenge)
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    state.continueLesson()
    for picks in [["bad"], ["bad", "fix"], ["bad", "fix", "send"]] {
      state.select(.challenge(choiceIds: picks), for: step.id)
      state.continueLesson()
      if picks.count < 3 {
        XCTAssertNil(state.startChecking())
        state.continueLesson()
      }
    }
    let place = try XCTUnwrap(state.place())
    state = LessonPlayerState(lessonId: "lesson", steps: [step])
    state.resume(from: [], place: place)
    XCTAssertTrue(state.reviewing)
    XCTAssertEqual(state.segments, [.wrong, .right, .right])
    XCTAssertNil(LessonGrading.grade(try XCTUnwrap(state.currentAnswer), step: step))
    let attempt = try XCTUnwrap(state.startChecking())
    XCTAssertFalse(state.canGoBack)
    state.failChecking()
    XCTAssertTrue(state.checkFailed)
    XCTAssertEqual(state.challengeScreen, 6)
    XCTAssertEqual(state.startChecking(), attempt)
    state.resolve(
      step.id,
      result: LessonStepResult(isCorrect: true, answerText: nil, correctAnswer: nil, feedback: nil))
    state.goBack()
    XCTAssertEqual(state.challengeScreen, 6)
    XCTAssertTrue(state.reviewing)
    XCTAssertNil(state.startChecking())
    state.continueLesson()
    XCTAssertEqual(state.phase, .feedback)
    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)
  }
}

private func step(_ json: String) throws -> LessonStep {
  try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
}

private func teaching(
  _ id: String, kind: String, minTolerance: String? = nil, roundedAnswer: String? = nil,
  content: String
) -> String {
  let floor = minTolerance.map { #""minTolerance": \#($0), "# } ?? ""
  let rounded = roundedAnswer.map { #""roundedAnswer": \#($0), "# } ?? ""
  return """
    {"id": "\(id)", "position": 0, "skillId": null, "citation": null, "image": null,
     "imagePending": false, "kind": "\(kind)", \(floor)\(rounded)"content": \(content)}
    """
}

private let textHook = teaching(
  "hook", kind: "hook", content: #"{"variant": "text", "text": "Why?"}"#)

private let explanation = teaching(
  "explanation", kind: "explanation", content: #"{"title": "Idea", "text": "Paris is **big**."}"#)

private let workedExample = teaching(
  "worked", kind: "workedExample",
  content:
    #"{"problem": "2 + 2", "steps": [{"text": "Add"}, {"text": "Done", "math": "4"}], "result": "4"}"#
)

private func check(id: String, wrongReason: String = "That's Lyon.") -> String {
  teaching(
    id, kind: "check",
    content: #"""
      {"question": "Capital of France?", "basis": null, "options": [
        {"id": "right", "isCorrect": true, "reason": "It is.", "text": "Paris"},
        {"id": "wrong", "isCorrect": false, "reason": "\#(wrongReason)", "text": "Lyon"}]}
      """#)
}

private let guessHook = teaching(
  "guess", kind: "hook",
  content: #"""
    {"variant": "guess", "question": "How many kinds of living things live in this pond?",
     "options": [{"id": "right", "isCorrect": true, "text": "Four"},
                 {"id": "wrong", "isCorrect": false, "text": "More than ten"}],
     "reveal": "A capybara, a heron, a fish and a plant."}
    """#)

private let typedAnswer = teaching(
  "typed", kind: "typedAnswer",
  content:
    #"{"question": "Why?", "basis": null, "keyPoints": ["size"], "sampleAnswer": "Because."}"#)

private func spokenStep(_ id: String, listening: Bool = false, dictation: Bool = true) -> String {
  let exercise =
    listening
    ? """
    , "listening": {"id": "listen", "position": 0, "kind": "listening", "content": {},
      "sentence": {"id": "s", "sentence": "\(dictation ? "Hello there!" : "Bonjour !")", "translation": "Hello there!",
        "audioUrl": "https://example.test/hello.mp3", "distractors": [], "translationDistractors": [],
        "ordersPending": false, "otherSentenceOrders": [], "otherTranslationOrders": [], "readsItself": \(dictation)},
      "word": null, "wordBankOptions": [{"word":"Hello"}, {"word":"Hello"}, {"word":"there!"}], "sentenceWordOptions": [],
      "readingPromptWords": [], "fillBlankOptions": [], "translationOptions": [],
      "vocabularyOptions": [], "matchColumnsRightItems": []}
    """ : ""

  return """
    {"id": "\(id)", "position": 0, "skillId": null, "citation": null, "image": null,
     "imagePending": false, "kind": "spokenAnswer", "content": {"language": "fr",
       "prompt": "Say hello.", "targetText": "Bonjour", "romanization": null,
       "translation": null}\(exercise)}
    """
}

private let summary = teaching(
  "summary", kind: "summary", content: #"{"ideas": [{"text": "Paris"}]}"#)

/// `sentenceWords` are the sentence as core splits it into words.
private func language(
  _ id: String, kind: String, content: String, sentence: String = "null",
  sentenceWords: [String] = [], wordBank: String = "[]"
) -> String {
  let options = sentenceWords.map {
    #"{"word": "\#($0)", "audioUrl": null, "romanization": null, "translation": null}"#
  }

  return """
    {"id": "\(id)", "position": 0, "skillId": null, "kind": "\(kind)", "wordHints": null,
     "exercise": {"id": "\(id)", "position": 0, "kind": "\(kind)", "content": \(content),
       "sentence": \(sentence), "word": null, "wordBankOptions": \(wordBank),
       "sentenceWordOptions": [\(options.joined(separator: ", "))], "readingPromptWords": [],
       "fillBlankOptions": [], "translationOptions": [], "vocabularyOptions": [],
       "matchColumnsRightItems": []}}
    """
}

private let fillBlank = language(
  "blank", kind: "fillBlank",
  content:
    #"{"template": "Je [BLANK] ici.", "answers": ["suis"], "distractors": ["es"], "feedback": "Je → suis."}"#
)

private func serbianBlank(_ answer: String, _ subject: String, id: String = "blank") -> String {
  language(
    id, kind: "fillBlank",
    content:
      #"{"template": "\#(subject) [BLANK] ovde.", "answers": ["\#(answer)"], "distractors": [], "feedback": "\#(subject) \#(answer)."}"#
  )
}

private let reading = language(
  "reading", kind: "reading", content: "{}",
  sentence: #"""
    {"id": "s", "sentence": "Je suis Marie.", "translation": "I am Marie.", "explanation": null,
     "audioUrl": null, "romanization": null, "distractors": [], "translationDistractors": [],
     "ordersPending": false, "otherSentenceOrders": [["Marie,", "je", "suis."]], "otherTranslationOrders": [],
     "readsItself": false}
    """#, sentenceWords: ["Je", "suis", "Marie."])

private func spanishReply(_ id: String, sentence: String) -> String {
  let words = sentence.split(separator: " ").map(String.init)
  return language(
    id, kind: "reply", content: #"{"partner": "Taxi driver", "thread": [], "cue": "Answer."}"#,
    sentence: """
      {"id": "\(id)", "sentence": "\(sentence)", "translation": "-", "explanation": null,
       "audioUrl": null, "romanization": null, "distractors": [], "translationDistractors": [],
       "ordersPending": false, "otherSentenceOrders": [["Bien,", "gracias."]],
       "otherTranslationOrders": [], "readsItself": false}
      """, sentenceWords: words)
}

private func japaneseExercise(kind: String) -> String {
  language(
    "japanese", kind: kind, content: "{}",
    sentence: #"""
      {"id": "s", "sentence": "私は学生です。", "translation": "I am a student.", "explanation": null,
       "audioUrl": null, "romanization": null, "distractors": ["学", "生"],
       "translationDistractors": [], "ordersPending": false, "otherSentenceOrders": [], "otherTranslationOrders": [],
       "readsItself": false}
      """#, sentenceWords: ["私", "は", "学生", "です。"])
}

private let numericActivity = teaching(
  "numeric", kind: "activity",
  content: #"""
    {"template": "numberLine", "prompt": "Move it", "fields": {"start": 0},
     "check": {"kind": "numeric", "question": "Where?", "answer": 10, "explanation": "Ten.",
       "tolerance": {"kind": "relative", "value": 0.05}}}
    """#)

private let interactionActivity = teaching(
  "order", kind: "activity",
  content: #"""
    {"template": "processOrder", "prompt": "Order", "fields": {},
     "check": {"kind": "interaction", "explanation": "First a."}}
    """#)

private let challenge = teaching(
  "challenge", kind: "challenge",
  content: #"""
    {"title": "Launch", "setting": "Office", "mission": "Ship",
     "team": [{"id": "qa", "role": "Tester", "ai": false, "expertise": "Tests"}],
     "panels": [], "startNodeId": "n1",
     "nodes": [{"id": "n1", "prompt": "What now?", "messages": [], "choices": [
       {"id": "good", "text": "Ask", "next": "n2", "quality": "strong", "replies": [], "note": {"text": "Ready."},
        "timeJump": {"label": "A week later", "panel": {"metrics": [{"label": "Errors", "value": "0"}]}}},
       {"id": "bad", "text": "Guess", "next": "extra", "quality": "weak", "replies": [], "note": {"text": "Not ready."}}]},
       {"id": "extra", "prompt": "A bug.", "messages": [], "choices": [
       {"id": "fix", "text": "Fix", "next": "n2", "quality": "strong", "replies": [], "note": {"text": "Ready."}},
       {"id": "skip", "text": "Skip", "next": "n2", "quality": "weak", "replies": [], "note": {"text": "Risky."}}]},
       {"id": "n2", "prompt": "Ship?", "messages": [], "choices": [
       {"id": "send", "text": "Send", "next": "end", "quality": "strong", "replies": [], "note": {"text": "Done."}},
       {"id": "wait", "text": "Wait", "next": "end", "quality": "fair", "replies": [], "note": {"text": "Late.", "example": "Send"}}]}],
     "endings": [{"id": "end", "outcome": "Shipped."}]}
    """#)

final class LessonPlayerHelpTests: XCTestCase {
  func testIKnowThisPassingEveryCheckEndsTheLessonTestedOutWithoutTheMap() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try helpLesson(), hasMap: true)
    state.continueLesson()
    XCTAssertTrue(state.canKnowThis)

    state.knowThis()
    XCTAssertEqual(state.queue, ["check", "second"])
    XCTAssertEqual(state.quickCheckProgress?.current, 1)
    XCTAssertFalse(state.canGoBack)

    try answer(&state, right: true)
    state.continueLesson()
    try answer(&state, right: true)
    state.continueLesson()

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.testedOut, true)
  }

  func testAMissedQuickCheckGoesBackToTheLessonAndComesBackAtTheEnd() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try helpLesson())
    state.continueLesson()
    state.knowThis()
    try answer(&state, right: true)
    state.continueLesson()
    try answer(&state, right: false)
    XCTAssertEqual(state.queue.count, 2, "no retry during the quick check")
    state.continueLesson()

    XCTAssertNil(state.quickCheck)
    XCTAssertEqual(state.currentStep?.id, "explanation", "back where the learner was")
    XCTAssertEqual(state.queue, ["hook", "explanation", "explanation-2", "summary", "second"])

    state.continueLesson()
    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "second")
    XCTAssertEqual(state.phase, .playing, "to answer again")
    XCTAssertNil(state.currentAnswer)
  }

  func testExplainFirstBringsTheExplanationsBeforeTheQuestion() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(check(id: "check")), try step(explanation),
        try step(
          explanation.replacingOccurrences(
            of: "\"id\": \"explanation\"", with: "\"id\": \"explanation-2\"")),
        try step(summary),
      ])

    XCTAssertTrue(state.canExplainFirst)
    state.explainFirst()

    XCTAssertEqual(state.queue, ["explanation", "explanation-2", "check", "summary"])
    XCTAssertEqual(state.helped, ["check"])
    XCTAssertFalse(state.canExplainFirst)
  }

  func testTwoMissesInARowOnAnIdeaOfferTheExplanation() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: try helpLesson())
    state.continueLesson()
    state.continueLesson()
    state.continueLesson()
    try answer(&state, right: false)
    XCTAssertNil(state.struggleOffer, "one miss isn't struggling")
    state.continueLesson()
    state.continueLesson()
    try answer(&state, right: false)

    XCTAssertEqual(state.struggleOffer?.id, "explanation-2", "the last explanation before it")
  }

  func testSkippingWritingTodayLeavesTheWritingOutUntilTurnedBackOn() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(typedAnswer), try step(check(id: "check"))])
    XCTAssertTrue(state.canSkipWriting, "the menu offers it on an open written answer")

    state.skipWriting()
    XCTAssertFalse(state.canSkipWriting, "not on the check that follows")
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.notice, .writingSkipped)
    XCTAssertEqual(state.skippedWritingStepIds, ["typed"])

    state.restoreSkipped()
    XCTAssertEqual(state.currentStep?.id, "typed")
    XCTAssertEqual(state.skippedWritingStepIds, [])
    XCTAssertNil(state.notice)
  }

  func testAFirstMissKeepsTheSkipsLineAndItsWayBack() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(typedAnswer), try step(fillBlank)])
    state.skipWriting()
    let blank = try XCTUnwrap(state.currentStep)
    let built = LessonAnswer.fillBlank(userAnswers: ["est"])
    state.select(built, for: blank.id)
    state.resolve(
      blank.id, result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(built, step: blank))))

    XCTAssertTrue(state.isSelfCorrecting)
    XCTAssertEqual(state.notice, .writingSkipped, "the line over the question stays put")

    state.restoreSkipped()
    XCTAssertEqual(state.currentStep?.id, "typed", "Turn back on still works under Try again")
  }

  func testSkippingWritingInALessonOfOnlyWritingWaitsForFinish() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(typedAnswer)])

    state.skipWriting(opening: true)

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.status, .ready, "only a learner's Finish saves it")
  }

  func testCantTalkLeavesOutTheSpeakingNobodyCanListenToUntilTurnedBackOn() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(spokenStep("say")), try step(spokenStep("hear", listening: true)),
        try step(check(id: "check")), try step(spokenStep("later")),
      ])

    state.skipSpeaking(undoable: true) {
      $0.isUnanswerableAloud(canSpeak: false, cantListen: false)
    }
    XCTAssertEqual(state.currentStep?.id, "hear", "a screen with a listening version stays")
    XCTAssertEqual(state.queue, ["hear", "check"])
    XCTAssertEqual(state.notice, .speakingSkipped)
    XCTAssertEqual(state.unavailableStepIds, ["say", "later"])
    XCTAssertEqual(state.skippedWritingStepIds, [], "the server never hears of it")

    state.restoreSkipped()
    XCTAssertEqual(state.currentStep?.id, "say")
    XCTAssertEqual(state.queue, ["say", "hear", "check", "later"])
    XCTAssertEqual(state.unavailableStepIds, [])
    XCTAssertNil(state.notice)
  }

  func testCantListenToALeftOutSpeakingScreenLeavesItOutToo() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [try step(spokenStep("hear", listening: true)), try step(check(id: "check"))])

    state.skipSpeaking(undoable: true) {
      $0.isUnanswerableAloud(canSpeak: false, cantListen: false)
    }
    XCTAssertEqual(state.currentStep?.id, "hear")

    state.skipSpeaking(undoable: true) { $0.isUnanswerableAloud(canSpeak: false, cantListen: true) }
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.notice, .speakingSkipped)
  }

  func testTurnBackOnPutsBackBothSpeakingSkipsMadeOnTheSameScreen() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(spokenStep("hear", listening: true)), try step(spokenStep("say")),
        try step(check(id: "dictation")), try step(summary),
      ])

    state.skipSpeaking(undoable: true) {
      $0.isUnanswerableAloud(canSpeak: false, cantListen: false)
    }
    state.skipSteps(["dictation"])
    state.skipSpeaking(undoable: true) { $0.isUnanswerableAloud(canSpeak: false, cantListen: true) }
    XCTAssertEqual(state.queue, ["summary"])

    state.restoreSkipped()
    XCTAssertEqual(state.queue, ["hear", "say", "summary"], "what can't listen left out stays out")
    XCTAssertEqual(state.currentStep?.id, "hear")
    XCTAssertEqual(state.unavailableStepIds, ["dictation"])
  }

  func testTurnBackOnPutsBackWhatTheOpeningSkipLeftOutOnceTheRunPlacesTheLearner() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(check(id: "answered")), try step(spokenStep("say")), try step(check(id: "open")),
        try step(summary),
      ])
    state.skipSpeaking(undoable: true, opening: true) {
      $0.isUnanswerableAloud(canSpeak: false, cantListen: false)
    }

    state.startRun(runId: "run", answers: [runAnswer("answered", isCorrect: true)])
    XCTAssertEqual(state.currentStep?.id, "open")
    XCTAssertEqual(state.notice, .speakingSkipped)

    state.restoreSkipped()
    XCTAssertEqual(state.currentStep?.id, "say")
    XCTAssertEqual(state.queue, ["answered", "say", "open", "summary"])
    XCTAssertEqual(state.unavailableStepIds, [])
  }

  func testTurnBackOnPutsBackTheWritingLeftOutBeforeTheRunPlacesTheLearner() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(check(id: "answered")), try step(typedAnswer), try step(check(id: "open")),
        try step(summary),
      ])
    state.skipWriting(opening: true)

    state.startRun(runId: "run", answers: [runAnswer("answered", isCorrect: true)])
    XCTAssertEqual(state.currentStep?.id, "open")
    XCTAssertEqual(state.notice, .writingSkipped)

    state.restoreSkipped()
    XCTAssertEqual(state.currentStep?.id, "typed")
    XCTAssertEqual(state.skippedWritingStepIds, [])
  }

  func testASpokenMissTheServerTookBackCountsNeitherWayAndKeepsTheStreak() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(check(id: "one")), try step(check(id: "two")), try step(spokenStep("say")),
        try step(check(id: "three")),
      ])
    state.startRun(runId: "run", answers: [])
    try answer(&state, right: true)
    state.continueLesson()
    try answer(&state, right: true)
    state.continueLesson()
    state.resolve("say", result: spokenMiss(attemptId: "take"))
    XCTAssertEqual(state.firstVerdicts["say"], false)
    XCTAssertEqual(state.misses.map(\.stepId), ["say"])
    XCTAssertEqual(state.segments[2], .almost)

    state.dispute("say", attemptId: "other")
    XCTAssertEqual(state.firstVerdicts["say"], false, "another take's dispute changes nothing")

    state.continueLesson()
    state.dispute("say", attemptId: "take")
    XCTAssertNil(state.firstVerdicts["say"], "wherever the learner is when it lands")
    XCTAssertEqual(state.misses, [])
    XCTAssertEqual(state.results["say"]?.isDisputed, true)
    XCTAssertNil(state.countedVerdict("say"))
    XCTAssertEqual(state.segments[2], .done)
    XCTAssertEqual(state.queue, ["one", "two", "say", "three"], "never asked again")

    try answer(&state, right: true)
    XCTAssertEqual(state.hyperdriveStreak(for: "three"), 3, "the take broke no streak")
    XCTAssertEqual(state.correctCount, 3)
    XCTAssertEqual(state.answeredCount, 3)
  }

  func testASpokenMissThatCountedStaysAMiss() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [try step(check(id: "one")), try step(spokenStep("say")), try step(check(id: "two"))])
    state.startRun(runId: "run", answers: [])
    try answer(&state, right: true)
    state.continueLesson()
    state.resolve("say", result: spokenMiss(attemptId: "take"))
    state.continueLesson()
    try answer(&state, right: true)

    XCTAssertEqual(state.firstVerdicts, ["one": true, "say": false, "two": true])
    XCTAssertNil(state.hyperdriveStreak(for: "two"), "the miss broke the streak")
  }

  func testATakeDisputedInAnEarlierSittingStaysAnsweredAndCountsNeitherWay() throws {
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [
        try step(check(id: "one")), try step(check(id: "two")), try step(spokenStep("say")),
        try step(check(id: "three")),
      ])
    var disputed = spokenMiss(attemptId: "take")
    disputed.countNeitherWay()
    let earlier = Date(timeIntervalSinceNow: -60)

    state.startRun(
      runId: "run",
      answers: [
        runAnswer("one", isCorrect: true), runAnswer("two", isCorrect: true),
        LessonRunAnswer(stepId: "say", answeredAt: earlier, answer: nil, result: disputed),
      ])

    XCTAssertEqual(state.currentStep?.id, "three", "the sentence isn't asked again")
    XCTAssertEqual(state.firstVerdicts, ["one": true, "two": true])
    XCTAssertEqual(state.segments[2], .done)
    let result = try XCTUnwrap(state.results["say"])
    XCTAssertTrue(result.isDisputed)

    try answer(&state, right: true)
    XCTAssertEqual(state.hyperdriveStreak(for: "three"), 3, "the take broke no streak")
    XCTAssertEqual(state.answeredCount, 3)
  }

  private func spokenMiss(attemptId: String) -> LessonStepResult {
    var result = LessonStepResult(
      isCorrect: false, answerText: "Bonsoir", correctAnswer: "Bonjour",
      feedback: "We heard “Bonsoir”.")
    result.score = 0.5
    result.attemptId = attemptId
    return result
  }

  func testSkippingSpeakingInALessonOfOnlySpeakingWaitsForFinishAsItOpens() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(spokenStep("say"))])

    state.skipSpeaking(undoable: true, opening: true) {
      $0.isUnanswerableAloud(canSpeak: false, cantListen: false)
    }

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.status, .ready, "only a learner's Finish saves it")
  }

  func testIDontKnowYetOnTheOpeningGuessRevealsTheAnswerAndCountsNothing() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(guessHook), try step(check(id: "check"))])

    state.dontKnow("guess")

    XCTAssertEqual(state.phase, .feedback)
    XCTAssertFalse(state.revealsWithoutGuess, "Continue")
    XCTAssertNil(state.currentAnswer)
    XCTAssertEqual(state.currentResult?.correctAnswer, "Four")
    XCTAssertEqual(state.currentResult?.feedback, "A capybara, a heron, a fish and a plant.")
    XCTAssertEqual(state.firstVerdicts, [:])
    XCTAssertEqual(state.misses, [])

    state.continueLesson()
    XCTAssertEqual(state.currentStep?.id, "check")
  }

  func testIDontKnowYetShowsTheGoodAnswerWithoutAVerdict() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(typedAnswer)])

    state.dontKnow("typed")

    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.currentResult?.isSampleAnswer, true)
    XCTAssertEqual(state.currentResult?.correctAnswer, "Because.")
    XCTAssertEqual(state.firstVerdicts, [:])
    XCTAssertEqual(state.skippedWritingStepIds, ["typed"])
  }

  func testANumberQuestionIsNeverLeftOutAsWriting() throws {
    let numeric = typedAnswer.replacingOccurrences(
      of: "\"keyPoints\"", with: "\"acceptedAnswers\": [\"R$ 18\", \"18\"], \"keyPoints\"")

    let number = try step(numeric)
    XCTAssertFalse(number.isWriting)
    XCTAssertTrue(try step(typedAnswer).isWriting)

    var earlier = LessonPlayerState(
      lessonId: "lesson", steps: [try step(typedAnswer), try step(summary)])
    earlier.dontKnow("typed")
    earlier.continueLesson()
    var current = LessonPlayerState(lessonId: "lesson", steps: [number, try step(summary)])
    current.resume(from: [], place: earlier.place())
    XCTAssertEqual(current.currentStep?.id, "typed")
    XCTAssertNil(current.currentResult)
    XCTAssertTrue(current.skippedWritingStepIds.isEmpty)
  }

  func testLatePicturesReachTheScreensStillWaiting() throws {
    let pending = check(id: "check").replacingOccurrences(
      of: "\"imagePending\": false", with: "\"imagePending\": true")
    let drawn = check(id: "check").replacingOccurrences(
      of: "\"image\": null",
      with:
        #""image": {"id": "img", "url": "https://example.com/a.png", "alt": "A", "width": 4, "height": 3}"#
    )
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(pending)])

    XCTAssertTrue(try XCTUnwrap(state.steps["check"]).isWaitingForPicture(openedAt: .now))
    state.applyPictures(from: [try step(drawn)])

    XCTAssertEqual(state.steps["check"]?.image?.url, "https://example.com/a.png")
    XCTAssertEqual(state.steps["check"]?.imagePending, false)
  }

  private func answer(_ state: inout LessonPlayerState, right: Bool) throws {
    let step = try XCTUnwrap(state.currentStep)
    let optionId = right ? "right" : "wrong"
    state.select(.check(optionId: optionId), for: step.id)
    let grade = try XCTUnwrap(LessonGrading.grade(.check(optionId: optionId), step: step))
    state.resolve(step.id, result: LessonStepResult(grade))
  }

  private func helpLesson() throws -> [LessonStep] {
    [
      try step(textHook), try step(explanation), try step(check(id: "check")),
      try step(
        explanation.replacingOccurrences(
          of: "\"id\": \"explanation\"", with: "\"id\": \"explanation-2\"")),
      try step(check(id: "second")), try step(summary),
    ]
  }
}

final class LocalizedNumberTests: XCTestCase {
  func testReadsEitherDecimalSeparatorAndTheLocalesGrouping() {
    let english = Locale(identifier: "en_US")
    let portuguese = Locale(identifier: "pt_BR")
    let german = Locale(identifier: "de_DE")

    XCTAssertEqual(parseLocalizedNumber("0.17", locale: english), 0.17)
    XCTAssertEqual(parseLocalizedNumber("3,5", locale: english), 3.5)
    XCTAssertEqual(parseLocalizedNumber("1,000", locale: english), 1000)
    XCTAssertEqual(parseLocalizedNumber("1,234.5", locale: english), 1234.5)

    XCTAssertEqual(parseLocalizedNumber("0.17", locale: portuguese), 0.17)
    XCTAssertEqual(parseLocalizedNumber("0,17", locale: portuguese), 0.17)
    XCTAssertEqual(parseLocalizedNumber("1.000", locale: portuguese), 1000)
    XCTAssertEqual(parseLocalizedNumber("1.234,5", locale: portuguese), 1234.5)

    XCTAssertEqual(parseLocalizedNumber("0.17", locale: german), 0.17)
    XCTAssertEqual(parseLocalizedNumber(" \u{2212}2,5 ", locale: german), -2.5)
    XCTAssertEqual(parseLocalizedNumber("12\u{202F}345,5", locale: german), 12345.5)
  }

  /// Lessons follow the device's language, and its decimal pad types its region's separator.
  func testReadsANumberTypedTheLessonsWayOrTheKeyboardsWay() {
    let typed: [(device: String, text: String, number: Double)] = [
      ("en_US", "12.5", 12.5),
      ("en_US", "12,000", 12_000),
      ("en_BR", "12,5", 12.5),
      ("en_BR", "12,000", 12_000),
      ("en_BR", "1,234,567", 1_234_567),
      ("en_BR", "0,125", 0.125),
      ("en_BR", "1.234,5", 1234.5),
      ("pt_BR", "12,5", 12.5),
      ("pt_BR", "12.000", 12_000),
      ("pt_BR", "0.125", 0.125),
      ("pt_BR", "1,234.5", 1234.5),
      ("de_DE", "2,5", 2.5),
      ("de_DE", "0,125", 0.125),
      ("de_DE", "1.234,5", 1234.5),
      ("de_DE", "1,234.5", 1234.5),
    ]

    for (device, text, number) in typed {
      let lessons = formattingLocale(courseCatalogLanguage(preferredLocalizations: [device]))
      XCTAssertEqual(parseLocalizedNumber(text, locale: lessons), number, "\(device): \(text)")
    }
  }

  // Mirrors main's `localized-number.test.ts`.
  func testShowsFewerDecimalsAsNumbersGrowAndKeepsTinyValuesReadable() {
    XCTAssertEqual(
      [3869.68, -130.52, 5.25, 0.125, 0.000075, 0].map(fractionDigitsFor), [0, 1, 2, 3, 7, 3])

    let english = Locale(identifier: "en_US")
    XCTAssertEqual(
      ActivityNumberFormat.format(
        0.000075, digits: fractionDigitsFor(0.000075), locale: english),
      "0.000075")
    XCTAssertEqual(
      ActivityNumberFormat.format(
        1e-10, digits: fractionDigitsFor(1e-10), locale: Locale(identifier: "pt_BR")),
      "0,0000000001")
  }

  func testOnePrecisionKeepsAMissApartFromTheAnswer() {
    let english = Locale(identifier: "en_US")
    let absolute = ActivityCheck.Tolerance(kind: .absolute, value: 0.0001)
    let closer = exactFractionDigitsFor(expected: 0.125, tolerance: absolute, value: 0.1254)

    XCTAssertEqual(
      ActivityNumberFormat.format(
        0.1254, digits: closer, locale: english), "0.1254")
    XCTAssertEqual(
      ActivityNumberFormat.format(
        0.1254, digits: closer, locale: Locale(identifier: "pt_BR")),
      "0,1254")

    let cases: [(expected: Double, tolerance: ActivityCheck.Tolerance, value: Double)] = [
      (0.125, .init(kind: .relative, value: 0.0008), 0.1254),
      (0, .init(kind: .relative, value: 0.01), 0.0004),
      (52, .init(kind: .absolute, value: 0), 52.0004),
      (-0.125, absolute, -0.1254),
      (0.125, absolute, 0.1246),
    ]

    for (expected, tolerance, value) in cases {
      let digits = exactFractionDigitsFor(expected: expected, tolerance: tolerance, value: value)
      XCTAssertNotEqual(
        ActivityNumberFormat.format(
          value, digits: digits, locale: english),
        ActivityNumberFormat.format(
          expected, digits: digits, locale: english))
    }
  }

  func testAComputedValueShowsAtTheAnswersPrecisionNotItsFloatNoise() {
    let english = Locale(identifier: "en_US")
    let fine = ActivityCheck.Tolerance(kind: .absolute, value: 0.00001)

    XCTAssertEqual(
      ActivityNumberFormat.format(
        0.12543, digits: exactFractionDigitsFor(expected: 0.12543, tolerance: fine),
        locale: english), "0.12543")
    XCTAssertEqual(
      ActivityNumberFormat.format(
        0.12543 + .ulpOfOne,
        digits: exactFractionDigitsFor(
          expected: 0.12543, tolerance: fine, value: 0.12543 + .ulpOfOne), locale: english),
      "0.12543")

    let reading = exactFractionDigitsFor(
      expected: 72.5, tolerance: .init(kind: .absolute, value: 0.5), value: 72.475746)
    XCTAssertEqual(
      ActivityNumberFormat.format(
        72.475746, digits: reading, locale: Locale(identifier: "pt_BR")),
      "72,48")
    XCTAssertEqual(
      ActivityNumberFormat.format(
        -2.5, digits: 2, locale: english), "\u{2212}2.5")
  }

  func testAnythingButOnePlainNumberIsNoAnswer() {
    let english = Locale(identifier: "en_US")

    XCTAssertNil(parseLocalizedNumber("", locale: english))
    XCTAssertNil(parseLocalizedNumber("12 cm", locale: english))
    XCTAssertNil(parseLocalizedNumber("1,2,3", locale: english))
    XCTAssertNil(parseLocalizedNumber("1.2.3", locale: english))
    XCTAssertNil(parseLocalizedNumber("1.234,5,6", locale: english))
  }
}

@MainActor
final class LessonPlayerSavingTests: XCTestCase {
  func testTheServersVerdictOnADeviceGradedAnswerIsTheOneThatCounts() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(reading), try step(summary)])
    let step = try XCTUnwrap(state.currentStep)
    let grade = try XCTUnwrap(
      LessonGrading.grade(.reading(arrangedWords: ["Je", "suis", "Marie"]), step: step))
    state.resolve(step.id, result: LessonStepResult(grade, attemptId: "first"))
    XCTAssertEqual(state.firstVerdicts, [step.id: true])

    let server = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: "Je suis Marie.", feedback: nil)
    state.confirm(
      step.id, attemptId: "first", answer: .reading(arrangedWords: ["Je", "suis", "Marie"]),
      verdict: server)

    XCTAssertEqual(state.results[step.id]?.isCorrect, false)
    XCTAssertEqual(state.results[step.id]?.correctAnswer, "Je suis Marie.")
    XCTAssertEqual(state.firstVerdicts, [step.id: false], "the lesson counts the server's verdict")
  }

  func testAFirstTrySentBackToSelfCorrectThatTheServerCallsRightShowsAsRight() throws {
    var state = LessonPlayerState(lessonId: "lesson", steps: [try step(fillBlank)])
    let step = try XCTUnwrap(state.currentStep)
    let answer = LessonAnswer.fillBlank(userAnswers: ["est"])
    state.select(answer, for: step.id)
    let grade = try XCTUnwrap(LessonGrading.grade(answer, step: step))
    state.resolve(step.id, result: LessonStepResult(grade, attemptId: "first"))
    XCTAssertTrue(state.isSelfCorrecting)

    state.confirm(
      step.id, attemptId: "first", answer: answer,
      verdict: LessonStepResult(isCorrect: true, answerText: nil, correctAnswer: nil, feedback: nil)
    )

    XCTAssertEqual(state.firstVerdicts, [step.id: true])
    XCTAssertFalse(state.isSelfCorrecting)
    XCTAssertEqual(state.phase, .feedback)
    XCTAssertEqual(state.currentResult?.isCorrect, true)
  }

  func testAListeningTranslationWithoutSpacesIsOneWordAsInCore() {
    XCTAssertEqual(LessonGrading.segmentWords("Mexa-se!"), ["Mexa-se!"])
    XCTAssertEqual(LessonGrading.segmentWords("Je suis là !"), ["Je", "suis", "là!"])
  }

  func testAJapaneseListeningTranslationSplitsIntoPhrasesAsInCore() {
    let cases: [(String, [String])] = [
      ("私は学生です。", ["私は", "学生です。"]),
      ("毎朝コーヒーを飲みます。", ["毎朝", "コーヒーを", "飲みます。"]),
      ("この本はとても面白かったです。", ["この", "本はとても", "面白かったです。"]),
      ("彼は「はい」と言った。", ["彼は", "「はい」と", "言った。"]),
      ("私はiPhone 15を使います", ["私は", "iPhone", "15を", "使います"]),
      ("コーヒー・ケーキ3個", ["コーヒー・ケーキ", "3個"]),
      ("東京ﾊﾞｽに乗る", ["東京", "ﾊﾞｽに", "乗る"]),
      ("東京大学", ["東京大学"]),
      ("私は毎日写真を撮ります", ["私は", "毎日", "写真を", "撮ります"]),
      ("毎日勉強します。", ["毎日", "勉強します。"]),
      ("来週東京駅で会いましょう。", ["来週", "東京駅で", "会いましょう。"]),
      ("今日中に来週末の予定を決めます。", ["今日中に", "来週末の", "予定を", "決めます。"]),
      ("毎日新聞を読みます。", ["毎日新聞を", "読みます。"]),
      ("明日香村に行きます。", ["明日香村に", "行きます。"]),
      ("毎日曜日に泳ぎます。", ["毎日曜日に", "泳ぎます。"]),
      ("今日子さんに会います。", ["今日子さんに", "会います。"]),
      ("今日子供と出かけます。", ["今日", "子供と", "出かけます。"]),
      ("毎日、写真を撮ります。", ["毎日、", "写真を", "撮ります。"]),
      ("毎日Netflixを見ます。", ["毎日", "Netflixを", "見ます。"]),
      ("今日2時に会います。", ["今日", "2時に", "会います。"]),
    ]

    for (text, phrases) in cases {
      XCTAssertEqual(LessonGrading.segmentWords(text), phrases, text)
    }
  }

  func testANumberedPictureThatNeverCameLeavesItsQuestionOut() throws {
    let numbered = check(id: "numbered")
      .replacingOccurrences(
        of: "\"imagePending\": false",
        with: #""imagePending": true, "picture": {"alt": "A flower", "required": true}"#
      )
    let plain = check(id: "plain")
      .replacingOccurrences(
        of: "\"imagePending\": false",
        with: #""imagePending": true, "picture": {"alt": "A tulip", "required": false}"#)
    let openedAt = Date.now.addingTimeInterval(-10 * 60)
    var state = LessonPlayerState(
      lessonId: "lesson",
      steps: [try step(textHook), try step(numbered), try step(plain), try step(summary)])
    let question = try XCTUnwrap(state.steps["numbered"])

    XCTAssertTrue(question.isRequiredPictureDrawing(openedAt: .now), "the check waits for it")
    XCTAssertFalse(question.isRequiredPictureDrawing(openedAt: openedAt), "until its wait ends")
    XCTAssertFalse(
      try XCTUnwrap(state.steps["plain"]).isRequiredPictureDrawing(openedAt: .now),
      "any other picture still being drawn is optional")

    state.leaveOutLostPictures(openedAt: openedAt)
    XCTAssertEqual(state.queue, ["hook", "plain", "summary"])
    XCTAssertEqual(
      state.steps["plain"]?.imagePending, false, "a screen whose wait ended stops showing one")
  }
}

final class LessonTodayChoicesTests: XCTestCase {
  func testADayChoiceLastsTheLearnersOwnDay() throws {
    let saoPaulo = try XCTUnwrap(TimeZone(identifier: "America/Sao_Paulo"))
    let lateEvening = try XCTUnwrap(ISO8601DateFormatter().date(from: "2026-10-31T02:30:00Z"))

    XCTAssertEqual(LessonTodayChoices.day(of: lateEvening, in: saoPaulo), "2026-10-30")
  }
}

final class LessonMapTests: XCTestCase {
  func testMapsSavedBeforeLabelsAndNewOnesBothDecode() throws {
    let stored = try summary(
      #"{"shape": "hub", "ideas": [{"text": "Living things are made of cells."}]}"#)
    let nested = try summary(
      #"""
      {"shape": "nested", "ideas": [
        {"label": "Organism", "text": "One living thing, like a capybara."},
        {"label": "Population", "text": "Capybaras of one area at one time."}]}
      """#)

    XCTAssertEqual(stored.shape, .hub)
    XCTAssertEqual(stored.ideas.map(\.text), ["Living things are made of cells."])
    XCTAssertEqual(stored.ideas.map(\.label), [nil])
    XCTAssertEqual(nested.shape, .nested)
    XCTAssertEqual(nested.ideas.map(\.label), ["Organism", "Population"])
  }

  func testTheMapComesAfterTheMissedQuestionsAndBeforeTheSave() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(explanation), try step(check(id: "check"))],
      hasMap: true)
    state.continueLesson()
    try answer(&state, optionId: "wrong")
    state.continueLesson()

    XCTAssertEqual(state.currentStep?.id, "check", "the missed question comes back first")
    try answer(&state, optionId: "right")
    state.continueLesson()

    XCTAssertEqual(state.phase, .map)
    XCTAssertNil(state.completion, "nothing is saved yet")
    XCTAssertEqual(state.progress, 3 / 4, "the map is the last of four screens")
    XCTAssertEqual(
      state.segments, [.done, .wrong, .right, .current], "the map has its own segment")

    state.continueLesson()
    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.completion?.status, .saving)
    XCTAssertEqual(state.segments.last, .done)
  }

  func testPreviousFromTheMapShowsTheLastScreenWithItsResult() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(explanation), try step(check(id: "check"))],
      hasMap: true)
    state.continueLesson()
    try answer(&state, optionId: "right")
    state.continueLesson()
    XCTAssertEqual(state.phase, .map)

    XCTAssertTrue(state.canGoBack)
    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.phase, .feedback)

    state.continueLesson()
    XCTAssertEqual(state.phase, .map)
  }

  func testARunWithEveryScreenAnsweredOpensOnTheMapAndItsContinueSaves() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try step(explanation), try step(check(id: "check"))],
      hasMap: true)

    state.startRun(
      runId: "run", answers: [runAnswer("check", isCorrect: true)])
    XCTAssertEqual(state.phase, .map)

    state.goBack()
    XCTAssertEqual(state.currentStep?.id, "check")
    XCTAssertEqual(state.phase, .feedback, "answered in the earlier sitting")
    XCTAssertEqual(state.currentAnswer, .check(optionId: "right"))

    state.continueLesson()
    state.continueLesson()
    XCTAssertEqual(state.completion?.status, .saving)
  }

  private func answer(_ state: inout LessonPlayerState, optionId: String) throws {
    let step = try XCTUnwrap(state.currentStep)
    state.select(.check(optionId: optionId), for: step.id)
    let grade = try XCTUnwrap(LessonGrading.grade(.check(optionId: optionId), step: step))
    state.resolve(step.id, result: LessonStepResult(grade))
  }

  private func summary(_ json: String) throws -> LessonSummary {
    try JSONDecoder().decode(LessonSummary.self, from: Data(json.utf8))
  }
}

private func runAnswer(_ stepId: String, isCorrect: Bool) -> LessonRunAnswer {
  LessonRunAnswer(
    stepId: stepId, answeredAt: .now, answer: .check(optionId: isCorrect ? "right" : "wrong"),
    result: LessonStepResult(
      isCorrect: isCorrect, answerText: nil, correctAnswer: nil, feedback: nil))
}
