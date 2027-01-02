import SwiftUI

extension View {
  func codeColors(_ code: String, language: String?) -> some View {
    modifier(CodeFieldColors(lines: CodeHighlight.lines(of: code, language: language)))
  }
}

private struct CodeFieldColors: ViewModifier {
  let lines: [[CodeHighlight.Token]]

  @Environment(\.dynamicTypeSize) private var size
  @Environment(\.legibilityWeight) private var legibility

  func body(content: Content) -> some View {
    let gutter = TypeStyle.code.width(
      of: String(lines.count), dynamicTypeSize: size, legibility: legibility)
    let rowHeight = TypeStyle.code.rowHeight(size)
    let gap = TypeStyle.code.rowGap(size)

    content
      .foregroundStyle(.clear)
      .tint(Color(.foreground))
      .padding(.leading, gutter + 6)
      .background(alignment: .topLeading) {
        VStack(alignment: .leading, spacing: gap) {
          ForEach(Array(lines.enumerated()), id: \.offset) { index, tokens in
            HStack(alignment: .firstTextBaseline, spacing: 6) {
              Text(verbatim: String(index + 1))
                .foregroundStyle(.mutedForeground)
                .frame(width: gutter, alignment: .trailing)
              Text(colored(tokens))
                .frame(maxWidth: .infinity, alignment: .leading)
                .fixedSize(horizontal: false, vertical: true)
            }
            .overlay(alignment: .leading) {
              ContinuationMarks(rowHeight: rowHeight)
                .frame(width: gutter)
                .padding(.vertical, -gap / 2)
            }
          }
        }
        .accessibilityHidden(true)
      }
      .environment(\.layoutDirection, .leftToRight)
  }

  private func colored(_ tokens: [CodeHighlight.Token]) -> AttributedString {
    tokens.reduce(into: AttributedString()) { text, token in
      text += CodeHighlight.styled(token.text, token.kind)
    }
  }
}
