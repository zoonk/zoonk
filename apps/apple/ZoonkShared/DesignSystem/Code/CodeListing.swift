import SwiftUI
import UIKit

/// Where code sits: `inset` flush in an activity's card, `panel` on its own muted panel, in text.
enum CodeFrameVariant {
  case inset, panel
}

extension EnvironmentValues {
  /// A narrow frame wraps a program's lines; a wider one keeps their shape and scrolls sideways.
  @Entry fileprivate var codeWraps = true
  /// The ground under a scrolling program's line numbers, which the code scrolls under.
  @Entry fileprivate var codeSurface: Color?
  /// The room a block's own button takes at the end of its first line.
  @Entry fileprivate var codeButtonRoom: CGFloat = 0
}

/// Main's `CodeFrame`: lines of code, read left to right in every language. In a narrow frame each
/// line wraps, its extra rows marked under its number; in a wider one, lines keep their shape and
/// the code scrolls sideways under numbers that stay put. The frame's own width decides, so a
/// program in an iPad's aside or the buddy's panel wraps as one on a phone does.
struct CodeFrame<Content: View>: View {
  var variant = CodeFrameVariant.inset
  /// Its lines wrap in a wide frame too.
  var alwaysWraps = false
  @ViewBuilder let content: Content

  /// Main's `@lg` container width: from it a program keeps its lines' shape.
  private static var keepsShapeFrom: CGFloat { 512 }

  @State private var width: CGFloat = 0
  @State private var gutter: CGFloat = 0

