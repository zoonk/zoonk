import Foundation
import Testing

@testable import ZoonkSchoolCore

/// The web's own cases (`apps/schools/src/lib/tests/pile.test.ts`), so a pile is read alike on both.
struct PileLookTests {
  private static let unsure = -1

  @Test func neverTakesOneFramesWordAndTakesTwoThatAgree() throws {
    #expect(hold(reading([0, 1])) == nil)
    let settled = try #require(
      hold(reading([0, Self.unsure]), reading([0, 1]), reading([0, 1])))
    #expect(settled.doubts.isEmpty)
    #expect(settled.read.choices == [1: 0, 2: 1])
  }

  @Test func startsOverWithAnotherStudentsSheet() {
    #expect(hold(reading([0, 1]), reading([0, 1], sheet: 8)) == nil)
  }

  @Test func asksAPersonAboutEachRowNoFrameWasSureOfOrThatTwoFramesReadApart() throws {
    let settled = try #require(
      hold(
        reading([0, 1, Self.unsure]), reading([0, 2, Self.unsure]),
        reading([0, Self.unsure, Self.unsure]), reading([0, Self.unsure, Self.unsure]),
        reading([0, Self.unsure, Self.unsure])))
    #expect(settled.doubts.map(\.number) == [2, 3])
    // As dark as each was read, next to the darkest of its row.
    #expect(settled.doubts.map(\.shades) == [[0.5, 1, 0], [0.5, 1, 0]])
    #expect(settled.read.choices[1] == 0)
  }

  @Test func goesByAScannersOnePictureAndStillAsksAboutWhatIsntClear() {
    #expect(SettledPage(reading([0, nil])).doubts.isEmpty)
    #expect(SettledPage(reading([0, Self.unsure])).doubts.map(\.number) == [2])
  }

  @Test func knowsASheetNobodyTouchedFromOneWithAMarkAWordOrADoubt() {
    #expect(SettledPage(reading([nil, nil])).isUntouched)
    #expect(!SettledPage(reading([nil, 1])).isUntouched)
    #expect(!SettledPage(reading([nil, Self.unsure])).isUntouched)
    #expect(!SettledPage(reading([nil], written: [2: Data([1])])).isUntouched)
    #expect(SettledPage(reading([nil], written: [2: nil])).isUntouched)
  }

  private func hold(_ frames: SheetReading...) -> SettledPage? {
    var look = PileLook()
    for frame in frames { if let settled = look.add(frame) { return settled } }
    return nil
  }

  private func reading(_ answers: [Int?], sheet: Int = 7, written: [Int: Data?] = [:])
    -> SheetReading
  {
    SheetReading(
      sheet: sheet, page: 1, variant: "A",
      rows: answers.enumerated().map {
        ReadRow(
          number: $0 + 1, answer: $1 == Self.unsure ? nil : $1, isDoubtful: $1 == Self.unsure,
          bubbles: [], marks: [0.2, 0.4, 0.01])
      }, outline: [], cuts: Cuts(boxes: written))
  }

  private struct Cuts: PageCuts {
    let boxes: [Int: Data?]
    func written() -> [Int: Data?] { boxes }
    func nameStrip() -> GrayImage? { nil }
  }
}

/// The web's own cases (`apps/schools/src/lib/tests/pile-book.test.ts`), so a pile goes to the same
/// students on both.
struct PileBookTests {
  private static let spare = 10_000
  private static let names = ["ana", "bo", "cy"]

  @Test func putsPagesInAnyOrderWithTheirStudentAndSaysWhichOneNeverCame() throws {
    var book = book()
    let saved = read(&book, page(2, 2), page(1, 1), page(3, 1), page(1, 2))
    #expect(saved == ["bo 2", "ana 1", "cy 1", "ana 2"])
    #expect(missing(book) == ["bo 1", "cy 2"])
    #expect(book.count.count == 1)
    #expect(book.count.of == 3)
    #expect(book.count.unread.isEmpty)

    let last = try #require(book.take(page(2, 1)).shown)
    #expect(last.pagesRead == 2)
    #expect(last.pagesOf == 2)
    #expect(last.score == .init(got: 4, of: 4))
  }

  @Test func goesOnAnotherDayFromThePagesTheSchoolHasAndReadsNoneOfThemTwice() {
    var book = book([1: Array(1...9)])
    #expect(missing(book) == ["ana 2"])
    let again = book.take(page(1, 1))
    #expect(again.saved.isEmpty)
    #expect(again.shown?.isAgain == true)

    // Its points aren't all known here, so it says none.
    let second = book.take(page(1, 2))
    #expect(says(second) == ["ana 2"])
    #expect(second.shown?.pagesRead == 2)
    #expect(second.shown?.score == nil)
  }

  @Test func keepsAnEmptyPageForTheRestOfItsSheetAndAsksOnlyWhenAllOfItIsEmpty() {
    var book = book()
    #expect(read(&book, page(1, 2, isEmpty: true)).isEmpty)
    #expect(book.asked.isEmpty)
    #expect(missing(book) == ["ana 1"])

    var written = book
    #expect(read(&written, page(1, 1)) == ["ana 1", "ana 2"])

    _ = read(&book, page(1, 1, isEmpty: true))
    #expect(book.asked.map(\.isBlank) == [true])
    var wasAway = book
    #expect(wasAway.skipAsked().saved.isEmpty)
    #expect(wasAway.count.unread.count == 3)
    #expect(says(book.answerAsked { $0.isBlank = false }) == ["ana 1", "ana 2"])
  }

