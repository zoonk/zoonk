import SwiftUI

/// Main's `BigQuantity` in a sentence: the strong run (Markdown `**…**`) is the figure, in `figure`
/// and the foreground color, and the rest are muted words beside it at the quantity's unit size
/// ("**16%** prepared", "**347** days left"), so a translation places the number where its language
/// does.
struct FigureLine: View {
  let text: AttributedString
  var figure: TypeStyle = .momentReadout

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  init(_ text: AttributedString, figure: TypeStyle = .momentReadout) {
    self.text = text
    self.figure = figure
  }

  var body: some View {
    var environment = EnvironmentValues()
    environment.dynamicTypeSize = dynamicTypeSize
    environment.legibilityWeight = legibilityWeight
    let figureFont = figure.font(in: environment)
    let wordsFont = BigQuantity.unitFont(
      dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight, beside: figure)

    return text.runs[\.inlinePresentationIntent].reduce(Text(verbatim: "")) { line, run in
      let (intent, range) = run
      var piece = AttributedString(text[range])
      piece.inlinePresentationIntent = nil

      return intent?.contains(.stronglyEmphasized) == true
        ? Text("\(line)\(Text(piece).font(figureFont).foregroundStyle(Color(.foreground)))")
        : Text("\(line)\(Text(piece).font(wordsFont).foregroundStyle(.mutedForeground))")
    }
  }
}