  var body: some View {
    let wraps = alwaysWraps || width < Self.keepsShapeFrom
    // Main's 12 on a panel; at the end, a line's own padding makes up the rest.
    let start: CGFloat = variant == .panel ? 12 : 0
    let end: CGFloat = variant == .panel ? 6 : 0

    Group {
      if wraps {
        lines
          .padding(.leading, start)
          .padding(.trailing, end)
      } else {
        // The start padding stays outside what scrolls, so the numbers stay put at its edge.
        HorizontalScroll(keyboardScroll: true, leadingInset: gutter) {
          lines
            .padding(.trailing, end)
            .frame(minWidth: width - start, alignment: .leading)
            .fixedSize(horizontal: true, vertical: false)
        }
        .padding(.leading, start)
        .onPreferenceChange(CodeGutterKey.self) { gutter = $0 }
        .environment(\.codeSurface, variant == .panel ? .muted : .boxBackground)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .onGeometryChange(for: CGFloat.self) {
      $0.size.width
    } action: {
      width = $0
    }
    .background {
      if variant == .panel {
        RoundedRectangle(cornerRadius: Radius.xl, style: .continuous).fill(.muted)
      }
    }
    .typeStyle(.code)
    .environment(\.codeWraps, wraps)
    .environment(\.layoutDirection, .leftToRight)
  }

  private var lines: some View {
    VStack(alignment: .leading, spacing: 0) {
      content
    }
    .padding(.vertical, variant == .panel ? 6 : 0)
  }
}

/// Main's `CodeLine`: a line of a program, after its number when it has one. Wrapped, an arrow under
/// its number marks each extra row. Its tone starts after its number, which stays put while the code scrolls under it.
/// VoiceOver says `spoken` for the line (`SpokenCode`), in place of its code; a line of fields
/// leaves it out and labels its fields.
struct CodeLine<Content: View>: View {
  enum Tone {
    /// `editable` marks the learner's line around its code, never by moving it: in Python, a moved
    /// line reads as indented.
    case plain, current, editable, error
  }

  let number: Int?
  /// How many digits the program's last line number has, so every number takes the same width.
  let digits: Int
  var tone = Tone.plain
  var highlighted = false
  /// One of the lines that matter: a band behind it, its number included, so lines in a row read as
  /// one, and an edge beside its code.
  var marked = false
  /// What a button at its end copies: the marked lines that start here.
  var copied: String?
  var spoken: String?
  var field = false
  @ViewBuilder let content: Content

  @Environment(\.codeWraps) private var wraps
  @Environment(\.codeSurface) private var surface
  @Environment(\.colorSchemeContrast) private var contrast
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    // Wide enough for an arrow under a one-digit number.
    let gutter =
      max(CGFloat(digits), 1.25) * codeColumn(dynamicTypeSize, legibility: legibilityWeight)
    let rowPadding = TypeStyle.code.rowGap(dynamicTypeSize) / 2

    let baseline =
      field ? CodeLineField.firstBaseline(dynamicTypeSize, legibility: legibilityWeight) : nil
    let band = Color.muted.mix(with: Color(.foreground), by: 0.09)
    let row = HStack(alignment: .firstTextBaseline, spacing: 0) {
      if let number {
        Text(verbatim: "\(number)")
          .foregroundStyle(.mutedForeground)
          .frame(width: gutter, alignment: .trailing)
          .padding(.vertical, rowPadding)
          .padding(.trailing, 6)
          .background { Rectangle().fill(surface.map { marked ? band : $0 } ?? .clear) }
          .background {
            GeometryReader { place in
              Color.clear.preference(key: CodeGutterKey.self, value: place.size.width)
            }
          }
          .visualEffect { [pinned = surface != nil] number, place in
            number.offset(
              x: pinned ? max(0, -place.frame(in: .scrollView(axis: .horizontal)).minX) : 0)
          }
          .zIndex(1)
          .accessibilityHidden(true)
      }

      content
        .alignmentGuide(.firstTextBaseline) { line in baseline ?? line[.firstTextBaseline] }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, rowPadding)
        .padding(.horizontal, 6)
        .background(
          background,
          in: UnevenRoundedRectangle(
            topLeadingRadius: tone == .current ? 0 : Radius.lg,
            bottomLeadingRadius: tone == .current ? 0 : Radius.lg,
            bottomTrailingRadius: Radius.lg, topTrailingRadius: Radius.lg)
        )
        .overlay(alignment: .leading) {
          if tone == .current || highlighted {
            Rectangle().fill(.vizHighlight).frame(width: 3)
          } else if marked {
            Rectangle().fill(Color(.foreground)).frame(width: 2)
          }
        }
        .overlay {
          if tone == .editable {
            RoundedRectangle(cornerRadius: Radius.lg)
              .strokeBorder(Color.vizAccent.opacity(contrast == .increased ? 1 : 0.4))
          }
        }
    }
    .background { Rectangle().fill(marked ? band : .clear) }
    .overlay(alignment: .topLeading) {
      if wraps, number != nil {
        ContinuationMarks(rowHeight: TypeStyle.code.rowHeight(dynamicTypeSize))
          .frame(width: gutter)
          .padding(
            .vertical,
            field ? CodeLineField.verticalInset(dynamicTypeSize, legibility: legibilityWeight) : 0)
      }
    }

    Group {
      if let spoken {
        row
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(Text(verbatim: spoken))
      } else {
        row
      }
    }
    .overlay(alignment: .topTrailing) {
      if let copied {
        CopyCode(code: copied, what: .part, surface: .clear)
          // Under the file's own button, which stands closer to the panel's edge.
          .offset(x: 2)
          .frame(height: TypeStyle.code.rowHeight(dynamicTypeSize))
      }
    }
  }

  private var background: Color {
    if highlighted { return .vizHighlightSoft }
    return switch tone {
    case .plain: .clear
    case .current: .vizHighlightSoft
    case .editable: .boxBackground
    case .error: Color.destructive.opacity(0.12)
    }
  }
}

private struct CodeGutterKey: PreferenceKey {
  static let defaultValue: CGFloat = 0

  static func reduce(value: inout CGFloat, nextValue: () -> CGFloat) {
    value = max(value, nextValue())
  }
}

/// One arrow for each row of a wrapped line after its first, as an editor marks them: at the end of
/// its frame under a line's number, or at its start where a snippet's rows hang in.
struct ContinuationMarks: View {
  let rowHeight: CGFloat
  var anchor = UnitPoint.trailing

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    let size = TypeStyle.code.pointSize(dynamicTypeSize) * 0.7

    Canvas { context, canvas in
      let rows = Int((canvas.height / rowHeight).rounded())

      guard rows > 1 else {
        return
      }

      let arrow = context.resolve(
        Text(Image(systemName: "arrow.turn.down.right"))
          .font(.system(size: size))
          .foregroundStyle(.mutedForeground))

      for row in 1..<rows {
        context.draw(
          arrow,
          at: CGPoint(x: canvas.width * anchor.x, y: (CGFloat(row) + 0.5) * rowHeight),
          anchor: anchor)
      }
    }
    .accessibilityHidden(true)
  }
}

