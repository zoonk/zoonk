import XCTest

@testable import Zoonk

/// On the fixtures main's player browser tests play (`@zoonk/testing/fixtures/activity-contents`),
/// each renderer's grade must agree with core's `checkActivityAnswer`.
final class ActivityRenderersTests: XCTestCase {
  func testTypedLengthDoesNotRequireMovingTheGuide() throws {
    let json = """
      {"id":"cell","position":0,"kind":"activity","content":{"template":"formulaModel","prompt":"Measure the cell",
      "practice":{"bridge":{"title":"Length","text":"Measure"},"hints":[{"text":"Look"}]},
      "fields":{"outputs":[{"formula":"length * guide","id":"reading","label":"Length"}],
      "events":[{"name":"guide","label":"Guide"}],
      "variables":[{"control":"answer","initial":0,"label":"Length","max":30,"min":0,"name":"length","step":1}]},
      "check":{"answer":20,"kind":"numeric","explanation":"20 microns",
      "inputs":[{"name":"length","value":20},{"name":"guide","value":1}],"output":"reading","question":"Length?",
      "tolerance":{"kind":"absolute","value":0}}}}
      """
    let step = try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
    let answer = LessonAnswer.activity(.controls(["length": 20, "guide": 0]))
    XCTAssertEqual(LessonGrading.grade(answer, step: step)?.isCorrect, true)
  }

  func testTargetGradesTheLearnersControlsAndKeepsTheGradedRetrySeparate() throws {
    let step = try lampPractice()
    let miss = LessonAnswer.activity(.controls(["R": 20]))
    let hit = LessonAnswer.activity(.controls(["R": 12]))
    let grade = try XCTUnwrap(LessonGrading.grade(miss, step: step))
    XCTAssertFalse(grade.isCorrect)
    XCTAssertEqual(LessonGrading.grade(hit, step: step)?.isCorrect, true)
    let reveal = try XCTUnwrap(LessonGrading.grade(.activity(.solution), step: step))
    XCTAssertFalse(LessonStepResult(reveal).checked)
    let first = LessonRunAnswer(
      stepId: step.id, answeredAt: .now, answer: miss, result: LessonStepResult(grade))
    var lesson = LessonPlayerState(lessonId: "lesson", steps: [step])
    lesson.resume(from: [first])
    XCTAssertEqual(lesson.practiceView, .debrief)
    lesson.continueLesson()
    XCTAssertEqual(lesson.practiceView, .exercise)
    lesson.select(hit, for: step.id)
    let place = try XCTUnwrap(lesson.place())
    XCTAssertEqual(place.round, 1)
    var returned = LessonPlayerState(lessonId: "lesson", steps: [step])
    returned.resume(from: [first], place: place)
    XCTAssertEqual(returned.currentAnswer, hit)
    XCTAssertEqual(returned.practiceView, .exercise)
    returned.goBack()
    XCTAssertEqual(returned.showingAttemptInView().currentAnswer, miss)
    returned.repeatPractice(round: -1)
    XCTAssertNil(returned.place())
    XCTAssertNil(returned.showingAttemptInView().currentAnswer)
  }

  func testUnfinishedVoluntaryRetryReopensWithoutChangingTheFirstResult() throws {
    let step = try lampPractice()
    let miss = LessonAnswer.activity(.controls(["R": 20]))
    let hit = LessonAnswer.activity(.controls(["R": 12]))
    let first = LessonRunAnswer(
      stepId: step.id, answeredAt: .now, answer: miss,
      result: LessonStepResult(try XCTUnwrap(LessonGrading.grade(miss, step: step))))
    var lesson = LessonPlayerState(lessonId: "lesson", steps: [step])
    lesson.resume(from: [first])
    let prior = lesson.place()
    lesson.repeatPractice(round: -1)
    lesson.select(hit, for: step.id)
    lesson.editPractice(work: ["state": "changed"])
    var reopened = LessonPlayerState(lessonId: "lesson", steps: [step])
    reopened.resume(from: [first], place: lesson.place(after: prior))
    XCTAssertEqual(reopened.currentAnswer, miss)
    reopened.repeatPractice(round: -1)
    XCTAssertEqual(reopened.currentAnswer, hit)
    XCTAssertEqual(reopened.drafts[step.id]?.work["state"], "changed")
  }

