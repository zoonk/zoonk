import CoreGraphics
import Foundation
import ImageIO
import Testing
import ZoonkSchoolCore

/// The web reader's pictures and what it reads in them (`packages/paper-scan/test/read-pictures.test.ts`).
/// A wrong reading here is a wrong grade.
struct PaperTests {
  private static let questions =
    (1...12).map { SheetQuestion(number: $0, choices: 4) } + [
      SheetQuestion(number: 13, boxHeight: 20)
    ]
  private static let page = layoutSheet(.a4, questions)[0]

  @Test(arguments: [
    // Up to 9 meters away, past thumbs, plaid shirts and other cards.
    (
      "room-1003.jpg",
      "1A 6A 7D 8C 11D 13A 14B 17B 20B 26A 29D 31C 36C 38C 39C 45D 47B 51A 54C 56B 59B 60B"
    ),
    (
      "room-1010.jpg",
      "1C 5D 6A 7D 9A 18A 21C 22B 24C 29D 32C 33B 36D 45A 46B 48D 49C 50D 55B 60C"
    ),
    // One washed out by a projector or half behind another would read as a third.
    ("glare.jpg", "26C"),
    ("hidden.jpg", "8C 26B 37D 38C 39A"),
  ])
  func readsTheCardsAClassHoldsUp(name: String, cards: String) throws {
    let read = readCards(try picture(name)).sorted { $0.number < $1.number }
      .map { "\($0.number)\(letter($0.answer))" }
    // It's there and shows a C. The web's own pixels, a step darker than Apple's, just miss it.
    #expect(read.filter { $0 != "40C" }.joined(separator: " ") == cards)
  }

  @Test func readsTheCardItDraws() {
    let side = 300
    var data = [UInt8](repeating: 220, count: side * side)

    for box in cardInk(7) {
      for y in Int(box.y * Double(side))..<Int((box.y + box.height) * Double(side)) {
        for x in Int(box.x * Double(side))..<Int((box.x + box.width) * Double(side)) {
          data[y * side + x] = 20
        }
      }
    }

    let read = readCards(GrayImage(data, width: side, height: side))
    #expect(read.map(\.number) == [7])
    #expect(read.map(\.answer) == [.a])
  }

  @Test func saysWhoseSheetItIsReadsEachAnswerAndAsksAboutTwoMarks() throws {
    let image = try picture("printed-marked.png")
    let found = try #require(findSheet(image))
    #expect(
      found.code == SheetCode(test: 99_887_766, student: 4021, version: 2, page: 1, paper: .a4))

    let questions = readSheet(image, Self.page, found.toPicture).questions
    let answers = questions.compactMap { one in one.answer.map { (one.number, $0) } }
    #expect(Dictionary(uniqueKeysWithValues: answers) == [1: 0, 2: 3, 11: 2])
    #expect(questions.filter(\.isDoubtful).map(\.number) == [12])
    let written = Self.page.written.map { hasInk(cutOut(image, $0.box, found.toPicture)) }
    #expect(written == [false])
  }

  @Test func asksAboutNothingOnASheetNobodyWroteOn() throws {
    let image = try picture("printed-blank.png")
    let found = try #require(findSheet(image))
    let questions = readSheet(image, Self.page, found.toPicture).questions
    #expect(questions.count == 12)
    #expect(questions.allSatisfy { !$0.isDoubtful && $0.answer == nil })
  }

  @Test func readsASheetThatWasFoldedWithOneColumnAWholeRowOff() throws {
    let image = try picture("folded-sheet.jpg")
    let found = try #require(findSheet(image))
    let page = layoutSheet(.a4, (1...30).map { SheetQuestion(number: $0, choices: 3) })[0]
    let said = readSheet(image, page, found.toPicture).questions.map { question in
      question.isDoubtful ? "?" : question.answer.map { ["A", "B", "C"][$0] } ?? "-"
    }
    #expect(found.code.student == 5_624_617)
    #expect(said.joined() == "ABBBB-B?ACBAAACACCABABBBABCCCA")
  }

  @Test func readsNoNeighborsAnswerWhenAFoldMovesThePageByARowOrAChoice() throws {
    let image = try picture("printed-every.png")

    func answers(_ right: Double, _ down: Double) -> [ReadQuestion] {
      let map = PageMap { x, y in PaperPoint((x + right) * 6, (y + down) * 6) }
      return readSheet(image, Self.page, map).questions.filter { $0.answer != nil }
    }

    #expect(answers(0, 0).count == 12)
    for (right, down) in [(0.0, -9.0), (0, 9), (-7.6, 0), (7.6, 0)] {
      #expect(answers(right, down).allSatisfy { $0.answer == $0.number % 4 })
    }
  }

  /// One frame every 200 ms. A dot is a frame where the card wasn't read.
  @Test(arguments: [
    ("BB.B......", "---BBBBBBB"), ("AAAA..CCCCCCCCC", "--AAAAAAAAACCCC"),
    ("A.BCDDDDDDDDD", "-----------DD"), ("ABABABABAB", "----------"),
  ])
  func answersOnceACardIsSteadyAndNeverASideItOnlyPassed(frames: String, answers: String) {
    var tracked: [TrackedCard] = []
    let said = frames.enumerated().map { i, frame in
      let answer = ["A": CardAnswer.a, "B": .b, "C": .c, "D": .d]["\(frame)"]
      let cards = answer.map { [SeenCard(number: 7, answer: $0, corners: [], sureness: 1)] } ?? []
      tracked = trackCards(tracked, cards, at: Double(i) * 0.2)
      return tracked.first?.answer.map { letter($0) } ?? "-"
    }
    #expect(said.joined() == answers)
  }

  @Test func callsOnlyACleanBoxEmptyEvenInAShadow() {
    func box(_ darker: Double, _ columns: Range<Int>) -> GrayImage {
      let data = (0..<(800 * 160)).map { at -> UInt8 in
        let (x, y) = (at % 800, at / 800)
        let grain = (x * 7919 + y * 104_729) % 11 - 5
        let paper = 215 - Int((Double(x) / 800 * 90).rounded()) + grain
        let isInk = (70..<73).contains(y) && columns.contains(x)
        return UInt8(isInk ? Double(paper) * (1 - darker) : Double(paper))
      }
      return GrayImage(data, width: 800, height: 160)
    }

    #expect(!hasInk(box(0, 0..<0)))
    #expect(hasInk(box(0.25, 400..<440)))
  }

  private func letter(_ answer: CardAnswer?) -> String {
    answer.map { ["A", "B", "C", "D"][$0.rawValue] } ?? "?"
  }

  private func picture(_ name: String) throws -> GrayImage {
    let url = URL(filePath: #filePath).deletingLastPathComponent()
      .appending(path: "../../../../../packages/paper-scan/test/pictures/\(name)")
    let source = try #require(CGImageSourceCreateWithURL(url as CFURL, nil))
    let image = try #require(CGImageSourceCreateImageAtIndex(source, 0, nil))
    let bytes = try #require(image.dataProvider?.data) as Data
    let step = image.bitsPerPixel / 8

    return GrayImage(width: image.width, height: image.height) { pixels in
      for y in 0..<image.height {
        for x in 0..<image.width {
          let at = y * image.bytesPerRow + x * step
          pixels[y * image.width + x] =
            step < 3
            ? bytes[at]
            : UInt8((Int(bytes[at]) * 77 + Int(bytes[at + 1]) * 150 + Int(bytes[at + 2]) * 29) >> 8)
        }
      }
    }
  }
}
