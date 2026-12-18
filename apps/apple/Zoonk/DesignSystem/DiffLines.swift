import SwiftUI

/// Main's `DiffLines`: a change line by line, each side tinted and named for VoiceOver.
struct DiffLines: View {
  enum Kind {
    case added
    case context
    case removed
    case result
  }

  struct Line {
    let kind: Kind
    let text: RichInline

    init(_ kind: Kind, _ text: RichInline) {
      self.kind = kind
      self.text = text
    }

    init(_ kind: Kind, _ text: String) {
      self.init(kind, RichInline(text: AttributedString(text)))
    }
  }

  let lines: [Line]
  /// What VoiceOver calls an added or a result line.
  let added: Text
  var removed: Text?
  var face = TypeStyle.Face.mono

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    let style = TypeStyle.diff.withFace(face)
    // A line's own leading, which `typeStyle` gives only between wrapped lines.
    let leading = style.rowGap(dynamicTypeSize) / 2

    VStack(alignment: .leading, spacing: 0) {
      ForEach(Array(lines.enumerated()), id: \.offset) { index, line in
        row(line)
          .padding(.horizontal, 12)
          // The box's room is the first and last lines', so a tinted line reaches the box's edge.
          .padding(.top, (index == 0 ? 5 : 1) + leading)
          .padding(.bottom, (index == lines.count - 1 ? 5 : 1) + leading)
          .frame(maxWidth: .infinity, alignment: .leading)
          .background(Self.tint(line.kind))
      }
    }
    .typeStyle(style)
    .clipShape(.rect(cornerRadius: Radius.lg))
    .overlay {
      RoundedRectangle(cornerRadius: Radius.lg).strokeBorder(Color.border)
    }
  }

  private func row(_ line: Line) -> some View {
    HStack(alignment: .firstTextBaseline, spacing: 0) {
      // A plain line keeps the sign's room, so every line's text starts in one column.
      Text(verbatim: Self.sign(line.kind))
        .opacity(line.kind == .context ? 0 : 1)
      RichInlineText(line.text)
    }
    .foregroundStyle(Self.color(line.kind))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(label(line.kind) ?? Text(line.text.said))
    .accessibilityValue(label(line.kind) == nil ? "" : line.text.said)
  }

  private func label(_ kind: Kind) -> Text? {
    switch kind {
    case .added, .result: added
    case .removed: removed
    case .context: nil
    }
  }

  private static func sign(_ kind: Kind) -> String {
    switch kind {
    case .added: "+ "
    case .removed: "− "
    case .result, .context: "✓ "
    }
  }

  private static func color(_ kind: Kind) -> Color {
    switch kind {
    case .added, .result: .successText
    case .removed: .destructiveText
    case .context: .mutedForeground
    }
  }

  private static func tint(_ kind: Kind) -> Color {
    switch kind {
    case .added, .result: Color.success.opacity(0.12)
    case .removed: Color.destructive.opacity(0.12)
    case .context: .clear
    }
  }
}