  @MainActor
  func testPartialSortSurvivesReopeningOnAnotherClientWithUndoAndNoAnswer() throws {
    let state = ActivityWork(
      template: "categorize", fields: ["state": #"{"placements":{"tea":"hot"},"history":["tea"]}"#])
    var sorting: CategorizeSorting = try XCTUnwrap(state.value("sorting"))
    sorting.sort("ice", into: "cold")
    state.set(sorting, for: "sorting")
    let draft = try XCTUnwrap(PracticeDraft(answer: nil, revision: 2, shown: 1, work: state.fields))
    let bytes = try JSONEncoder().encode(draft)
    XCTAssertTrue(String(decoding: bytes, as: UTF8.self).contains(#""answer":null"#))
    let restored = try JSONDecoder().decode(PracticeDraft.self, from: bytes)
    let other = ActivityWork(template: "categorize", fields: restored.work)
    var resumed: CategorizeSorting = try XCTUnwrap(other.value("sorting"))
    XCTAssertEqual(resumed.undo(), "ice")
    XCTAssertEqual(resumed.placements, ["tea": "hot"])
    XCTAssertNil(
      PracticeDraft(
        answer: nil, revision: 3, shown: 0, work: ["query": String(repeating: "é", count: 25000)]))
  }

  func testReadsWrittenMathWithoutChangingCodeStyleExpressions() throws {
    let cases: [(String, [String: Double], Double)] = [
      ("5(p + 2)", ["p": 3], 25),
      ("5 (p + 2)", ["p": 3], 25),
      ("5p + 10", ["p": 3], 25),
      ("5×(p+2)", ["p": 3], 25),
      ("5·(p+2)", ["p": 3], 25),
      ("5⋅(p+2)", ["p": 3], 25),
      ("10 ÷ 4 − 1", [:], 1.5),
      ("p(p + 2)", ["p": 3], 15),
      ("(p + 2)(p - 1)", ["p": 3], 10),
      ("(p + 2)p", ["p": 3], 15),
      ("2lw", ["l": 3, "w": 4], 24),
      ("2x^2y", ["x": 3, "y": 2], 36),
      ("3x²", ["x": 2], 12),
      ("x³", ["x": 2], 8),
      ("πr²", ["r": 1], .pi),
      ("2 pi r", ["r": 1], 2 * .pi),
      ("a1*(1+b1)", ["A1": 100, "B1": 0.2], 120),
      ("5*(p+2)", ["p": 3], 25),
      ("sqrt(p + 6)", ["p": 3], 3),
      ("pq", ["pq": 2, "p": 1, "q": 2], 2),
      ("ab", ["a": 1, "ab": 5, "b": 2], 5),
    ]

    for (source, variables, expected) in cases {
      let expression = try ActivityExpression.parse(source, writtenNames: Array(variables.keys))
      let value = try XCTUnwrap(expression.evaluate(variables: variables), source)
      XCTAssertEqual(value, expected, accuracy: 1e-12, source)
    }

    for source in ["5 3", "(p + 2)3", "sin p"] {
      XCTAssertThrowsError(try ActivityExpression.parse(source, writtenNames: ["p"]), source)
    }

    for source in ["2020 (3 + 4)", "5×2", "5p"] {
      XCTAssertNil(ActivityExpression.evaluate(source, variables: ["p": 3]), source)
    }

    let ambiguous = try ActivityExpression.parse("abc", writtenNames: ["a", "ab", "bc", "c"])
    XCTAssertEqual(ambiguous.names, ["abc"])
    let exactCase = try ActivityExpression.parse("a1", writtenNames: ["A1", "a1"])
    XCTAssertEqual(exactCase.names, ["a1"])
    let sameLetters = try ActivityExpression.parse("ab", writtenNames: ["AB", "Ab"])
    XCTAssertEqual(sameLetters.names, ["ab"])
    let many = String(repeating: "a", count: 250)
    XCTAssertEqual(try ActivityExpression.parse(many, writtenNames: ["a", "aa"]).names, [many])
  }

  func testEvaluatesCoreExpressions() {
    XCTAssertEqual(ActivityExpression.evaluate("1000000 / 86400")!, 11.574, accuracy: 0.001)
    XCTAssertEqual(ActivityExpression.evaluate("2 ^ 3 ^ 2"), 512)
    XCTAssertEqual(ActivityExpression.evaluate("-2 ^ 2"), -4)
    XCTAssertEqual(ActivityExpression.evaluate("round(2.5)"), 3)
    XCTAssertEqual(ActivityExpression.evaluate("round(-2.5)"), -2, "halves round up, as Math.round")
    XCTAssertEqual(ActivityExpression.evaluate("round(3.14159, 2)"), 3.14)
    XCTAssertEqual(
      ActivityExpression.evaluate("sqrt(16) + abs(-2) * pi")!, 4 + 2 * .pi, accuracy: 1e-12)
    XCTAssertEqual(ActivityExpression.evaluate("x * 2", variables: ["x": 3]), 6)
    XCTAssertEqual(ActivityExpression.evaluate("sin(pi)"), 0)
    XCTAssertEqual(ActivityExpression.evaluate("-sin(pi)")?.sign, .plus, "Never −0")
    XCTAssertEqual(ActivityExpression.evaluate("sin(pi) / -2")?.sign, .plus)
    XCTAssertEqual(ActivityExpression.evaluate("(0.1 + 0.2) - 0.3"), 0)
    XCTAssertEqual(ActivityExpression.evaluate("1000000000001 - 1000000000000"), 1)
    XCTAssertEqual(ActivityExpression.evaluate("sin(1e16)^2 + cos(1e16)^2")!, 1, accuracy: 1e-12)
    XCTAssertNil(ActivityExpression.evaluate("1e308 * 10 - 1"), "Overflow fails, as in core")
    XCTAssertNil(ActivityExpression.evaluate("1e999 - 1"))
    XCTAssertNil(ActivityExpression.evaluate("x - 1", variables: ["x": .infinity]))
    XCTAssertEqual(ActivityExpression.evaluate("((0.1 + 0.2) - 0.3) * 1000"), 0)
    XCTAssertEqual(
      ActivityExpression.evaluate(
        "(1 / sqrt(1 - (v / c)^2) - 1) * m * c^2", variables: ["c": 3e8, "m": 1, "v": 20]),
      199.84014443252818, "A later step makes the small difference large")
    XCTAssertEqual(
      ActivityExpression.evaluate(
        "speed^2 * sin(rad(2 * angle)) / 9.81", variables: ["angle": 90, "speed": 20]), 0)
    XCTAssertEqual(ActivityExpression.evaluate("1 + 1e-10 - 1"), 1.000000082740371e-10)
    XCTAssertNil(ActivityExpression.evaluate("1 / 0"))
    XCTAssertNil(ActivityExpression.evaluate("sqrt 4"))
    XCTAssertNil(ActivityExpression.evaluate("y + 1"))
    XCTAssertNil(ActivityExpression.evaluate("alert(1)"))
    XCTAssertNil(ActivityExpression.evaluate("(1 + 2"))
  }

  func testWrittenNumbersKeepDeclaredExponentLetters() throws {
    let written = try ActivityExpression.parse("2E+3", writtenNames: ["E"])
    XCTAssertEqual(written.evaluate(variables: ["E": 4]), 11)

    let scientific = try ActivityExpression.parse("2e3", writtenNames: ["p"])
    XCTAssertEqual(scientific.evaluate(variables: ["p": 1]), 2_000)
    XCTAssertEqual(ActivityExpression.evaluate("2E+3", variables: ["E": 4]), 2_000)

    let lowercase = try ActivityExpression.parse("2e+3", writtenNames: ["e"])
    XCTAssertEqual(lowercase.evaluate(variables: ["e": 4]), 2 * M_E + 3)
  }

  func testWrittenSuperscriptDigitsMakeOneExponent() throws {
    let cases: [(String, Double)] = [("p²³", 8_388_608), ("p⁴", 16), ("p⁰¹", 2)]

    for (source, expected) in cases {
      let written = try ActivityExpression.parse(source, writtenNames: ["p"])
      XCTAssertEqual(written.evaluate(variables: ["p": 2]), expected, source)
      XCTAssertThrowsError(try ActivityExpression.parse(source), source)
    }
  }

  func testReadoutsWriteNumbersInTheLessonsLanguageNotTheDevicesRegion() {
    let lessons = formattingLocale(currentCourseCatalogLanguage())

    XCTAssertEqual(ActivityNumberFormat.format(12_000), 12_000.formatted(.number.locale(lessons)))
    XCTAssertEqual(ActivityNumberFormat.format(2.5), 2.5.formatted(.number.locale(lessons)))
    XCTAssertEqual(
      PracticeAnswerText.text(
        for: .number(12_000.5), question: makeQuestion("a"), labels: .trueFalse)?.said,
      12_000.5.formatted(.number.locale(lessons)))
  }

  func testMoneyLeadsWhereTheLanguageWritesItFirst() {
    XCTAssertTrue(ActivityNumberFormat.unitLeads("R$", locale: Locale(identifier: "pt_BR")))
    XCTAssertTrue(ActivityNumberFormat.unitLeads("$", locale: Locale(identifier: "en_US")))
    XCTAssertFalse(ActivityNumberFormat.unitLeads("€", locale: Locale(identifier: "de_DE")))
    XCTAssertFalse(ActivityNumberFormat.unitLeads("km", locale: Locale(identifier: "en_US")))
  }

  private let categorizeJSON = #"""
    {"template":"categorize","prompt":"Sort each change.","check":{"kind":"interaction","explanation":"Here is why."},
     "fields":{"groups":[{"id":"chemical","label":"New substance","rule":"Something new forms."},
                         {"id":"physical","label":"Same substance","rule":"Only the form changes."}],
               "items":[{"groupId":"chemical","id":"i1","text":"Burning wood","why":"Ash and gas form."},
                        {"groupId":"physical","id":"i2","text":"Melting ice","why":"It is still water."},
                        {"groupId":"chemical","id":"i3","text":"Rusting iron","why":"Iron oxide forms."}]}}
    """#

  func testCategorizeLeavesTheKeyOnTheServer() throws {
    let content = try content(categorizeJSON)
    let fields = try content.fields(as: CategorizeFields.self)
    let placements = ["i1": "chemical", "i2": "physical", "i3": "chemical"]

    let answer = try XCTUnwrap(CategorizePlacements.answer(fields.shuffledItems, placements))
    XCTAssertNil(ActivityRenderer.categorize.grade)
    XCTAssertEqual(answer.pairs, placements)
    XCTAssertEqual(
      fields.shuffledItems.map(\.id), ["i2", "i3", "i1"], "items show in main's order")
  }

  func testCategorizeAMisplacedItemIsWrongAndSaysWhereItBelongs() throws {
    let content = try content(categorizeJSON)
    let fields = try content.fields(as: CategorizeFields.self)
    let items = fields.items
    let placements = ["i1": "physical", "i2": "physical", "i3": "chemical"]

    let expected = ["i1": "chemical", "i2": "physical", "i3": "chemical"]
    XCTAssertEqual(
      CategorizePlacements.misplaced(
        items, expected: ["i1": "chemical", "i2": "physical", "i3": "chemical"],
        placements: placements
      ).map(\.id), ["i1"])
    XCTAssertEqual(
      fields.correction(for: items[0], placedIn: "physical", expected: expected), "New substance")
    XCTAssertNil(fields.correction(for: items[1], placedIn: "physical", expected: expected))
  }

  func testCategorizeHasNoAnswerUntilEveryItemIsSorted() throws {
    let items = try content(categorizeJSON).fields(as: CategorizeFields.self).items

    XCTAssertNil(CategorizePlacements.answer(items, ["i1": "chemical", "i2": "physical"]))
  }

  func testCategorizeUndoPutsTheLastCardSortedBackInHand() throws {
    let items = try content(categorizeJSON).fields(as: CategorizeFields.self).shuffledItems
    var sorting = CategorizeSorting(placements: [:])

    sorting.sort(try XCTUnwrap(sorting.cardInHand(from: items)).id, into: "physical")
    sorting.sort(try XCTUnwrap(sorting.cardInHand(from: items)).id, into: "physical")
    XCTAssertEqual(sorting.cardInHand(from: items)?.id, "i1")

    XCTAssertEqual(sorting.undo(), "i3")
    XCTAssertEqual(sorting.cardInHand(from: items)?.id, "i3")
    XCTAssertEqual(sorting.placements, ["i2": "physical"])
    XCTAssertEqual(sorting.undo(), "i2")
    XCTAssertEqual(sorting.cardInHand(from: items)?.id, "i2")
    XCTAssertNil(sorting.undo())
  }

  func testProcessOrderTheTrueOrderIsRightAndTheShuffleNeverIs() throws {
    let content = try content(
      #"{"template":"processOrder","prompt":"Order the steps.","check":{"kind":"interaction","explanation":"x"},"fields":{"steps":[{"id":"s1","text":"One"},{"id":"s2","text":"Two","why":"After one"},{"id":"s3","text":"Three","why":"After two"}]}}"#
    )
    let steps = try content.fields(as: ProcessOrderFields.self).steps

    XCTAssertTrue(grade(.processOrder, content, .order(["s1", "s2", "s3"])))
    XCTAssertFalse(grade(.processOrder, content, .order(["s2", "s1", "s3"])))
    XCTAssertEqual(
      ProcessOrder.shuffled(steps, seed: "Order the steps.:s1,s2,s3").map(\.id), ["s2", "s1", "s3"])

    let inOrder = ProcessOrder.shuffled(steps, seed: "x")
    XCTAssertNotEqual(inOrder.map(\.id), ["s1", "s2", "s3"])
    XCTAssertEqual(
      ProcessOrder.results(expected: ["s1", "s2", "s3"], order: ["s2", "s1", "s3"]).map(
        \.learnerPosition),
      [2, 1, 3])
  }

  func testTimelineGradesGuessedYears() throws {
    let content = try content(
      #"{"template":"timeline","prompt":"Place them.","check":{"kind":"interaction","explanation":"x"},"fields":{"anchors":[{"label":"Great Pyramid built","year":-2560}],"end":2000,"events":[{"id":"moon","label":"Moon landing","year":1969},{"id":"cleo","label":"Cleopatra rules Egypt","year":-51}],"start":-3000}}"#
    )
    let placements = [
      TimelineScale.Placement(id: "moon", year: 1500),
      TimelineScale.Placement(id: "cleo", year: -100),
    ]

    XCTAssertFalse(grade(.timeline, content, .timeline(placements)))
    XCTAssertTrue(
      grade(
        .timeline, content,
        .timeline([.init(id: "moon", year: 2000), .init(id: "cleo", year: -50)])))
    XCTAssertFalse(
      grade(
        .timeline, content,
        .timeline([.init(id: "moon", year: -2000), .init(id: "cleo", year: -3000)])))
    XCTAssertFalse(grade(.timeline, content, .order(["cleo", "moon"])))
    XCTAssertEqual(TimelineScale.yearStep(start: -3000, end: 2000), 50)
    XCTAssertEqual(TimelineScale.snapYear(-490, start: -3000, end: 2000), -500)
    XCTAssertEqual(TimelineScale.yearsBetween(-51, 1969), 2019, "no year 0")
    XCTAssertEqual(TimelineScale.roundedGap(2019), 2000)
    XCTAssertFalse(TimelineScale.ticks(start: -3000, end: 2000).contains(0))
  }

  func testTimelineGradesACheckedTimelineFromItsAnswer() throws {
    let fields = try content(
      #"{"template":"timeline","prompt":"Place them.","check":{"kind":"interaction","explanation":"x"},"fields":{"anchors":[],"end":2000,"events":[{"id":"moon","label":"Moon landing","year":1969},{"id":"cleo","label":"Cleopatra rules Egypt","year":-51}],"start":-3000}}"#
    ).fields(as: TimelineFields.self)
    let moon = TimelineScale.Placement(id: "moon", year: 1500)
    let cleo = TimelineScale.Placement(id: "cleo", year: -51)

    let reopened = fields.trackEvents(
      placements: [], answer: .order(["cleo", "moon"]), isChecked: true)
    XCTAssertEqual(reopened.map(\.id), ["moon", "cleo"], "every event comes back")
    XCTAssertEqual(reopened.map(\.isRight), [true, true])
    XCTAssertEqual(reopened.map(\.showsGuess), [false, false], "no guess the learner never made")

    let wrong = fields.trackEvents(
      placements: [], answer: .order(["moon", "cleo"]), isChecked: true)
    XCTAssertEqual(wrong.map(\.isRight), [false, false])

    let inPlace = fields.trackEvents(
      placements: [], answer: .timeline([moon, cleo]), isChecked: true)
    XCTAssertEqual(inPlace.map(\.isRight), [false, true])
    XCTAssertEqual(
      inPlace.map(\.showsGuess), [true, false], "a guess on the real year isn't shown")

    let skipped = fields.trackEvents(placements: [moon], answer: nil, isChecked: true)
    XCTAssertEqual(skipped.map(\.isRight), [nil, nil], "no order to grade")

    let placing = fields.trackEvents(placements: [moon], answer: nil, isChecked: false)
    XCTAssertEqual(placing.map(\.id), ["moon"])
    XCTAssertEqual(placing.map(\.isRight), [nil])
  }

  private let matchPairsJSON = #"""
    {"template":"matchPairs","prompt":"Match each word.","check":{"kind":"interaction","explanation":"x"},
     "fields":{"distractors":[{"side":"right","text":"embarrassed","why":"Embarrassed is avergonzada."},
                              {"side":"right","text":"library","why":"A library is a biblioteca."}],
               "pairs":[{"id":"a","left":"embarazada","right":"pregnant"},{"id":"b","left":"éxito","right":"success"},
                        {"id":"c","left":"librería","right":"bookstore"}]}}
    """#

  func testMatchPairsMatchingEachPairOnTheFirstTryIsRight() throws {
    let content = try content(matchPairsJSON)
    let fields = try content.fields(as: MatchPairsFields.self)
    let (left, right) = MatchPairs.columns(fields)
    var progress = MatchPairs.Progress()

    for id in ["a", "b", "c"] {
      XCTAssertNil(MatchPairs.answer(pairIds: ["a", "b", "c"], progress: progress))
      progress = MatchPairs.recordTry(
        progress, left: left.first { $0.id == id }!, right: right.first { $0.id == id }!)
    }

    XCTAssertTrue(
      grade(
        .matchPairs, content,
        try XCTUnwrap(MatchPairs.answer(pairIds: ["a", "b", "c"], progress: progress))))
  }

  func testMatchPairsAMissKeepsItsFirstTry() throws {
    let content = try content(matchPairsJSON)
    let (left, right) = MatchPairs.columns(try content.fields(as: MatchPairsFields.self))
    let card = { (side: [MatchCard], id: String) in side.first { $0.id == id }! }

    var progress = MatchPairs.recordTry(
      MatchPairs.Progress(), left: card(left, "a"), right: card(right, "b"))
    for id in ["a", "b", "c"] {
      progress = MatchPairs.recordTry(progress, left: card(left, id), right: card(right, id))
    }

    let answer = try XCTUnwrap(MatchPairs.answer(pairIds: ["a", "b", "c"], progress: progress))
    XCTAssertEqual(MatchPairs.progress(from: answer).misses, [.init(from: "a", to: "b")])
    XCTAssertFalse(grade(.matchPairs, content, answer), "matching by elimination doesn't count")
    XCTAssertEqual(MatchPairs.progress(from: answer).matched.sorted(), ["a", "b", "c"])
  }

  func testMatchPairsKeepsRepeatedMissesWhenTheSamePairIsCorrected() throws {
    let content = try content(
      #"""
      {"template":"matchPairs","prompt":"Match.","check":{"kind":"interaction","explanation":"x"},
       "fields":{"pairs":[{"id":"a","left":"uno","right":"one"},{"id":"b","left":"dos","right":"two"},
                          {"id":"c","left":"tres","right":"three"},{"id":"d","left":"cuatro","right":"four"},
                          {"id":"e","left":"cinco","right":"five"}]}}
      """#)
    let fields = try content.fields(as: MatchPairsFields.self)
    let left = MatchPairs.cards(fields, side: .left)
    let right = MatchPairs.cards(fields, side: .right)
    let ids = left.map(\.id)
    let solution = ids.map { ActivityExpectedAnswer.Link(from: $0, to: $0) }
    let step = LessonStep(id: "match", position: 0, content: .activity(content))
    let old = ActivityAnswer.assignment(["a": "b", "b": "b", "c": "c", "d": "d", "e": "e"])
    var tries = MatchPairs.Progress()
    for count in 1...2 {
      tries = MatchPairs.recordTry(tries, left: left[0], right: right[1])
      let done = zip(left, right).reduce(tries) {
        MatchPairs.recordTry($0, left: $1.0, right: $1.1)
      }
      let answer = try XCTUnwrap(MatchPairs.answer(pairIds: ids, progress: done))
      XCTAssertEqual(
        answer.links, Array(repeating: .init(from: "a", to: "b"), count: count) + solution)
      XCTAssertEqual(MatchPairs.progress(from: answer), done)
      let grade = try XCTUnwrap(
        LessonGrading.grade(
          .activity(answer), step: step, gradeActivity: ActivityRenderer.matchPairs.grade))
      XCTAssertEqual(grade.isCorrect, count == 1)
      XCTAssertEqual(grade.feedback, "x")
      for saved in [answer, old] {
        let shown = ShownVerdict(
          step: step, answer: .activity(saved), result: LessonStepResult(grade))
        XCTAssertEqual(shown.count?.right, grade.isCorrect ? nil : 4)
        XCTAssertEqual(shown.count?.total, grade.isCorrect ? nil : 5)
      }
    }

    XCTAssertEqual(MatchPairs.progress(from: old).misses, [.init(from: "a", to: "b")])
    XCTAssertFalse(grade(.matchPairs, content, old))
    XCTAssertFalse(
      grade(.matchPairs, content, .links([.init(from: "a", to: "b")] + solution.dropLast())))
  }

  func testFindErrorGradesItsSelection() throws {
    let findError = try content(
      #"{"template":"findError","prompt":"Find it.","check":{"kind":"interaction","explanation":"x"},"fields":{"correction":"96","errorStepId":"s2","problem":"Up then down.","steps":[{"id":"s1","text":"Up"},{"id":"s2","text":"Down"},{"id":"s3","text":"So"}],"why":"Bigger number."}}"#
    )
    XCTAssertTrue(grade(.findError, findError, .selection(["s2"])))
    XCTAssertFalse(grade(.findError, findError, .selection(["s3"])))
  }

  private func content(_ json: String) throws -> ActivityStepContent {
    try JSONDecoder().decode(ActivityStepContent.self, from: Data(json.utf8))
  }

  private func grade(
    _ renderer: ActivityRenderer, _ content: ActivityStepContent, _ answer: ActivityAnswer?
  )
    -> Bool
  {
    guard let answer, let grade = renderer.grade else {
      return false
    }

    return grade(content, answer)
  }
}

func lampPractice() throws -> LessonStep {
  let json = """
    {"id":"lamp","position":0,"kind":"activity","content":{
      "practice":{"bridge":{"title":"Lamp","text":"Adjust it"},"hints":[{"text":"Look"}]},
      "template":"formulaModel","prompt":"Get 0.5 A",
      "fields":{"outputs":[{"formula":"6 / R","id":"current","label":"Current","unit":"A"}],
        "variables":[{"initial":30,"label":"Resistance","max":30,"min":6,"name":"R","step":2}]},
      "check":{"answer":0.5,"kind":"numeric","explanation":"Divide 6 by 12",
        "inputs":[{"name":"R","value":12}],"output":"current","question":"Current?",
        "tolerance":{"kind":"absolute","value":0}}}}
    """
  return try JSONDecoder().decode(LessonStep.self, from: Data(json.utf8))
}