struct CodeText: View {
  let tokens: [CodeHighlight.Token]
  /// For a line with no number to carry the arrows that mark its extra rows.
  var snippet = false
  var deepest = 0
  /// Off where something stands before the line already, as a terminal's `$` does.
  var hangs = true

  @Environment(\.codeWraps) private var wraps
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @State private var width: CGFloat?

  var body: some View {
    let line = CodeLineText(tokens)
    let column = codeColumn(dynamicTypeSize, legibility: legibilityWeight)
    let step =
      wraps
      ? CodeIndent.step(deepest: max(deepest, line.indent), column: column, across: width)
      : column
    let inset = CGFloat(line.indent) * step
    let hang = wraps && hangs ? CodeIndent.continuation * column : 0

    Text(line.drawn(breaks: wraps))
      .textRenderer(HangingIndent(width: hang))
      .padding(.leading, inset + hang)
      .fixedSize(horizontal: !wraps, vertical: true)
      .overlay(alignment: .topLeading) {
        if snippet, hang > 0 {
          // Half a row's gap above and below, as a numbered line's own padding gives its arrows.
          ContinuationMarks(
            rowHeight: TypeStyle.code.rowHeight(dynamicTypeSize), anchor: .leading
          )
          .frame(width: hang)
          .padding(.vertical, -TypeStyle.code.rowGap(dynamicTypeSize) / 2)
          .offset(x: inset)
        }
      }
      .frame(maxWidth: wraps ? .infinity : nil, alignment: .leading)
      .onGeometryChange(for: CGFloat.self) {
        $0.size.width
      } action: {
        width = $0
      }
      .accessibilityLabel(Text(verbatim: line.written))
      .accessibilityHidden(line.written.allSatisfy(\.isWhitespace))
  }
}

/// Draws the first row `width` further out than the rest, outside the text's frame: a side
/// `displayPadding` would make SwiftUI lay the rows out wider than it measured them.
private struct HangingIndent: TextRenderer {
  let width: CGFloat

  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    for (index, line) in layout.enumerated() {
      if index == 0, width > 0 {
        var first = context
        first.translateBy(x: -width, y: 0)
        first.draw(line)
      } else {
        context.draw(line)
      }
    }
  }
}

extension CodeLineText {
  /// `breaks` lets a wrapped line split where main's does.
  func drawn(breaks: Bool) -> AttributedString {
    guard !runs.isEmpty else {
      return AttributedString(" ")
    }

    var text = AttributedString()
    var previous: Character?

    for token in runs {
      if breaks, let previous, let first = token.text.first,
        CodeBreaks.breaks(between: previous, and: first)
      {
        text += AttributedString(String(CodeBreaks.mark))
      }

      text += CodeHighlight.styled(
        !breaks
          ? token.text
          : CodeBreaks.glued(
            token.kind == .plain ? CodeBreaks.inserted(into: token.text) : token.text),
        token.kind)
      previous = token.text.last
    }

    return text
  }
}

extension CodeHighlight {
  /// Main's colors by token: each a viz role's word color, which reads on any panel or tint.
  static func styled(_ text: String, _ kind: Kind) -> AttributedString {
    var run = AttributedString(text)

    switch kind {
    case .keyword:
      run.foregroundColor = .vizAccentText
    case .builtin:
      run.foregroundColor = .vizSecondaryText
    case .number, .string:
      run.foregroundColor = .vizHighlightText
    case .comment:
      run.foregroundColor = .mutedForeground
      run.inlinePresentationIntent = .emphasized
    case .plain:
      break
    }

    return run
  }
}

/// One column of code: Geist Mono's figures and letters are all this wide.
private func codeColumn(_ dynamicTypeSize: DynamicTypeSize, legibility: LegibilityWeight?)
  -> CGFloat
{
  TypeStyle.code.width(of: "0", dynamicTypeSize: dynamicTypeSize, legibility: legibility)
}

/// Main's `CodeListing`: a program with its lines numbered. `language` is a fence's name for it,
/// or nil; `current` is the line a trace is on. In a long file with marked lines, `folds` puts the rest
/// behind rows that open them in place, and its lines wrap at any width, so nothing that matters is
/// off its edge.
struct CodeListing: View {
  let code: FencedCode
  var variant = CodeFrameVariant.inset
  var current: Int?
  /// Off for a part of a file, whose lines have other numbers there.
  var isNumbered = true
  private var folds = false
  /// What its marked lines' own buttons copy, by the line each stands on.
  private var copied: [Int: String] = [:]

