/// Main's `listFolds`: the lines of a long file that a screen isn't about, when it marks the ones it
/// is, from 1.
public enum CodeFolds {
  /// What a screen shows of a file without anyone scrolling it.
  private static let mostOpen = 18
  /// Lines around a part, to know where it goes.
  private static let around = 3
  /// Under this, a fold saves less than it takes.
  private static let leastFolded = 4

  public static func list(count: Int, marked: [ClosedRange<Int>]) -> [ClosedRange<Int>] {
    guard count > mostOpen, !marked.isEmpty else { return [] }

    let starts = [1] + marked.map { $0.upperBound + around + 1 }
    let ends = marked.map { $0.lowerBound - around - 1 } + [count]

    return zip(starts, ends).compactMap { from, to in
      to - from + 1 >= leastFolded ? from...to : nil
    }
  }
}
