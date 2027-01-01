/// The sizes a sheet is printed on.
public enum PaperSize: String, CaseIterable, Codable, Hashable, Sendable {
  case a4, letter
}

/// Either `choices` to mark or, in `boxHeight` millimeters, room to write.
public struct SheetQuestion: Codable, Hashable, Sendable {
  public let number: Int
  public let choices: Int?
  public let boxHeight: Double?
  /// Room for the question's own words, in millimeters. Without it, only the answer is printed.
  public let wordsHeight: Double?

  public init(
    number: Int, choices: Int? = nil, boxHeight: Double? = nil, wordsHeight: Double? = nil
  ) {
    self.number = number
    self.choices = choices
    self.boxHeight = boxHeight
    self.wordsHeight = wordsHeight
  }

  fileprivate var standsInColumn: Bool { boxHeight == nil && (wordsHeight ?? 0) == 0 }
}

/// In millimeters from the page's top left, as everything about a page is.
// copied-on-purpose: a type of its own, so a page's millimeters never pass for a picture's shares.
public struct PaperBox: Hashable, Sendable {
  public let x: Double
  public let y: Double
  public let width: Double
  public let height: Double

  public init(x: Double, y: Double, width: Double, height: Double) {
    self.x = x
    self.y = y
    self.width = width
    self.height = height
  }
}

/// The middle of each of a question's bubbles.
public struct BubbleRow: Hashable, Sendable {
  public let number: Int
  public let bubbles: [PaperPoint]
}

public struct WrittenBox: Hashable, Sendable {
  public let number: Int
  public let box: PaperBox
}

/// What's on every page of one kind of paper.
public struct SheetFrame: Hashable, Sendable {
  public let paper: PaperSize
  public let width: Double
  public let height: Double
  public let code: PaperBox
  /// Between the corner and the code: whose sheet it is.
  public let header: PaperBox
  public let corners: [PaperBox]
}

public struct SheetPage: Hashable, Sendable {
  public let page: Int
  public let frame: SheetFrame
  public let bubbles: [BubbleRow]
  public let written: [WrittenBox]
}

let bubbleRadius = 2.4
let codeColumns = 14
let codeRows = 12
let rowHeight = 9.0
let bubbleStep = 7.6

/// Far enough in for printers that can't reach a page's edge.
private let edge = 9.0
private let corner = 10.0
private let gap = 4.0
private let codeCell = 1.8
private let headerHeight = Double(codeRows) * codeCell
private let bodyTop = edge + headerHeight + 2 * gap
private let bodyEdge = edge + 3
private let numberWidth = 9.0
private let columnGap = 10.0
private let maxColumns = 3
private let blockGap = 5.0

private struct Placed {
  var bubbles: [BubbleRow] = []
  var written: [WrittenBox] = []
}

private struct Cursor {
  let frame: SheetFrame
  var pages = [Placed()]
  var y = bodyTop

  var bottom: Double { frame.height - edge - corner - gap }

  init(_ frame: SheetFrame) { self.frame = frame }

  mutating func startPage() {
    pages.append(Placed())
    y = bodyTop
  }
}

/// As many pages as the questions need, and up to 60 short ones on a page. Whoever prints and whoever
/// reads lay out the same questions, so a printed sheet's layout never changes.
public func layoutSheet(_ paper: PaperSize, _ questions: [SheetQuestion]) -> [SheetPage] {
  let frame = sheetFrame(paper)
  let blocks = splitBlocks(questions)
  let attempts = (1...maxColumns).lazy.map { placeBlocks(blocks, frame, columns: $0) }
  let placed =
    attempts.first { $0.count == 1 } ?? placeBlocks(blocks, frame, columns: maxColumns)

  return placed.enumerated().map {
    SheetPage(page: $0 + 1, frame: frame, bubbles: $1.bubbles, written: $1.written)
  }
}

