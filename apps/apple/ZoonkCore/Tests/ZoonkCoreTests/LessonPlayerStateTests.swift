import XCTest
import ZoonkWire

@testable import ZoonkCore

final class LessonPlayerStateTests: XCTestCase {
  func testExamplePartsRevealedBeforeAStartCountPastTheServers() {
    func place(shown: Int) -> LessonPlace {
      var place = LessonPlace(atMap: false, stepId: "example")
      place.examples = [.init(shown: shown, stepId: "example")]
      return place
    }

    XCTAssertEqual(
      place(shown: 1).adding([place(shown: 3)], order: ["example"]), place(shown: 3))
    XCTAssertEqual(
      place(shown: 3).adding([place(shown: 1)], order: ["example"]), place(shown: 3))

    var intro = place(shown: 1)
    intro.view = .bridge
    var exercise = place(shown: 1)
    exercise.view = .exercise
    XCTAssertEqual(intro.adding([exercise], order: ["example"]).view, .exercise)
  }

  /// A line of an earlier lesson, built from tiles.
  private func line(_ id: String) throws -> LessonStep {
    let json = """
      {"kind":"reading","position":0,"id":"\(id)","exercise":{"id":"\(id)","kind":"reading",
        "content":{},"word":null,"wordBankOptions":[],"sentenceWordOptions":[],
        "readingPromptWords":[],"fillBlankOptions":[],"translationOptions":[],
        "vocabularyOptions":[],"matchColumnsRightItems":[],
        "sentence":{"id":"s","sentence":"Is the rent per month?",
          "translation":"O aluguel é por mês?","explanation":null,"audioUrl":null,
          "romanization":null,"distractors":[],"translationDistractors":[],"ordersPending":false,
          "otherSentenceOrders":[],"otherTranslationOrders":[],"readsItself":false}}}
      """
    return try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
  }

  private func opened() throws -> LessonPlayerState {
    LessonPlayerState(
      lessonId: "lesson", steps: [try line("own"), try line("last")], openers: [try line("due")])
  }

  private func answered(_ id: String) -> LessonRunAnswer {
    LessonRunAnswer(
      stepId: id, answeredAt: .now, answer: .reading(arrangedWords: ["Is"]),
      result: LessonStepResult(isCorrect: true, answerText: nil, correctAnswer: nil, feedback: nil),
      isCorrect: true)
  }

  func testAnOpenerPlaysFirstAndCountsForNothing() throws {
    var state = try opened()
    let miss = LessonStepResult(
      isCorrect: false, answerText: nil, correctAnswer: nil, feedback: nil)
    XCTAssertEqual(state.segments, [.current, .ahead, .ahead])

    // Its miss gets the same second try as any line built from tiles.
    state.select(.reading(arrangedWords: ["Is"]), for: "due")
    state.resolve("due", result: miss)
    XCTAssertTrue(state.isSelfCorrecting)
    state.resolve("due", result: miss)
    XCTAssertNil(state.place())
    XCTAssertTrue(state.misses.isEmpty)
    state.continueLesson()

    for id in ["own", "last"] {
      XCTAssertEqual(state.currentStep?.id, id)
      XCTAssertNotNil(state.place())
      state.resolve(id, result: answered(id).result)
      state.continueLesson()
    }

    XCTAssertEqual(state.phase, .completed)
    XCTAssertEqual(state.segments, [.wrong, .right, .right])
    XCTAssertEqual(state.score.correct, 2)
    XCTAssertEqual(state.score.answered, 2)
  }

  func testOpenersNeverBuildTheStreak() throws {
    var state = LessonPlayerState(
      lessonId: "lesson", steps: [try line("own")],
      openers: [try line("one"), try line("two"), try line("three")])

    for id in ["one", "two", "three", "own"] {
      state.resolve(id, result: answered(id).result)
      XCTAssertNil(state.hyperdriveStreak(for: id))
      state.continueLesson()
    }
  }

  func testALessonUnderWayGoesOnFromItsOwnScreens() throws {
    let place = LessonPlace(atMap: false, stepId: "last")
    for (answers, place, screen) in [([answered("own")], nil, "last"), ([], place, "own")] {
      var state = try opened()
      state.startRun(runId: "run", answers: answers, place: place)
      XCTAssertEqual(state.queue, ["own", "last"])
      XCTAssertEqual(state.currentStep?.id, screen)
    }

    // Only an opener was answered, and its answer is still on this device.
    var state = try opened()
    state.startRun(runId: "run", answers: [], held: [answered("due")])
    XCTAssertEqual(state.queue, ["due", "own", "last"])
    XCTAssertEqual(state.currentStep?.id, "own")

    // The learner was already playing when the run came.
    state = try opened()
    state.startRun(runId: "run", answers: [answered("own")], keepsScreen: true)
    XCTAssertEqual(state.currentStep?.id, "due")
  }

