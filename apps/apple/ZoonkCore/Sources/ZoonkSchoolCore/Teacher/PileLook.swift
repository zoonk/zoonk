import Foundation

public struct ReadRow: Sendable {
  public let number: Int
  /// The filled bubble, from the first. Nil for a blank or a doubt.
  public let answer: Int?
  public let isDoubtful: Bool
  /// Where each one is in the frame.
  public let bubbles: [PaperPoint]
  /// How dark each was read, from 0, clean paper, to 1, solid ink.
  public let marks: [Double]

  public init(
    number: Int, answer: Int?, isDoubtful: Bool, bubbles: [PaperPoint], marks: [Double] = []
  ) {
    self.number = number
    self.answer = answer
    self.isDoubtful = isDoubtful
    self.bubbles = bubbles
    self.marks = marks
  }
}

/// What a page's picture is cut into, once, when it's settled: most frames never are.
public protocol PageCuts: Sendable {
  /// What's in each box to write in, by its number, as a picture to send. Nil for an empty one.
  func written() -> [Int: Data?]
  /// The top of a sheet printed with no name, where its student wrote one.
  func nameStrip() -> GrayImage?
}

/// One page of one student's sheet, as a frame shows it.
public struct SheetReading: Sendable {
  public let sheet: Int
  public let page: Int
  public let variant: String
  public let rows: [ReadRow]
  /// The page's corners in the frame.
  public let outline: [PaperPoint]
  let cuts: any PageCuts

  public init(
    sheet: Int, page: Int, variant: String, rows: [ReadRow], outline: [PaperPoint],
    cuts: any PageCuts
  ) {
    self.sheet = sheet
    self.page = page
    self.variant = variant
    self.rows = rows
    self.outline = outline
    self.cuts = cuts
  }

  var key: [Int] { [sheet, page] }
  var doubts: Int { rows.count(where: \.isDoubtful) }

  fileprivate func saysTheSame(as other: SheetReading) -> Bool {
    doubts == 0 && other.doubts == 0
      && rows.indices.allSatisfy {
        other.rows.indices.contains($0) && other.rows[$0].answer == rows[$0].answer
      }
  }
}

/// One page of a sheet, read.
public struct PageRead: Sendable {
  public let sheet: Int
  public let page: Int
  public let variant: String
  /// By question. A nil choice is a blank.
  public internal(set) var choices: [Int: Int?]
  /// The questions whose two marks were both meant.
  public internal(set) var both: Set<Int> = []
  /// By question. A nil picture is an empty box.
  public let pictures: [Int: Data?]
  public let nameStrip: GrayImage?

  public init(
    sheet: Int, page: Int, variant: String, choices: [Int: Int?], pictures: [Int: Data?] = [:],
    nameStrip: GrayImage? = nil
  ) {
    self.sheet = sheet
    self.page = page
    self.variant = variant
    self.choices = choices
    self.pictures = pictures
    self.nameStrip = nameStrip
  }
}

/// A row nobody could be sure of.
public struct Doubt: Sendable {
  public let number: Int
  /// How dark each choice was read, from 0 to 1 against the darkest of the row, since some children
  /// barely press. One too light to see is clean.
  public let shades: [Double]

  init(number: Int, marks: [Double]) {
    self.number = number
    let darkest = marks.max() ?? 0
    shades = marks.map { darkest > 0 && $0 / darkest >= 0.12 ? $0 / darkest : 0 }
  }
}

public struct SettledPage: Sendable {
  public internal(set) var read: PageRead
  public internal(set) var doubts: [Doubt]

  public init(read: PageRead, doubts: [Doubt] = []) {
    self.read = read
    self.doubts = doubts
  }

  /// Nobody touched it: a spare, the sheet of someone who wasn't there, or a test handed in blank.
  public var isUntouched: Bool {
    doubts.isEmpty && read.choices.values.allSatisfy { $0 == nil }
      && read.pictures.values.allSatisfy { $0 == nil }
  }

  /// The clearest of several frames, with every row they don't agree on left to a person. A scanner's
  /// picture is all there is to go by, so it's settled alone.
  public init(_ first: SheetReading, _ others: [SheetReading] = []) {
    let readings = [first] + others
    let best = others.reduce(first) { $1.doubts < $0.doubts ? $1 : $0 }
    let doubts = best.rows.indices.filter { index in
      best.rows[index].isDoubtful
        || readings.contains { one in
          one.rows.indices.contains(index) && !one.rows[index].isDoubtful
            && one.rows[index].answer != best.rows[index].answer
        }
    }
    read = PageRead(
      sheet: best.sheet, page: best.page, variant: best.variant,
      choices: Dictionary(best.rows.map { ($0.number, $0.answer) }) { $1 },
      pictures: best.cuts.written(), nameStrip: best.cuts.nameStrip())
    self.doubts = doubts.map {
      let row = best.rows[$0]
      return Doubt(number: row.number, marks: row.marks)
    }
  }
}

