import SwiftUI

/// How many things a path has, and which are done.
struct PathDots: View {
  let done: Int
  let of: Int

  @ScaledMetric(relativeTo: .footnote) private var side = 8.0

  var body: some View {
    HStack(spacing: side / 2) {
      ForEach(0..<of, id: \.self) { index in
        if index < done {
          Circle().fill(.success).frame(width: side, height: side)
        } else {
          Circle().strokeBorder(Color(.foreground).opacity(0.3), lineWidth: 1.5)
            .frame(width: side, height: side)
        }
      }
    }
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: Self.words(done: done, of: of)))
  }

  static func words(done: Int, of: Int) -> String {
    String(
      localized: "\(done) of \(of) done", table: "Paths",
      comment: "How many of the activities of a learning path are done.")
  }
}