  func testALineBuiltFromMemoryIsAskedByItsMeaningWithNothingToTap() throws {
    guard case .language(let exercise, _) = try line("due").content else {
      return XCTFail("Expected a language screen")
    }
    let memory = try JSONDecoder().decode(
      SpokenAnswerContent.FromMemory.self, from: Data(#"{"tiles":[]}"#.utf8))

    let prompt = exercise.building(memory).readingPromptWords
    XCTAssertEqual(prompt.map(\.word), ["O aluguel é por mês?"])
    XCTAssertEqual(prompt.map(\.translation), [nil])
  }

  /// A tune to hear and one question about it.
  private func tuneSteps() throws -> [LessonStep] {
    let json = """
      [{"kind":"activity","position":0,"id":"tool","content":{"template":"notationPlayer",
        "prompt":"Listen","fields":{},"check":{"kind":"choice","question":"How do they move?",
        "options":[{"id":"a","text":"By steps","isCorrect":true,"reason":"Yes"},
          {"id":"b","text":"By leaps","isCorrect":false,"reason":"A leap skips notes."}]},
        "practice":{"bridge":{"title":"A tune","text":"Hear it"},"hints":[{"text":"A"},{"text":"B"}]}}}]
      """
    return try JSONDecoder().decode([LessonStep].self, from: Data(json.utf8))
  }

  func testATryOnAToolStaysAndNeverCounts() throws {
    let step = try XCTUnwrap(tuneSteps().first)
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    XCTAssertEqual(state.segments, [.current, .ahead], "heard first, and no part for the result")
    state.continueLesson()

    let leaps = ActivityAnswer.choice(optionId: "b")
    state.select(.activity(leaps), for: "tool")
    let miss = try XCTUnwrap(
      LessonGrading.grade(.activity(leaps), step: step, locale: .current))
    state.missTry(LessonStepResult(miss))
    XCTAssertEqual(step.handsOn?.missLine(leaps), "A leap skips notes.")
    XCTAssertEqual(state.phase, .playing)
    XCTAssertTrue(state.firstVerdicts.isEmpty)
    XCTAssertEqual(state.queue, ["tool"])

    let steps = ActivityAnswer.choice(optionId: "a")
    state.select(.activity(steps), for: "tool")
    XCTAssertNil(state.missedTry, "the next touch clears it")
  }

  func testAWrongTouchNeverComesBackAsAPickedAnswer() throws {
    let steps = try tuneSteps()
    var state = LessonPlayerState(lessonId: "lesson", steps: steps)
    state.continueLesson()
    state.select(.activity(.choice(optionId: "b")), for: "tool")
    let place = try JSONEncoder().encode(XCTUnwrap(state.place()))

    var reopened = LessonPlayerState(lessonId: "lesson", steps: steps)
    reopened.resume(from: [], place: try JSONDecoder().decode(LessonPlace.self, from: place))
    XCTAssertEqual(reopened.practiceView, .exercise)
    XCTAssertNil(reopened.currentAnswer)
  }

  /// A lesson that already ran the program for the learner opens the try on the work, and offers
  /// nothing to read again before it's made.
  func testATryOpensOnTheWorkOnceTheLessonShowedItsTool() throws {
    func lesson(_ shown: String, _ template: String) throws -> LessonPlayerState {
      let json = """
        [{"kind":"explanation","position":0,"id":"shown","content":{"title":"It runs","text":"Look.",
          "drawn":{"kind":"tool","text":"Look.","word":"it said Hi","after":"It ran."\(shown)}},
         {"kind":"activity","position":1,"id":"try","content":{"template":"\(template)",
          "prompt":"Your turn","fields":{"starterCode":""},"check":{"kind":"interaction","explanation":"Why"},
          "practice":{"bridge":{"title":"Now","text":"The shop opened."},"hints":[{"text":"A"},{"text":"B"}]}}}]
        """
      let steps = try JSONDecoder().decode([LessonStep].self, from: Data(json.utf8))
      var state = LessonPlayerState(lessonId: "lesson", steps: steps.map { $0.drawable(on: nil) })
      XCTAssertNotNil(state.currentStep?.shownTool, "a tool needs no drawing")
      state.continueLesson()
      return state
    }

    let program = try lesson(#"},"explore":{"template":"codeRunner","fields":{}}"#, "codeRunner")
    XCTAssertEqual(program.practiceView, .exercise)
    XCTAssertEqual(program.segments, [.done, .current])
    XCTAssertEqual(
      program.currentStep?.handsOn?.problem(in: program.steps.values), "The shop opened.")
    XCTAssertNil(program.recap)

    let rhythm = try lesson(
      #","rhythm":{"pattern":"x..x","stepsPerBeat":4,"tempo":90}}"#, "rhythmTapper")
    XCTAssertEqual(rhythm.practiceView, .bridge, "each rhythm is a new one to hear")
  }

  func testWritingRestoresUnfinishedWorkAndCompletesWithoutAMissOrRetry() throws {
    let json = """
      [{"kind":"activity","position":0,"id":"old","content":{"template":"codeRunner",
        "prompt":"Run","fields":{},"check":{"kind":"interaction","explanation":"Output"}}},
       {"kind":"activity","position":1,"id":"new","content":{"template":"shortWriting",
        "prompt":"Write","fields":{"situation":"A friend waits for you.","parts":[
          {"id":"late","label":"Say you're late","sample":"I'm running late."},
          {"id":"when","label":"Say when","sample":"I'll be there at six."}]},"check":{"kind":"explore","explanation":"Both"},
        "practice":{"bridge":{"title":"Try","text":"Message"},"hints":[{"text":"A"},{"text":"B"}]}}},
       {"kind":"activity","position":2,"id":"future","content":{"template":"codeRunner",
        "prompt":"Run","fields":{},"check":{"kind":"future","explanation":"Output"}}}]
      """
    let steps = try JSONDecoder().decode([LessonStep].self, from: Data(json.utf8))
    XCTAssertEqual(steps.map(\.kind), [.activity, .activity, .unsupported])
    XCTAssertEqual(steps.map(\.id), ["old", "new", "future"])
    var state = LessonPlayerState(lessonId: "lesson", steps: [steps[1]])
    XCTAssertEqual(state.segments, [.current])
    XCTAssertEqual(state.practiceView, .exercise, "nothing to watch, so the work comes first")
    state.nextHint()
    state.editPractice(work: ["state": "partial"])
    let place = try XCTUnwrap(state.place())
    XCTAssertEqual(place.draft?.revision, 2)
    var restored = LessonPlayerState(lessonId: "lesson", steps: [steps[1]])
    restored.resume(
      from: [], place: try JSONDecoder().decode(LessonPlace.self, from: JSONEncoder().encode(place))
    )
    XCTAssertEqual(restored.segments, [.current])
    XCTAssertTrue(restored.helped.contains("new"))
    XCTAssertEqual(restored.drafts["new"]?.work["state"], "partial")
    for pairs in [
      ["late": "Late, sorry"], ["late": "Late, sorry", "when": ""],
      ["late": "Late, sorry", "when": "A friend waits for you."],
    ] {
      XCTAssertNil(
        LessonGrading.grade(.activity(.assignment(pairs)), step: steps[1], locale: .current))
    }
    let answer = LessonAnswer.activity(
      .assignment(["late": "Late, sorry", "when": "See you at six"]))
    restored.select(answer, for: "new")
    let grade = try XCTUnwrap(LessonGrading.grade(answer, step: steps[1], locale: .current))
    let result = LessonStepResult(grade)
    XCTAssertFalse(result.checked)
    restored.resolve("new", result: result, counts: false)
    XCTAssertNil(restored.place()?.draft)
    XCTAssertEqual(restored.segments, [.done])
    state.startRun(
      runId: "a",
      answers: [LessonRunAnswer(stepId: "new", answeredAt: .now, answer: answer, result: result)],
      place: place)
    XCTAssertEqual(state.practiceView, .debrief)
    XCTAssertTrue(state.firstVerdicts.isEmpty)
    XCTAssertEqual(state.queue, ["new"])
    XCTAssertNil(state.place()?.draft)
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

  func testALineToSayIsHeardOnlyWhileItsShown() throws {
    let sound = URL(string: "https://example.test/hello.mp3")
    let shown = try step(spokenStep)
    let memory = try step(
      spokenStep.replacingOccurrences(
        of: #""kind": "spokenAnswer","#,
        with: #""kind": "spokenAnswer", "fromMemory": {"tiles": []},"#))

    XCTAssertEqual(shown.lineAudio(spokenMode: .speak, isShown: false), sound)
    XCTAssertNil(memory.lineAudio(spokenMode: .speak, isShown: false))
    XCTAssertEqual(memory.lineAudio(spokenMode: .speak, isShown: true), sound)
    XCTAssertNil(shown.lineAudio(spokenMode: .listen, isShown: true))
  }

  func testSkippingAReplayShowsTheSampleInTheLanguageBeingAskedFor() throws {
    let spoken = try step(spokenStep)
    let mode = spoken.spokenAnswerMode(
      canSpeak: false, cantTalk: false, cantListen: false, answer: nil, heard: nil)
    XCTAssertTrue(spoken.hasWordBank(answer: nil, spokenMode: mode))
    XCTAssertEqual(spoken.spokenSampleAnswer(mode: mode), "Hello there!")
    XCTAssertEqual(spoken.spokenSampleAnswer(mode: .speak), "Bonjour")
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
    XCTAssertEqual(
      state.sentReplies(in: second),
      ["Está bien, gracias.": SentReply(text: "Bien, gracias.", romanization: nil)])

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

    XCTAssertEqual(
      state.sentReplies(in: second),
      ["Solo andata, grazie.": SentReply(text: "grazie solo andata", romanization: nil)])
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
        typed, expected: 11.88, tolerance: .init(kind: .absolute, value: 0.1))
    }
    let share = { (typed: Double) in
      LessonGrading.isNumericAnswerRight(
        typed, expected: 0.38, tolerance: .init(kind: .absolute, value: 0.001))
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
    let current = try numeric(0.5, 0, #"{"places": 1, "value": 0.5}"#)
    for resistance in [11.0, 12.0, 13.0, 14.0] {
      let grade = LessonGrading.grade(
        .activity(.controls(["R": resistance])), step: current, locale: Locale(identifier: "en"),
        controlValue: 6 / resistance)
      XCTAssertEqual(grade?.isCorrect, resistance != 14)
      XCTAssertEqual(grade?.answerText, resistance == 14 ? "0.4" : "0.5")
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

  func testInteractionActivityIsGradedByItsRendererOrTheServer() throws {
    let step = try step(interactionActivity)
    let answer = LessonAnswer.activity(
      ActivityAnswer(value: .object(["kind": .string("order"), "ids": .array([.string("b")])])))

    XCTAssertNil(LessonGrading.grade(answer, step: step))
    XCTAssertEqual(
      LessonGrading.grade(answer, step: step, gradeActivity: { _, _ in true })?.isCorrect, true)
  }
}

private func step(_ json: String) throws -> LessonStep {
  try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
}

private func teaching(
  _ id: String, kind: String, roundedAnswer: String? = nil, content: String
) -> String {
  let rounded = roundedAnswer.map { #""roundedAnswer": \#($0), "# } ?? ""
  return """
    {"id": "\(id)", "position": 0, "skillId": null, "citation": null, "image": null,
     "imagePending": false, "kind": "\(kind)", \(rounded)"content": \(content)}
    """
}

private let textHook = teaching(
  "hook", kind: "hook", content: #"{"variant": "text", "text": "Why?"}"#)

private func check(id: String) -> String {
  teaching(
    id, kind: "check",
    content: #"""
      {"question": "Capital of France?", "basis": null, "options": [
        {"id": "right", "isCorrect": true, "reason": "It is.", "text": "Paris"},
        {"id": "wrong", "isCorrect": false, "reason": "That's Lyon.", "text": "Lyon"}]}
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

private let spokenStep = """
  {"id": "say", "position": 0, "skillId": null, "citation": null, "image": null,
   "imagePending": false, "kind": "spokenAnswer", "content": {"language": "fr",
     "prompt": "Say hello.", "targetText": "Bonjour", "romanization": null,
     "translation": null}, "listening": {"id": "listen", "position": 0, "kind": "listening", "content": {},
    "sentence": {"id": "s", "sentence": "Bonjour !", "translation": "Hello there!",
      "audioUrl": "https://example.test/hello.mp3", "distractors": [], "translationDistractors": [],
      "ordersPending": false, "otherSentenceOrders": [], "otherTranslationOrders": [], "readsItself": false},
    "word": null, "wordBankOptions": [{"word":"Hello"}, {"word":"Hello"}, {"word":"there!"}], "sentenceWordOptions": [],
    "readingPromptWords": [], "fillBlankOptions": [], "translationOptions": [],
    "vocabularyOptions": [], "matchColumnsRightItems": []}}
  """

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
    {"template": "formulaModel", "prompt": "Move it", "fields": {},
     "check": {"kind": "numeric", "question": "Where?", "answer": 10, "explanation": "Ten.",
       "tolerance": {"kind": "relative", "value": 0.05}}}
    """#)

private let interactionActivity = teaching(
  "order", kind: "activity",
  content: #"""
    {"template": "processOrder", "prompt": "Order", "fields": {},
     "check": {"kind": "interaction", "explanation": "First a."}}
    """#)

final class LessonPlayerHelpTests: XCTestCase {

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
