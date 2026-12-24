private let maxPixels = 4_000_000

/// `corners` are the top left, top right, bottom right and bottom left of the mark as it was printed.
struct Mark {
  let corners: [PaperPoint]
  let index: Int
  let sureness: Double
}

func findMarks(_ book: PatternBook, _ image: GrayImage) -> [Mark] {
  var small = image
  var scale = 1.0

  while small.width * small.height > maxPixels {
    small = halve(small)
    scale *= 2
  }

  var marks: [Mark] = []

  walkOutlines(findDarkPixels(small), width: small.width, height: small.height) { outline in
    for guess in guessSquares(simplify(outline)) {
      let square = guess.map {
        PaperPoint(($0.x + 0.5) * scale - 0.5, ($0.y + 0.5) * scale - 0.5)
      }
      if marks.contains(where: { $0.sureness > 0.8 && overlaps($0.corners, square) }) { continue }
      guard let corners = fitSquare(image, square), let mark = readPattern(book, corners, image)
      else {
        continue
      }

      if let same = marks.firstIndex(where: { overlaps($0.corners, mark.corners) }) {
        if mark.sureness > marks[same].sureness { marks[same] = mark }
      } else {
        marks.append(mark)
      }
    }
  }

  return marks
}

private func overlaps(_ one: [PaperPoint], _ other: [PaperPoint]) -> Bool {
  distance(middle(one), middle(other)) < distance(one[0], one[1]) / 2
}

private func middle(_ corners: [PaperPoint]) -> PaperPoint {
  let count = Double(corners.count)
  return PaperPoint(
    corners.reduce(0) { $0 + $1.x } / count, corners.reduce(0) { $0 + $1.y } / count)
}