  @Environment(\.codeButtonRoom) private var buttonRoom
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.openedFolds) private var keptFolds
  @State private var ownFolds = OpenedFolds()
  /// VoiceOver goes on at the first line that opens, since the row it was on is gone.
  @AccessibilityFocusState private var readLine: Int?

  init(code: String, language: String?, current: Int? = nil) {
    self.code = FencedCode(code: code, language: language)
    self.current = current
  }

  fileprivate init(block: FencedCode, folds: Bool, copied: [Int: String]) {
    code = block
    self.folds = folds
    self.copied = copied
    variant = .panel
    isNumbered = !block.isPart
  }

  var body: some View {
    let lines = CodeHighlight.lines(of: code.code, language: code.language)
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0
    let opened = keptFolds ?? ownFolds
    let folded = folds ? opened.folds(in: code, count: lines.count) : []

    CodeFrame(variant: variant, alwaysWraps: folds) {
      ForEach(Array(lines.enumerated()), id: \.offset) { index, tokens in
        let number = index + 1

        if let fold = folded.first(where: { $0.contains(number) }) {
          if number == fold.lowerBound {
            CodeFoldRow(count: fold.count) {
              opened.open(fold, in: code)
              readLine = number
            }
          }
        } else {
          CodeLine(
            number: isNumbered ? number : nil, digits: String(lines.count).count,
            tone: current == number ? .current : .plain, marked: code.isMarked(line: number),
            copied: copied[number],
            spoken: SpokenCode.line(tokens.map(\.text).joined(), number: number)
          ) {
            CodeText(tokens: tokens, snippet: !isNumbered, deepest: deepest)
              .padding(
                .trailing,
                (index == 0 ? buttonRoom : 0)
                  + (copied[number] == nil ? 0 : CopyCode.side(dynamicTypeSize)))
          }
          .accessibilityAddTraits(current == number ? .isSelected : [])
          .accessibilityFocused($readLine, equals: number)
        }
      }
    }
  }
}

/// Main's `code-fold`, where a file's folded lines are.
private struct CodeFoldRow: View {
  let count: Int
  let open: () -> Void

  var body: some View {
    Button(action: open) {
      Label {
        Text(
          "\(count) lines", tableName: "DesignSystem",
          comment:
            "Opens the lines of a file that a step isn't about, where they are. The value is how many."
        )
      } icon: {
        Image(systemName: "arrow.up.and.line.horizontal.and.arrow.down")
      }
    }
    .buttonStyle(.ghost.onEdge(.leading))
    .buttonTone(.quiet)
    .controlSize(.small)
    .padding(.vertical, 2)
  }
}

extension FencedCode {
  /// What someone types in a terminal, line by line. Nil for a program, a shell's own included.
  @MainActor var commands: [CommandLine]? {
    title == nil && CodeLanguages.shared.language(named: language)?.name == "Bash"
      ? CommandLine.read(code) : nil
  }
}

/// Main's `Terminal`: what someone types, after the `$` a terminal puts there, over what it prints.
private struct Terminal: View {
  let commands: [CommandLine]
  let output: String?

  @Environment(\.codeButtonRoom) private var buttonRoom
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight

  var body: some View {
    let code = commands.map(\.text).joined(separator: "\n")
    let lines = CodeHighlight.lines(of: code, language: "bash")
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0
    let gutter = 2 * codeColumn(dynamicTypeSize, legibility: legibilityWeight)
    let rowPadding = TypeStyle.code.rowGap(dynamicTypeSize) / 2

    VStack(alignment: .leading, spacing: 8) {
      VStack(alignment: .leading, spacing: 0) {
        ForEach(Array(zip(commands, lines).enumerated()), id: \.offset) { index, line in
          HStack(alignment: .firstTextBaseline, spacing: 0) {
            Text(verbatim: line.0.isStart ? "$" : " ")
              .foregroundStyle(.mutedForeground)
              .frame(width: gutter, alignment: .leading)
            CodeText(tokens: line.1, deepest: deepest, hangs: false)
              .padding(.trailing, index == 0 ? buttonRoom : 0)
          }
          .padding(.vertical, rowPadding)
          .overlay(alignment: .topLeading) {
            ContinuationMarks(
              rowHeight: TypeStyle.code.rowHeight(dynamicTypeSize), anchor: .leading
            )
            .frame(width: gutter)
          }
        }
      }
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(verbatim: SpokenCode.snippet(code)))

      if let output {
        ProgramOutputText(text: output).foregroundStyle(.mutedForeground)
      }
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .frame(maxWidth: .infinity, alignment: .leading)
    .typeStyle(.code)
    .environment(\.codeWraps, true)
    .environment(\.layoutDirection, .leftToRight)
  }
}