  @Test func asksOnceWhoseASheetWithNoNameIsAndAgainAboutTheSheetWithThatStudentsName() {
    var book = book()
    _ = read(&book, page(Self.spare, 1), page(Self.spare, 2))
    #expect(says(book.answerAsked { $0.studentID = "ana" }) == ["ana 1", "ana 2"])
    #expect(book.count.unread.map(\.id) == ["bo", "cy"])
    // Somebody wrote on Ana's own sheet, and it wasn't Ana.
    _ = read(&book, page(1, 1))
    #expect(book.asked.map(\.read.sheet) == [1])
  }

  @Test func aRowAPersonAnsweredCountsAndABlankOneIsABlank() throws {
    var book = book()
    var unsure = page(1, 1)
    unsure.doubts = [1, 2].map { Doubt(number: $0, marks: [0, 0.3, 0.2, 0]) }
    _ = book.take(unsure)
    #expect(book.answerAsked { $0.answer(1, nil) }.saved.isEmpty)
    let saved = try #require(book.answerAsked { $0.answer(2, 1) }.saved.first)
    let sent = SheetOnDevice(saved, of: pile(), at: .now)
    #expect(sent.answers.prefix(3).map(\.choice) == [nil, 1, 1])
    #expect(book.take(page(1, 2)).shown?.score == .init(got: 3, of: 4))
  }

  /// Two marks that were both meant are an answer, and a wrong one, never a blank.
  @Test func twoMarksThatWereBothMeantAreSentAsBoth() throws {
    var book = book()
    var unsure = page(1, 1)
    unsure.doubts = [Doubt(number: 1, marks: [0.4, 0.4, 0, 0])]
    _ = book.take(unsure)
    let saved = try #require(book.answerAsked { $0.answer(1, nil, isBoth: true) }.saved.first)
    let sent = SheetOnDevice(saved, of: pile(), at: .now)
    #expect(sent.answers.first?.isBoth == true)
    #expect(sent.answers.first?.choice == nil)
  }

  @Test func readsAgainASheetTheSchoolTurnedDown() {
    var book = book()
    _ = read(&book, page(1, 1), page(1, 2))
    book.putBack(1)
    #expect(read(&book, page(1, 1)) == ["ana 1"])
  }

  @Test func aDeviceThatRestartedWithNoSignalGoesOnFromThePagesItStillHasToSend() {
    let pile = pile()
    var before = PileBook(PilePaper(pile))
    var saved = before.take(page(1, 1)).saved + before.take(page(1, 2)).saved
    _ = before.take(page(Self.spare, 1))
    saved += before.answerAsked { $0.studentID = "bo" }.saved
    let onDevice = saved.map { SheetOnDevice($0, of: pile, at: .now) }

    let after = PileBook(PilePaper(pile.with(onDevice)))
    #expect(after.count.count == 1)
    var again = after
    #expect(read(&again, page(1, 1), page(1, 2), page(Self.spare, 1)).isEmpty)
    var second = after
    #expect(read(&second, page(Self.spare, 2)) == ["bo 2"])
    var own = after
    _ = read(&own, page(2, 1))
    #expect(own.asked.map(\.read.sheet) == [2])
  }

  @Test func aRefusedChangeSaysItsSheetOnlyInItsOwnTest() {
    #expect(SheetOnDevice.sheet(of: "test:12:1", in: "test") == 12)
    #expect(SheetOnDevice.sheet(of: "other:12:1", in: "test") == nil)
  }

  /// A page as the camera settled it, every circle on the right one, or with nothing on it.
  private func page(_ sheet: Int, _ page: Int, isEmpty: Bool = false) -> SettledPage {
    let numbers = page == 1 ? [1, 2, 3] : [10]
    let choices = numbers.map { ($0, isEmpty ? nil : 1) as (Int, Int?) }
    return SettledPage(
      read: PageRead(
        sheet: sheet, page: page, variant: "A",
        choices: Dictionary(uniqueKeysWithValues: choices)))
  }

  private func book(_ rowsRead: [Int: [Int]] = [:]) -> PileBook {
    PileBook(PilePaper(pile(rowsRead)))
  }

  private func says(_ step: PileBook.Step) -> [String] {
    step.saved.map { "\($0.studentID) \($0.read.page)" }
  }

  /// The pages in the order they're held up, with what each sent to the school.
  private func read(_ book: inout PileBook, _ pages: SettledPage...) -> [String] {
    var saved: [String] = []
    for page in pages { saved += says(book.take(page)) }
    return saved
  }

  private func missing(_ book: PileBook) -> [String] {
    book.missing.map { "\($0.name.short) \($0.pages.map(String.init).joined(separator: ","))" }
  }

  /// Three questions with circles and six to write fill a page, and the last question is alone on the
  /// second.
  private func pile(_ rowsRead: [Int: [Int]] = [:]) -> Pile {
    let questions = ["q1", "q2", "q3", "w1", "w2", "w3", "w4", "w5", "w6", "q4"]
    let printed = Self.names.enumerated().map { ($0 + 1, Optional($1)) } + [(Self.spare, nil)]
    return Pile(
      assignmentID: "test", className: "6A", schoolID: "school", seenBy: "teacher", number: 1,
      paper: .a4,
      layouts: [
        "A": questions.map { id in
          let isMarked = id.hasPrefix("q")
          return Pile.Row(
            questionID: id, choices: isMarked ? 4 : 0, boxHeight: isMarked ? nil : 42,
            right: isMarked ? 1 : nil)
        }
      ],
      sheets: printed.map {
        Pile.Sheet(number: $0, variant: "A", studentID: $1, rowsRead: rowsRead[$0] ?? [])
      },
      students: Self.names.map {
        Pile.Student(
          id: $0, name: ShownName(full: "\($0) Full", initials: $0, kept: $0, short: $0))
      })
  }
}
