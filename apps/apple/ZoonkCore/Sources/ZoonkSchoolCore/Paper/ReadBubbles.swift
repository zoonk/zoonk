import Foundation

public enum BubbleState: Hashable, Sendable {
  case doubtful, empty, filled
}

public struct ReadBubble: Sendable {
  /// From 0, clean paper, to 1, solid ink. The printed letter doesn't count.
  public let darkness: Double
  public let place: PaperPoint
  public let state: BubbleState
}

public struct ReadQuestion: Sendable {
  public let number: Int
  /// The one filled choice, counted from 0. Nil when it's blank or a person has to look.
  public let answer: Int?
  public let bubbles: [ReadBubble]
  public let isDoubtful: Bool
}

/// How dark a mark must be next to the sheet's usual one, since some children barely press.
private let filledShare = 0.55
private let maxFilled = 0.24

/// What an eraser leaves, next to the mark that replaced it.
private let erasedShare = 0.5

/// A second mark by the same hand is nearly as dark as the first, stain or not.
private let secondShare = 0.6

/// A mark can leave its circle a little. What's nearly as dark outside as in is a stain.
private let maxOutside = 0.6

/// Clean paper isn't even either. A mark any darker than its unevenness is never called empty.
private let noiseTimes = 3.0
private let minEmpty = 0.02
private let maxEmpty = 0.07

/// On a sheet marked more faintly than this, a row is blank only when it's far cleaner than a mark.
private let clearTimes = 3.0
private let blankShare = 0.25

/// With nothing on the sheet darker than this, nobody wrote on it. The faintest hand's darkest mark is
/// half as dark again, and clean paper stays under it in every photo of the bench.
private let untouched = 0.04

/// Dark paper around a bubble can hide a faint mark inside it.
private let maxAroundBlank = 0.04

private struct Look {
  let darkness: Double
  let isHidden: Bool
  let isMarkedAround: Bool
  let place: PaperPoint
  let seen: Double
}

private struct Limits {
  let blank: Double
  let empty: Double
  let filled: Double
}

func readBubbles(
  _ image: GrayImage, _ page: SheetPage, _ aligned: [AlignedRow], _ toPicture: PageMap
) -> [ReadQuestion] {
  let inkShare = readInkShare(image, page.frame, toPicture)
  let looks = aligned.map { row in row.spots.map { look(image, inkShare, $0) } }
  // Where a whole row can't be seen, its column may be lined up one row off.
  let hidden = Set(
    aligned.indices.filter { looks[$0].allSatisfy(\.isHidden) }.map { aligned[$0].column })
  let marks = withoutLetters(looks.map { $0.map(\.darkness) })
  let everything = withoutLetters(looks.map { $0.map(\.seen) })
  let limits = limits(for: marks)

  return page.bubbles.indices.map { row in
    let isLost = aligned[row].isLost || hidden.contains(aligned[row].column)
    let states = looks[row].indices.map {
      state(looks[row][$0], $0, marks[row], everything[row], limits, isLost: isLost)
    }
    let marked = states.indices.filter { states[$0] == .filled }
    let isDoubtful = marked.count > 1 || states.contains(.doubtful)

    return ReadQuestion(
      number: page.bubbles[row].number, answer: isDoubtful ? nil : marked.first,
      bubbles: states.indices.map {
        ReadBubble(darkness: marks[row][$0], place: looks[row][$0].place, state: states[$0])
      }, isDoubtful: isDoubtful)
  }
}

private func state(
  _ look: Look, _ choice: Int, _ marks: [Double], _ everything: [Double], _ limits: Limits,
  isLost: Bool
) -> BubbleState {
  let darkness = marks[choice]
  let all = everything[choice]
  let darkest = marks.max() ?? 0
  if isLost || look.isHidden || look.isMarkedAround { return .doubtful }
  if darkness >= limits.filled {
    return all - darkness > darkness * maxOutside ? .doubtful : .filled
  }

  // What's taken for a stain can hide a light mark beside it. So it only explains a bubble away next to
  // a clear answer that's far darker, and never makes a row blank.
  let isEmpty =
    darkest >= limits.filled
    ? darkness < max(limits.empty, min(darkest * erasedShare, limits.filled))
      && all < (everything.max() ?? 0) * secondShare
    : darkness <= limits.blank && all <= limits.blank && all - darkness <= maxAroundBlank
  return isEmpty ? .empty : .doubtful
}