/// Questions with no words stand in columns together. Any other is a block of its own.
private func splitBlocks(_ questions: [SheetQuestion]) -> [[SheetQuestion]] {
  var blocks: [[SheetQuestion]] = []
  var isInColumns = false

  for question in questions {
    if question.standsInColumn, isInColumns {
      blocks[blocks.count - 1].append(question)
    } else {
      blocks.append([question])
    }

    isInColumns = question.standsInColumn
  }

  return blocks
}

private func placeBlocks(_ blocks: [[SheetQuestion]], _ frame: SheetFrame, columns: Int) -> [Placed]
{
  var cursor = Cursor(frame)

  for block in blocks {
    if block[0].standsInColumn {
      placeAnswers(&cursor, block, columns: columns)
    } else {
      placeOne(&cursor, block[0])
    }
  }

  return cursor.pages
}

private func placeAnswers(_ cursor: inout Cursor, _ questions: [SheetQuestion], columns: Int) {
  let width = numberWidth + bubbleStep * Double(questions.map { $0.choices ?? 0 }.max() ?? 0)
  let wide = Double(columns) * width + Double(columns - 1) * columnGap
  let start = columns == 1 ? bodyEdge : (cursor.frame.width - wide) / 2
  var next = 0

  while next < questions.count {
    let left = questions.count - next
    let rows = min(
      Int(((cursor.bottom - cursor.y) / rowHeight).rounded(.down)),
      (left + columns - 1) / columns)

    if rows < 1 {
      cursor.startPage()
      continue
    }

    for (i, question) in questions[next...].prefix(rows * columns).enumerated() {
      let x = start + Double(i / rows) * (width + columnGap)
      cursor.pages[cursor.pages.count - 1].bubbles.append(
        bubbleRow(question, x: x + numberWidth, y: cursor.y + Double(i % rows) * rowHeight))
    }

    next += rows * columns
    cursor.y += Double(rows) * rowHeight + blockGap
  }
}

private func placeOne(_ cursor: inout Cursor, _ question: SheetQuestion) {
  let wordsHeight = max(question.wordsHeight ?? 0, rowHeight)
  let height = wordsHeight + (question.boxHeight ?? 0)
  if height > cursor.bottom - cursor.y { cursor.startPage() }
  let width = cursor.frame.width - 2 * bodyEdge
  let page = cursor.pages.count - 1

  if let boxHeight = question.boxHeight {
    cursor.pages[page].written.append(
      WrittenBox(
        number: question.number,
        box: PaperBox(x: bodyEdge, y: cursor.y + wordsHeight, width: width, height: boxHeight)))
    cursor.y += height + blockGap
  } else {
    let answers = Double(question.choices ?? 0) * bubbleStep
    cursor.pages[page].bubbles.append(
      bubbleRow(question, x: bodyEdge + width - answers, y: cursor.y))
    cursor.y += height
  }
}

private func bubbleRow(_ question: SheetQuestion, x: Double, y: Double) -> BubbleRow {
  BubbleRow(
    number: question.number,
    bubbles: (0..<(question.choices ?? 0)).map {
      PaperPoint(x + (Double($0) + 0.5) * bubbleStep, y + rowHeight / 2)
    })
}

func sheetFrame(_ paper: PaperSize) -> SheetFrame {
  let (width, height) = paper == .a4 ? (210, 297) : (215.9, 279.4)
  let right = width - edge - corner
  let low = height - edge - corner
  let codeWidth = Double(codeColumns) * codeCell
  let codeX = right - gap - codeWidth
  let headerX = edge + corner + gap

  return SheetFrame(
    paper: paper, width: width, height: height,
    code: PaperBox(x: codeX, y: edge, width: codeWidth, height: headerHeight),
    header: PaperBox(x: headerX, y: edge, width: codeX - gap - headerX, height: headerHeight),
    corners: [(edge, edge), (right, edge), (right, low), (edge, low)].map {
      PaperBox(x: $0, y: $1, width: corner, height: corner)
    })
}