/// Main's `CodeBlock`, in the ink color whatever the text around it, so a dimmed question's program
/// stays readable: a file under its name, with the lines that matter marked; what someone types in
/// a terminal, with what it prints; what a program prints; or words to paste, such as a prompt or
/// what goes in the field named over them. Its lines draw their indentation as room and their break
/// points as zero-width spaces, so selecting one would copy neither as written: its button and a long
/// press copy the code instead.
struct CodeBlock: View {
  let block: FencedCode
  /// What the terminal prints after these commands.
  var output: String?
  var canCopy = false

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  init(_ block: FencedCode, output: String? = nil, canCopy: Bool = false) {
    self.block = block
    self.output = output
    self.canCopy = canCopy
  }

  var body: some View {
    if block.isToPaste || block.isOutput {
      words
    } else {
      panel
    }
  }

  private var words: some View {
    let isCopyable = canCopy && block.isToPaste

    return VStack(alignment: .leading, spacing: 4) {
      if let field = block.field {
        Text(verbatim: field)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .fixedSize(horizontal: false, vertical: true)
      }
      ProgramOutputText(text: block.code)
    }
    .padding(12)
    .padding(.trailing, isCopyable ? CopyCode.side(dynamicTypeSize) : 0)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.muted, in: .rect(cornerRadius: Radius.xl))
    .overlay(alignment: .topTrailing) {
      if isCopyable { CopyCode(code: block.code).padding(4) }
    }
  }

  private var panel: some View {
    let commands = block.commands
    let isCopyable = canCopy && (commands != nil || !block.hasGap)
    let copied =
      canCopy && commands == nil
      ? block.copiedParts(in: CodeHighlight.lines(of: block.code, language: block.language)) : [:]
    // In words, so nobody guesses whether it copies the marked lines or all of it.
    let isCopySaid = isCopyable && commands == nil && !block.marked.isEmpty
    let hasHeader = block.title != nil || isCopySaid
    let buttonRoom = isCopyable && !isCopySaid ? CopyCode.side(dynamicTypeSize) : 0

    return VStack(alignment: .leading, spacing: -6) {
      if hasHeader {
        HStack(spacing: 12) {
          // A path breaks after a slash before it breaks inside a name.
          Text(verbatim: (block.title ?? "").replacing("/", with: "/\(CodeBreaks.mark)"))
            .typeStyle(.code)
            .foregroundStyle(.mutedForeground)
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.vertical, 8)
          if isCopySaid {
            CopyCode(code: block.code, what: block.title == nil ? .all : .file).fixedSize()
          }
        }
        .frame(minHeight: 40)
        .padding(.leading, 12)
        .padding(.trailing, isCopySaid ? 4 : 12 + buttonRoom)
        .environment(\.layoutDirection, .leftToRight)
      }

      Group {
        if let commands {
          Terminal(commands: commands, output: output)
        } else {
          CodeListing(block: block, folds: canCopy, copied: copied)
        }
      }
      .environment(\.codeButtonRoom, hasHeader ? 0 : buttonRoom)
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(.muted, in: .rect(cornerRadius: Radius.xl, style: .continuous))
    .foregroundStyle(Color(.foreground))
    .contentShape(.contextMenuPreview, .rect(cornerRadius: Radius.xl, style: .continuous))
    .contextMenu {
      Button {
        UIPasteboard.general.string = block.code
      } label: {
        CopyCode.label(isCopied: false)
      }
    }
    .overlay(alignment: .topTrailing) {
      if isCopyable, !isCopySaid {
        CopyCode(code: block.code).padding(4)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "Code", tableName: "DesignSystem",
        comment:
          "Name of a block of program code in a lesson or a question, read by screen readers.")
    )
  }
}

