import Foundation

private let cornerBook = PatternBook(cornerPatterns)

/// One corner can be under a thumb.
private let minCorners = 3

public struct FoundSheet: Sendable {
  public let code: SheetCode
  public let toPicture: PageMap
}

public struct ReadSheet: Sendable {
  public let questions: [ReadQuestion]
}

/// Which sheet is in the picture and where, or nil while there's none to be sure of.
public func findSheet(_ image: GrayImage) -> FoundSheet? {
  // Two of one corner means two sheets, and a guess between them could mix up two students.
  let found = Dictionary(grouping: findMarks(cornerBook, image), by: \.index).values
    .compactMap { $0.count == 1 ? $0[0] : nil }.sorted { $0.index < $1.index }
  guard found.count >= minCorners else { return nil }

  for paper in PaperSize.allCases {
    let frame = sheetFrame(paper)

    // A code can be read as if it were on the other paper, where the bubbles would be off.
    if let toPicture = PageMap(frame.corners, found),
      let code = readCode(image, frame.code, toPicture), code.paper == paper
    {
      return FoundSheet(code: code, toPicture: toPicture)
    }
  }

  return nil
}

public func readSheet(_ image: GrayImage, _ page: SheetPage, _ toPicture: PageMap) -> ReadSheet {
  guard !page.bubbles.isEmpty else { return ReadSheet(questions: []) }
  return ReadSheet(
    questions: readBubbles(image, page, alignRows(image, page.bubbles, toPicture), toPicture))
}

private let cutPixelsPerMM = 8.0

/// What's in a box, cut out straight.
public func cutOut(_ image: GrayImage, _ box: PaperBox, _ toPicture: PageMap) -> GrayImage {
  let width = roundUp(box.width * cutPixelsPerMM)
  let height = roundUp(box.height * cutPixelsPerMM)

  return GrayImage(width: width, height: height) { pixels in
    for y in 0..<height {
      for x in 0..<width {
        let point = toPicture.at(
          box.x + (Double(x) + 0.5) / cutPixelsPerMM, box.y + (Double(y) + 0.5) / cutPixelsPerMM)
        pixels[y * width + x] = UInt8(image.sample(point.x, point.y))
      }
    }
  }
}

/// Left of the bubbles, so a person knows which row they look at.
private let pieceNumber = 10.0

/// With a little of the rows above and below, as an eye needs.
private let pieceHeight = rowHeight * 1.3

/// The row itself, cut out for a person to look at.
public func cutRow(_ image: GrayImage, _ row: BubbleRow, _ toPicture: PageMap) -> GrayImage {
  let first = row.bubbles[0]
  let last = row.bubbles[row.bubbles.count - 1]
  return cutOut(
    image,
    PaperBox(
      x: first.x - pieceNumber, y: first.y - pieceHeight / 2,
      width: last.x - first.x + pieceNumber + rowHeight, height: pieceHeight), toPicture)
}

/// Shade changes slowly across a page, so each small square is judged against its own paper.
private let square = 24

/// The box's own printed edge, and what a tilted page lets in of it.
private let edgeShare = 0.08

/// How much darker than its paper a pixel is before it could be a pencil's.
private let darker = 0.14

/// A single letter covers far more than this.
private let leastShare = 0.0004

/// Whether anyone wrote in a box cut out of a sheet. It says no only to one that's clean: a doubt is
/// somebody's answer until a person looks at it.
public func hasInk(_ image: GrayImage) -> Bool {
  let edge = Int((Double(min(image.width, image.height)) * edgeShare).rounded(.up))
  let (right, bottom) = (image.width - edge, image.height - edge)
  var dark = 0
  var seen = 0

  for top in stride(from: edge, to: bottom, by: square) {
    for start in stride(from: edge, to: right, by: square) {
      let rows = top..<min(top + square, bottom)
      let columns = start..<min(start + square, right)
      var counts = [Int](repeating: 0, count: 256)
      for y in rows { for x in columns { counts[image[y * image.width + x]] += 1 } }
      let size = rows.count * columns.count
      let paper = Double(value(counts, at: Int(Double(size) * 0.75)))
      for value in counts.indices where Double(value) < paper * (1 - darker) {
        dark += counts[value]
      }
      seen += size
    }
  }

  return seen > 0 && Double(dark) / Double(seen) > leastShare
}

/// The value in place `index` if each were written down in order.
private func value(_ counts: [Int], at index: Int) -> Int {
  var before = 0

  return counts.indices.first { value in
    before += counts[value]
    return before > index
  } ?? 0
}
