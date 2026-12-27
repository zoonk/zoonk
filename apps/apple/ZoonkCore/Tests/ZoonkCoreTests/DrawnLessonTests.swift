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
      case nil: break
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
      if tried.press() { tried.finish(isHalf: false) }
      if tried.isDone { return true }

      for move in book.places[trying.place].moves where trying.allows(move) {
        for place in move.stops?.map(\.to) ?? [move.to].compactMap(\.self) {
          var next = trying
          if next.move(to: place) { next.finish(isHalf: book.places[place].half == true) }
          if next.isDone { return true }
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

  @Test func theBoardCountsWhereEachWasTappedFirst() throws {
    let lesson = try SentLesson.named("marchas-da-bicicleta")
    let step = try #require(lesson.steps.first { $0.drawnBoard != nil })
    guard case .activity(let content) = step.content else { return }
    var placing = DrawnPlacing(try #require(content.drawn), fields: try content.fields())
    let first = try #require(placing.inHand)
    let wrong = try #require(placing.situations.first { $0.groupId != first.groupId }).groupId

    let taps = [placing.tap(wrong), placing.tap(wrong)]
    #expect(taps == [false, nil], "a crossed ending can't be tapped twice")
    #expect(placing.inHand == first, "they tap again until it's in its place")
    #expect(placing.answer == nil)
    while let situation = placing.inHand { _ = placing.tap(situation.groupId) }

    let answer = try #require(placing.answer)
    #expect(answer.pairs?[first.id] == wrong)
    #expect(isRight(answer, in: step) == false)
    #expect(!step.isRetried, "nothing asks it again at the lesson's end")
  }

  @Test func aBoardWithOneMissedFirstTapIsAlmostRightAndCountsTheRest() throws {
    let lesson = try SentLesson.named("marchas-da-bicicleta")
    let step = try #require(lesson.steps.first { $0.drawnBoard != nil })
    guard case .activity(let content) = step.content else { return }
    var placing = DrawnPlacing(try #require(content.drawn), fields: try content.fields())
    let first = try #require(placing.inHand)
    _ = placing.tap(try #require(placing.situations.first { $0.groupId != first.groupId }).groupId)
    while let situation = placing.inHand { _ = placing.tap(situation.groupId) }

    var state = LessonPlayerState(lessonId: "lesson", steps: [step])
    let answer = LessonAnswer.activity(try #require(placing.answer))
    state.select(answer, for: step.id)
    let grade = try #require(LessonGrading.grade(answer, step: step, locale: .current))
    state.resolve(step.id, result: LessonStepResult(grade), counts: true)

    #expect(state.segments.first == .almost)
    let score = state.score
    #expect(score.correct == placing.situations.count - 1)
    #expect(score.answered == placing.situations.count)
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
    trying.finish(isHalf: false)
    #expect(trying.answer?.tone == .almost)

    let move = try #require(book.places[trying.place].moves.first { trying.allows($0) })
    let isTried = trying.move(to: try #require(move.to))
    #expect(!isTried, "the button tries it")
    #expect(trying.answer == nil)
  }

  @Test func aSurpriseIsNobodysHitOrMiss() throws {
    let lesson = try SentLesson.named("marchas-da-bicicleta")
    let attempt = try #require(attempts(in: lesson).first { $0.surprise == true })
    var trying = DrawnTrying(attempt, isPast: false)

    #expect(!trying.canMove)
    _ = trying.press()
    trying.finish(isHalf: false)
    #expect(trying.answer?.tone == .neutral)
    #expect(trying.isDone)
  }

  @Test func aTouchThatIsHalfATryIsAnsweredOnlyIfTheyStopThere() throws {
    let attempt = try JSONDecoder().decode(
      DrawnTry.self,
      from: Data(
        #"""
        {"drawing":"d","start":0,"ask":"Make both","press":null,
         "works":{"places":[2],"word":"Both","line":"Right."},"misses":[],
         "other":{"word":"One more","line":"Touch the other too."}}
        """#.utf8))
    var trying = DrawnTrying(attempt, isPast: false)

    _ = trying.move(to: 1)
    trying.finish(isHalf: true)
    #expect(trying.answer == nil && trying.phase == .half)
    var stopped = trying
    stopped.finish(isHalf: true)
    #expect(stopped.answer?.word == "One more")

    _ = trying.move(to: 2)
    trying.finish(isHalf: false)
    #expect(trying.isDone && trying.answer?.tone == .right)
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
    #expect(small.allSatisfy { $0.traits.kind != .text || $0.size * 0.4 >= 12 })
  }
}