/// Main's `CopyCode`: over the end of a block's first line, on the block's own ground.
struct CopyCode: View {
  enum What {
    case block
    /// The marked lines of a file.
    case part
    /// Code with marked lines that is in no file.
    case all
    /// A file with marked lines.
    case file

    var isSaid: Bool { self == .all || self == .file }
  }

  let code: String
  var what = What.block
  var surface = Color.muted

  @State private var copies = 0
  @State private var isCopied = false

  static func side(_ dynamicTypeSize: DynamicTypeSize) -> CGFloat {
    ZoonkButtonStyle.minHeight(.small, at: dynamicTypeSize)
  }

  static func label(isCopied: Bool, what: What = .block) -> some View {
    Label {
      if isCopied {
        Text(
          "Copied", tableName: "DesignSystem",
          comment: "The button on a block of program code, right after it copied the code.")
      } else {
        switch what {
        case .block:
          Text("Copy", tableName: "DesignSystem", comment: "Copies a block of program code")
        case .part:
          Text(
            "Copy these lines", tableName: "DesignSystem",
            comment:
              "The button on the marked lines of a file of program code, which copies only those.")
        case .all:
          Text(
            "Copy all", tableName: "DesignSystem",
            comment:
              "The button over program code that is in no file. Some of its lines are marked, and it copies all of them."
          )
        case .file:
          Text(
            "Copy file", tableName: "DesignSystem",
            comment:
              "The button over a file of program code, which copies all of it, its folded lines included."
          )
        }
      }
    } icon: {
      Image(systemName: isCopied ? "checkmark" : "doc.on.doc")
    }
  }

  static func copy(_ code: String) {
    UIPasteboard.general.string = code
    announcePolitely(
      String(
        localized: "Copied", table: "DesignSystem",
        comment: "The button on a block of program code, right after it copied the code."))
  }

  var body: some View {
    Group {
      if what.isSaid {
        Button(action: copy) {
          Self.label(isCopied: isCopied, what: what).labelStyle(.titleOnly)
        }
        .buttonStyle(.ghost)
      } else {
        Button(action: copy) {
          Self.label(isCopied: isCopied, what: what).labelStyle(.iconOnly)
        }
        .buttonStyle(.ghost.icon)
      }
    }
    .buttonTone(.quiet)
    .controlSize(.small)
    .background(surface, in: .rect(cornerRadius: Radius.lg))
    .task(id: copies) {
      guard isCopied, (try? await Task.sleep(for: .seconds(2))) != nil else { return }
      isCopied = false
    }
  }

  private func copy() {
    Self.copy(code)
    copies += 1
    isCopied = true
  }
}

struct ProgramOutputText: View {
  let text: String
  var underlineScalars: Range<Int>?

  var body: some View {
    rendered
      .typeStyle(.code)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
      .environment(\.layoutDirection, .leftToRight)
      .textSelection(.enabled)
      .accessibilityRepresentation {
        Text(verbatim: text)
          .accessibilityAction(
            named: Text(
              "Copy", tableName: "DesignSystem", comment: "Copies a block of program code")
          ) {
            UIPasteboard.general.string = text
          }
      }
  }

  private var rendered: Text {
    guard let underlineScalars else { return Text(verbatim: text) }

    var marked = AttributedString(text)
    let scalars = marked.unicodeScalars
    let start = scalars.index(scalars.startIndex, offsetBy: underlineScalars.lowerBound)
    let end = scalars.index(start, offsetBy: underlineScalars.count)
    marked[start..<end].underlineStyle = .single
    return Text(marked)
  }
}

/// Main's `CodeSnippet`: code inside something the learner presses or reads in one line, such as an
/// answer option. No panel and no line numbers: each line wraps, its extra rows two columns further
/// in than it, after an arrow, as a block marks them under its numbers.
struct CodeSnippet: View {
  let code: String
  let language: String?

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  var body: some View {
    let lines = CodeHighlight.lines(of: code, language: language)
    let deepest = lines.map { CodeLineText($0).indent }.max() ?? 0

    VStack(alignment: .leading, spacing: TypeStyle.code.rowGap(dynamicTypeSize)) {
      ForEach(Array(lines.enumerated()), id: \.offset) { _, tokens in
        CodeText(tokens: tokens, snippet: true, deepest: deepest)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .typeStyle(.code)
    .environment(\.codeWraps, true)
    .environment(\.layoutDirection, .leftToRight)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: SpokenCode.snippet(code)))
  }
}
