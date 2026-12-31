import CoreGraphics
import Foundation
import Testing
import ZoonkCore
import ZoonkWire

/// The lessons main's own tests read, as the API sends them.
private struct SentLesson: Decodable {
  @IfKnown var drawing: LessonDrawing?
  var steps: [LessonStep]
  let summary: LessonSummary

  static func named(_ name: String, changing change: (String) -> String = { $0 }) throws
    -> SentLesson
  {
    let file = URL(filePath: #filePath)
      .appending(path: "../../../../../../packages/core/fixtures/drawn-lessons/\(name).json")
      .standardizedFileURL
    let text = try String(contentsOf: file, encoding: .utf8)
    return try JSONDecoder().decode(SentLesson.self, from: Data(change(text).utf8))
  }

  static let names = ["marchas-da-bicicleta", "quando-usar-crase"]
}

@Suite("Drawn lessons")
struct DrawnLessonTests {
  @Test(arguments: SentLesson.names)
  func everyScreenCanBePlayedToItsEnd(_ name: String) throws {
    let lesson = try SentLesson.named(name)
    let book = DrawingBook(try #require(lesson.drawing))
    var played = Set<String>()

    for step in lesson.steps.map({ $0.drawable(on: book) }) {
      if step.drawnOpening != nil { played.insert("pictures") }

      switch step.drawnExplanation {
      case .uses: played.insert("uses")
      case .still: played.insert("still")
      case .watch(let watch):
        var watching = DrawnWatching(watch, isSeen: false)
        let isPlaying = watching.press()
        #expect(isPlaying && !watching.isSeen, "nothing to read while it moves")
        watching.finish()
        #expect(watching.isSeen)
        played.insert("watch")
      case .attempt(let attempt):
        #expect(finish(attempt, on: book), "\(attempt.ask) has no way to its end")
        played.insert("try")
      case .tool, nil: break
      }

      if case .activity(let content) = step.content, let board = content.drawn {
        var placing = DrawnPlacing(board, fields: try content.fields())
        while let situation = placing.inHand { _ = placing.tap(situation.groupId) }
        #expect(isRight(try #require(placing.answer), in: step) == true)
        played.insert("endings")
      }
    }

    #expect(played == ["pictures", "uses", "still", "watch", "try", "endings"])
    #expect(lesson.summary.ideas.contains { $0.cases?.isEmpty == false })
  }

  /// Follows the moves from place to place, as a finger would, until one works.
  private func finish(_ attempt: DrawnTry, on book: DrawingBook) -> Bool {
    var seen: Set<Int> = []
    var ways = [DrawnTrying(attempt, isPast: false)]

    while let trying = ways.popLast() {
      guard seen.insert(trying.place).inserted else { continue }
      var tried = trying
      if tried.press() { tried.finish() }
      if tried.isDone { return true }

      for move in book.places[trying.place].moves where trying.allows(move) {
        for place in move.stops?.map(\.to) ?? [move.to].compactMap(\.self) {
          var next = trying
          next.move(to: place)
          ways.append(next)
        }
      }
    }

    return false
  }

  private func isRight(_ answer: ActivityAnswer, in step: LessonStep) -> Bool? {
    LessonGrading.grade(.activity(answer), step: step, locale: Locale(identifier: "en"))?.isCorrect
  }

  @Test func aNewKindOfScreenKeepsItsOwnWords() throws {
    let lesson = try SentLesson.named("marchas-da-bicicleta") {
      $0.replacing(#""watch""#, with: #""notInThisBuild""#)
    }
    let watched = lesson.steps.filter { $0.kind == .explanation && $0.drawnExplanation == nil }

    #expect(!watched.isEmpty)
    for step in watched {
      guard case .explanation(let content) = step.content else { continue }
      #expect(!content.text.isEmpty)
    }
  }

  @Test func aLessonWhoseDrawingCantBeReadPlaysInWordsAndSortsAPlainBoard() throws {
    let lesson = try SentLesson.named("marchas-da-bicicleta") {
      $0.replacing(#""box""#, with: #""notInThisBuild""#)
    }
    #expect(lesson.drawing == nil)

    for step in lesson.steps.map({ $0.drawable(on: nil) }) {
      #expect(step.kind != .unsupported)
      #expect(step.drawnOpening == nil && step.drawnExplanation == nil && step.drawnBoard == nil)
    }
  }

  private func board() throws -> (step: LessonStep, placing: DrawnPlacing) {
    let lesson = try SentLesson.named("marchas-da-bicicleta")
    let step = try #require(lesson.steps.first { $0.drawnBoard != nil })
    let content = try #require({ if case .activity(let it) = step.content { it } else { nil } }())
    return (step, DrawnPlacing(try #require(content.drawn), fields: try content.fields()))
  }

  /// The situation asked about, and an ending that isn't its own.
  private func missable(_ placing: DrawnPlacing) throws -> (DrawnPlacing.Situation, String) {
    let asked = try #require(placing.inHand)
    return (asked, try #require(placing.situations.first { $0.groupId != asked.groupId }).groupId)
  }

  @Test func theBoardCountsWhereEachWasTappedFirst() throws {
    var (step, placing) = try board()
    let (first, wrong) = try missable(placing)

    let taps = [placing.tap(wrong), placing.tap(wrong)]
    #expect(taps == [false, nil], "a crossed ending can't be tapped twice")
    #expect(placing.inHand == first, "they tap again until it's in its place")
    #expect(placing.answer == nil)
    while let situation = placing.inHand { _ = placing.tap(situation.groupId) }

    let answer = try #require(placing.answer)
    #expect(answer.pairs?[first.id] == wrong)
    #expect(isRight(answer, in: step) == false)
    #expect(
      !step.comesBack(answer: .activity(answer), targetLanguage: nil),
      "nothing asks it again at the lesson's end")
  }

  /// The state after leaving halfway: only what the place says, as the server hands it back.
  private func reopened(_ state: LessonPlayerState, steps: [LessonStep]) throws
    -> LessonPlayerState
  {
    let place = try JSONEncoder().encode(try #require(state.place()))
    var reopened = LessonPlayerState(lessonId: "lesson", steps: steps)
    reopened.resume(from: [], place: try JSONDecoder().decode(LessonPlace.self, from: place))
    return reopened
  }

  @Test func aBoardLeftHalfwayKeepsItsFirstTapsAndPlace() throws {
    var (step, placing) = try board()
    let (first, wrong) = try missable(placing)
    _ = placing.tap(wrong)
    _ = placing.tap(first.groupId)
    let (second, alsoWrong) = try missable(placing)
    _ = placing.tap(alsoWrong)

    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    state.editPractice(work: placing.draft)
    let draft = try #require(try reopened(state, steps: [step]).drafts[step.id])

    guard case .activity(let content) = step.content else { return }
    var again = DrawnPlacing(
      try #require(content.drawn), fields: try content.fields(),
      saved: draft.work[DrawnPlacing.draftKey])
    #expect(again == placing)
    while let situation = again.inHand { _ = again.tap(situation.groupId) }
    #expect(again.answer?.pairs?[first.id] == wrong, "the miss still counts")
    #expect(again.answer?.pairs?[second.id] == alsoWrong)
  }

  @Test func theBuddyOffersHelpAfterTwoMissedTriesUntilOneWorks() throws {
    let step = try #require(
      SentLesson.named("marchas-da-bicicleta").steps.first { $0.isDrawnTry })
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])

    state.missTry(step.id)
    #expect(!state.isStruggling)
    state.missTry(step.id)
    #expect(state.isStruggling)
    state.play(step.id)
    #expect(!state.isStruggling)
  }

  @Test(arguments: [1, 2])
  func theBuddyOffersHelpOnceTwoSituationsWereMissed(_ misses: Int) throws {
    var (step, placing) = try board()

    for _ in 0..<misses {
      let (asked, wrong) = try missable(placing)
      _ = placing.tap(wrong)
      _ = placing.tap(asked.groupId)
    }
    while let situation = placing.inHand { _ = placing.tap(situation.groupId) }

    let answer = LessonAnswer.activity(try #require(placing.answer))
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    state.select(answer, for: step.id)
    state.resolve(
      step.id,
      result: LessonStepResult(
        isCorrect: false, answerText: nil, correctAnswer: nil, feedback: nil))

    #expect(state.isStruggling == (misses == 2))
  }

  @Test func aBoardLeftBeforeItsAnswerWasKeptAsksOnlyItsLastSituationAgain() throws {
    var (step, placing) = try board()
    let (first, wrong) = try missable(placing)
    _ = placing.tap(wrong)
    while let situation = placing.inHand { _ = placing.tap(situation.groupId) }

    guard case .activity(let content) = step.content else { return }
    var again = DrawnPlacing(
      try #require(content.drawn), fields: try content.fields(),
      saved: placing.draft[DrawnPlacing.draftKey])
    let last = try #require(again.inHand, "there's something to tap")
    #expect(last == placing.situations.last)
    _ = again.tap(last.groupId)
    #expect(again.answer == placing.answer)
    #expect(again.answer?.pairs?[first.id] == wrong, "the miss still counts")
  }

  @Test func aStartThatComesLateBringsWhatAnotherDeviceDid() throws {
    var (step, placing) = try board()
    let watch = try #require(
      SentLesson.named(SentLesson.names[0]).steps.first {
        if case .watch = $0.drawnExplanation { true } else { false }
      })
    _ = placing.tap(try missable(placing).1)

    var other = LessonPlayerState(lessonId: "lesson", steps: [watch, step])
    other.play(watch.id)
    other.continueLesson()
    other.editPractice(work: placing.draft)

    var here = LessonPlayerState(lessonId: "lesson", steps: [watch, step])
    here.startRun(runId: "run", answers: [], place: other.place(), keepsScreen: true)
    #expect(here.currentStep?.id == watch.id, "they stay where they are")
    #expect(here.hasPlayed(watch.id))
    here.continueLesson()
    #expect(here.drafts[step.id]?.work == placing.draft)
  }

  @Test func aBoardReadsWhatWebKept() throws {
    let given = try board()
    guard case .activity(let content) = given.step.content else { return }
    let first = try #require(given.placing.inHand)
    let web = #"{"firstTaps":{"\#(first.id)":"other"},"landed":1,"tried":[]}"#
    let board = try #require(content.drawn)
    let placing = DrawnPlacing(board, fields: try content.fields(), saved: web)
    #expect(placing.landed == 1)
    #expect(placing.inHand == given.placing.situations[1])

    let broken = DrawnPlacing(
      board, fields: try content.fields(), saved: #"{"firstTaps":{},"landed":99,"tried":[]}"#)
    #expect(broken.landed == 0)
  }

  @Test func aDrawingPlayedBeforeLeavingOpensFinished() throws {
    let lesson = try SentLesson.named(SentLesson.names[0])
    let watch = try #require(
      lesson.steps.first { if case .watch = $0.drawnExplanation { true } else { false } })
    var state = LessonPlayerState(lessonId: "lesson", steps: [watch])
    #expect(!state.hasPlayed(watch.id))
    state.play(watch.id)
    #expect(try reopened(state, steps: [watch]).hasPlayed(watch.id))
  }

  @Test func eachSituationHasASegmentJudgedByItsFirstTap() throws {
    var (step, placing) = try board()
    let (first, wrong) = try missable(placing)
    let ahead = placing.situations.count - 1
    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    #expect(state.segments == [.current] + Array(repeating: .ahead, count: ahead))

    _ = placing.tap(wrong)
    state.editPractice(work: placing.draft)
    #expect(state.segments.first == .current, "it's still being asked")

    _ = placing.tap(first.groupId)
    state.editPractice(work: placing.draft)
    let halfway = [.wrong, .current] + Array(repeating: TaskSegment.ahead, count: ahead - 1)
    #expect(state.segments == halfway)
    #expect(try reopened(state, steps: [step]).segments == halfway)

    while let situation = placing.inHand { _ = placing.tap(situation.groupId) }
    state.editPractice(work: placing.draft)
    let answer = LessonAnswer.activity(try #require(placing.answer))
    state.select(answer, for: step.id)
    let grade = try #require(LessonGrading.grade(answer, step: step, locale: .current))
    state.resolve(step.id, result: LessonStepResult(grade), counts: true)

    #expect(state.segments == [.wrong] + Array(repeating: .right, count: ahead))
    let score = state.score
    #expect(score.correct == ahead)
    #expect(score.answered == placing.situations.count)
  }

  @Test func onlyPicturesThatAreAllWideAreLong() {
    let wide = DrawingArea(x: 0, y: 0, width: 260, height: 100)
    let tall = DrawingArea(x: 0, y: 0, width: 250, height: 100)

    #expect([wide, wide].areLong)
    #expect(![wide, tall].areLong)
    #expect(![DrawingArea]().areLong)
  }

  @Test func aDrawingTellsWhatComesOutOnlyOnceItHasRun() throws {
    let book = DrawingBook(try #require(SentLesson.named("marchas-da-bicicleta").drawing))

    #expect(book.label(of: 0, hasRun: false) == nil)
    #expect(book.label(of: 0, hasRun: true) == book.places[0].label)
  }

  @Test func aNewMoveAfterAMissTakesTheOldAnswerAway() throws {
    let lesson = try SentLesson.named("marchas-da-bicicleta")
    let book = DrawingBook(try #require(lesson.drawing))
    let attempt = try #require(attempts(in: lesson).first)
    var trying = DrawnTrying(attempt, isPast: false)

    let isTrying = trying.press()
    #expect(
      isTrying && trying.answer == nil && !trying.canMove, "nothing to read or touch while it runs")
    trying.finish()
    #expect(trying.answer?.tone == .almost)

    let move = try #require(book.places[trying.place].moves.first { trying.allows($0) })
    trying.move(to: try #require(move.to))
    #expect(trying.answer == nil)
  }

  @Test func aSurpriseIsNobodysHitOrMiss() throws {
    let lesson = try SentLesson.named("marchas-da-bicicleta")
    let attempt = try #require(attempts(in: lesson).first { $0.surprise == true })
    var trying = DrawnTrying(attempt, isPast: false)

    #expect(!trying.canMove)
    _ = trying.press()
    trying.finish()
    #expect(trying.answer?.tone == .neutral)
    #expect(trying.isDone)
  }

  @Test func aScreenDoneOnAnEarlierVisitShowsHowItEnded() throws {
    let attempt = try #require(attempts(in: try .named("marchas-da-bicicleta")).first)
    let trying = DrawnTrying(attempt, isPast: true)

    #expect(trying.isDone)
    #expect(trying.answer?.word == attempt.works.word)
    #expect(trying.place == attempt.works.places.first)
  }

  private func attempts(in lesson: SentLesson) -> [DrawnTry] {
    lesson.steps.compactMap {
      if case .attempt(let attempt) = $0.drawnExplanation { attempt } else { nil }
    }
  }

  @Test(arguments: SentLesson.names)
  func aFilmStartsAndEndsOnItsPicturesAndKeepsWhatIsInBoth(_ name: String) throws {
    let book = DrawingBook(try #require(try SentLesson.named(name).drawing))

    for place in book.places.indices {
      let start = book.start(of: place).shapes
      let motion = DrawingMotion(from: start, book.film(of: place, pace: 1))

      #expect(motion.shapes(at: 0) == start)
      #expect(motion.shapes(at: motion.seconds) == book.end(of: place).shapes)
      let middle = Set(motion.shapes(at: 0.1).map(\.id))
      #expect(middle.isSuperset(of: Set(motion.end.map(\.id)).intersection(start.map(\.id))))
    }
  }

  @Test func aPlaceWithNoFilmKeepsItsPicture() throws {
    let book = DrawingBook(try #require(try SentLesson.named("quando-usar-crase").drawing))
    let start = book.start(of: 0).shapes

    #expect(DrawingMotion(from: start, []).shapes(at: 0.1) == start)
  }

  @Test func aFingerThatMovesALittleStillReachesEveryStopOfAShortTrack() {
    let track = DrawingTrack(stops: [0, 16, 32].map { CGPoint(x: $0, y: 0) })

    #expect(track.place(from: 0, movedBy: CGSize(width: 48, height: 0)).rounded() == 1)
    #expect(track.place(from: 0, movedBy: CGSize(width: 96, height: 0)) == 2)
    #expect(track.place(from: 0, movedBy: CGSize(width: -40, height: 0)) == 0)
  }

  @Test func aSmallDrawingHasNoWordsTooSmallToRead() throws {
    let lesson = try SentLesson.named("quando-usar-crase")
    let book = DrawingBook(try #require(lesson.drawing))
    let shown = try #require(lesson.summary.ideas.lazy.compactMap(\.cases).first?.first)
    let small = book.small(shown.part, of: shown.place, scale: 0.4)

    #expect(!small.isEmpty)
    #expect(small.allSatisfy { $0.traits.kind != .text || $0.size * 0.4 >= 11 })
  }
}