/// What's held in front of the camera, over its last few frames. Another sheet, or another page, starts
/// over.
public struct PileLook: Sendable {
  /// Two frames that say the same are an answer. After this many that don't, a person looks.
  private static let framesToSettle = 5

  private var readings: [SheetReading] = []

  public init() {}

  /// One more frame, settled as soon as two agree on every row, or by a person once a few don't.
  public mutating func add(_ reading: SheetReading) -> SettledPage? {
    if readings.last?.key != reading.key { readings = [] }
    let agrees = readings.contains { $0.saysTheSame(as: reading) }
    readings.append(reading)

    if agrees {
      readings = []
      return SettledPage(reading)
    }

    guard readings.count == Self.framesToSettle else { return nil }
    defer { readings = [] }
    return SettledPage(readings[0], Array(readings.dropFirst()))
  }

  public mutating func forget() { readings = [] }
}

/// What one picture shows.
public enum SeenPaper: Sendable {
  case nothing
  /// A sheet of a test that isn't this one, by the number it was printed with.
  case otherTest(Int)
  /// Settled once, when enough frames of it were seen.
  case sheet(SheetReading, SettledPage?)
}

/// Reads one test's sheets, a picture at a time.
public final class PileReader: @unchecked Sendable {
  /// Sheets printed with no name start here, as the web's `FIRST_BLANK`.
  private static let firstBlank = 10_000

  private let paper: PilePaper
  /// To the picture that's sent.
  private let encode: @Sendable (GrayImage) -> Data?
  /// The camera's thread reads and the screen's asks to read again.
  private let lock = NSLock()
  private var look = PileLook()
  /// The page just read, until another comes or this one leaves the camera.
  private var resting: [Int]?

  public init(_ paper: PilePaper, encode: @escaping @Sendable (GrayImage) -> Data?) {
    self.paper = paper
    self.encode = encode
  }

  /// The page in sight goes back on the pile, to be read again.
  public func readAgain() { lock.withLock { resting = nil } }

  public func read(_ image: GrayImage) -> SeenPaper {
    let seen = find(image)

    return lock.withLock {
      guard case .sheet(let reading, _) = seen else {
        resting = nil
        look.forget()
        return seen
      }

      guard resting != reading.key, let settled = look.add(reading) else { return seen }
      resting = reading.key
      return .sheet(reading, settled)
    }
  }

  /// One page of a scanner's file, which is all there is to go by.
  public func readStill(_ image: GrayImage) -> SettledPage? {
    if case .sheet(let reading, _) = find(image) { SettledPage(reading) } else { nil }
  }

  private func find(_ image: GrayImage) -> SeenPaper {
    guard let found = findSheet(image) else { return .nothing }
    let code = found.code
    guard code.test == paper.pile.number else { return .otherTest(code.test) }
    let variant = Unicode.Scalar(UInt32(code.version)).map { String(Character($0)) } ?? ""
    guard let page = paper.pages[variant]?.first(where: { $0.page == code.page }) else {
      return .nothing
    }

    let (width, height) = (page.frame.width, page.frame.height)
    let reading = SheetReading(
      sheet: code.student, page: code.page, variant: variant,
      rows: readSheet(image, page, found.toPicture).questions.map {
        ReadRow(
          number: $0.number, answer: $0.answer, isDoubtful: $0.isDoubtful,
          bubbles: $0.bubbles.map(\.place), marks: $0.bubbles.map(\.darkness))
      },
      outline: [(0, 0), (width, 0), (width, height), (0, height)].map {
        found.toPicture.at($0, $1)
      },
      cuts: Cuts(
        image: image, page: page, toPicture: found.toPicture,
        isNameless: code.student >= Self.firstBlank, encode: encode))
    return .sheet(reading, nil)
  }

  private struct Cuts: PageCuts {
    let image: GrayImage
    let page: SheetPage
    let toPicture: PageMap
    let isNameless: Bool
    let encode: @Sendable (GrayImage) -> Data?

    func written() -> [Int: Data?] {
      Dictionary(
        page.written.map { box in
          let picture = cutOut(image, box.box, toPicture)
          return (box.number, hasInk(picture) ? encode(picture) : nil)
        }
      ) { $1 }
    }

    func nameStrip() -> GrayImage? {
      isNameless ? cutOut(image, page.frame.header, toPicture) : nil
    }
  }
}