private func limits(for levels: [[Double]]) -> Limits {
  let sorted = levels.flatMap(\.self).sorted()

  if (sorted.last ?? 0) <= untouched {
    return Limits(blank: untouched, empty: untouched, filled: untouched * 1.5)
  }

  // At least half the bubbles are empty, since a question has two or more.
  let count = Double(sorted.count)
  let noise = sorted[Int(count * 0.4)] - sorted[Int(count * 0.05)]
  let empty = (noise * noiseTimes).clamped(minEmpty, maxEmpty)
  let marks = levels.compactMap { $0.max() }.filter { $0 > empty }.sorted()
  let usual = marks.isEmpty ? 0 : marks[marks.count >> 1]
  let lightest = marks.isEmpty ? 0 : marks[Int(Double(marks.count) * 0.1)]

  return Limits(
    blank: usual > empty * clearTimes ? empty : min(lightest * blankShare, empty), empty: empty,
    filled: max(min(usual * filledShare, maxFilled), empty * 1.5))
}

private let letterSpread = 0.03

/// Most bubbles are empty, so a letter's low readings are the letter alone. Letters are about as dark
/// as each other, which holds even when a student marked one of them in every row.
private func withoutLetters(_ rows: [[Double]]) -> [[Double]] {
  let low = (0..<(rows.map(\.count).max() ?? 0)).map { choice in
    let seen = rows.compactMap { $0.indices.contains(choice) ? $0[choice] : nil }.sorted()
    return seen[Int(Double(seen.count) * 0.25)]
  }
  let lightest = low.min() ?? 0
  return rows.map { row in
    row.indices.map { row[$0] - min(low[$0], lightest + letterSpread) }
  }
}

private let gridSteps = 4
private let gridWidth = 2 * gridSteps + 1
private let gridRadius = bubbleRadius * 0.78
private let ringPoints = 16

private let inBubble = (0..<(gridWidth * gridWidth)).map {
  PaperPoint(
    Double($0 % gridWidth - gridSteps) / Double(gridSteps) * gridRadius,
    Double($0 / gridWidth - gridSteps) / Double(gridSteps) * gridRadius)
}.filter { hypotenuse($0.x, $0.y) <= gridRadius }
private let onLine = ring(bubbleRadius)
private let around = ring(bubbleRadius + 0.75) + ring(bubbleRadius + 1.15)

private func ring(_ radius: Double) -> [PaperPoint] {
  (0..<ringPoints).map {
    let angle = 2 * Double.pi * Double($0) / Double(ringPoints)
    return PaperPoint(cos(angle) * radius, sin(angle) * radius)
  }
}

/// A circle drawn around a bubble, or a mark that missed it, asks for a person.
private let aroundDarkness = 0.3
private let maxAroundShare = 0.4

/// Most of a bubble's own line must show, or it's hidden, folded or somewhere else.
private let minLineShare = 0.7
private let minLineDarkness = 0.12

private func look(_ image: GrayImage, _ inkShare: Double, _ spot: Spot) -> Look {
  func brightness(_ place: PaperPoint) -> Double {
    let point = spot.point(place.x, place.y)
    return image.sample(point.x, point.y)
  }

  let near = around.map(brightness)
  let paper = near.sorted()[Int(Double(near.count) * 0.7)]
  let reach = max(paper * (1 - inkShare), 1)
  func darkness(_ value: Double) -> Double { ((paper - value) / reach).clamped(0, 1) }

  let inside = inBubble.map { darkness(brightness($0)) }
  let outside = near.map(darkness)
  let line = onLine.map { darkness(brightness($0)) }
  let seen = inside.reduce(0, +) / Double(inside.count)

  return Look(
    // A stain or a neighbor's long tick runs on outside the circle, and a mark mostly doesn't.
    darkness: seen - outside.reduce(0, +) / Double(outside.count),
    isHidden: share(of: line, over: minLineDarkness) < minLineShare,
    isMarkedAround: share(of: outside, over: aroundDarkness) > maxAroundShare, place: spot.middle,
    seen: seen)
}

private func share(of values: [Double], over limit: Double) -> Double {
  Double(values.count { $0 > limit }) / Double(values.count)
}

private let inkSpots = [0.2, 0.35, 0.5, 0.65, 0.8]

private func readInkShare(_ image: GrayImage, _ frame: SheetFrame, _ toPicture: PageMap) -> Double {
  let shares = frame.corners.map { box in
    func brightness(_ across: Double, _ down: Double) -> Double {
      let point = toPicture.at(box.x + across * box.width, box.y + down * box.height)
      return image.sample(point.x, point.y)
    }

    let ink = inkSpots.flatMap { [brightness($0, 1 / 12), brightness($0, 11 / 12)] }
    let paper = inkSpots.flatMap { [brightness($0, -0.09), brightness($0, 1.09)] }
    return median(ink) / max(median(paper), 1)
  }

  return min(median(shares), 0.7)
}
