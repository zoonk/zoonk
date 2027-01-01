import SwiftUI

/// Main's page header, as a page's first row: the page's title, at most one supporting line, and at
/// its end the page's main readout or its action. A page has nothing over its title (B1-038); a
/// task's step, card or result may take the one `Chip` there. The page keeps `navigationTitle`
/// through `barTitleAfterHero(_:)`, so Back, VoiceOver and the iPad and iPhone Duo bars name it,
/// and its bar shows the name only once this title scrolls under it. A title built from its
/// words (a `String` or a `LocalizedStringResource`) keeps each word whole: where its longest word
/// is wider than the line, as at the largest text sizes, the title steps down a text size at a time
/// until that word fits. A page about one person leads its title with their `mark`.
struct PageHeader<Mark: View, Trailing: View>: View {
  let title: Text
  let titleWords: String?
  var chip: Chip?
  /// Where the learner is, on its own line under the chip: a test's time.
  var position: Text?
  /// A step keeps its chip's room without one, so every step's title sits at one height.
  var keepsChipRoom = false
  var supporting: Text?
  var facts: [String] = []
  let mark: Mark
  @ViewBuilder let trailing: Trailing

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @State private var titleWidth: CGFloat?

  /// Main's `pt-1` over the line under a title.
  private var lineInset: Double { 4 }

  private var titleCapHeight: Double {
    TypeStyle.pageTitle.uiFont(dynamicTypeSize, legibility: legibility).capHeight
  }

  private init(
    _ title: some PageTitleSource, chip: Chip?, position: Text?, keepsChipRoom: Bool,
    supporting: Text?, facts: [String], mark: Mark, trailing: () -> Trailing
  ) {
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.chip = chip
    self.position = position
    self.keepsChipRoom = keepsChipRoom
    self.supporting = supporting
    self.facts = facts
    self.mark = mark
    self.trailing = trailing()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 4) {
      if let chip {
        ChipRow(chip: chip, position: position)
          .padding(.bottom, 8)
      } else if keepsChipRoom {
        Chip(Text(verbatim: " "))
          .hidden()
          .accessibilityHidden(true)
          .padding(.bottom, 8)
      }

      AccessibilityStack(alignment: .firstTextBaseline, spacing: 12) {
        // An empty one would still take the stack's spacing.
        if Mark.self != EmptyView.self {
          mark
            .centeredOnCaps(titleCapHeight)
        }

        title
          .typeStyle(.pageTitle)
          .layoutBlock(.heading, text: title)
          .balancedLines(atLeast: widestWordWidth)
          .foregroundStyle(Color(.foreground))
          .resultStepTitle()
          .dynamicTypeSize(wholeWordsSize)
          .heroTitle()
          .frame(maxWidth: .infinity, alignment: .leading)
          .onGeometryChange(for: CGFloat.self, of: \.size.width) { titleWidth = $0 }

        trailing
          .centeredOnCaps(titleCapHeight)
      }

      if let supporting {
        supporting
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .padding(.top, lineInset)
      }

      if !facts.isEmpty {
        FactSegments(facts)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
          .padding(.top, supporting == nil ? lineInset : 0)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .listRowSeparator(.hidden)
    .listBlock()
  }

  /// The largest text size, up to the learner's, at which the title's longest word fits its line.
  private var wholeWordsSize: DynamicTypeSize {
    guard let titleWords, let titleWidth else {
      return dynamicTypeSize
    }

    return TypeStyle.pageTitle.wholeWordsSize(
      titleWords, width: titleWidth, upTo: dynamicTypeSize, legibility: legibility)
  }

  private var widestWordWidth: CGFloat {
    guard let titleWords else { return 0 }

    return TypeStyle.pageTitle.widestWordWidth(
      titleWords, at: wholeWordsSize, legibility: legibility)
  }
}

extension PageHeader where Mark == EmptyView {
  init(
    _ title: some PageTitleSource, chip: Chip? = nil, position: Text? = nil,
    keepsChipRoom: Bool = false, supporting: Text? = nil, facts: [String] = [],
    @ViewBuilder trailing: () -> Trailing
  ) {
    self.init(
      title, chip: chip, position: position, keepsChipRoom: keepsChipRoom,
      supporting: supporting, facts: facts, mark: EmptyView(), trailing: trailing)
  }
}

extension PageHeader where Trailing == EmptyView {
  init(_ title: some PageTitleSource, mark: Mark) {
    self.init(
      title, chip: nil, position: nil, keepsChipRoom: false, supporting: nil, facts: [],
      mark: mark
    ) {
      EmptyView()
    }
  }
}

extension PageHeader where Mark == EmptyView, Trailing == EmptyView {
  init(
    _ title: some PageTitleSource, chip: Chip? = nil, position: Text? = nil,
    keepsChipRoom: Bool = false, supporting: Text? = nil, facts: [String] = []
  ) {
    self.init(
      title, chip: chip, position: position, keepsChipRoom: keepsChipRoom,
      supporting: supporting, facts: facts
    ) {
      EmptyView()
    }
  }
}

/// What a page's or a row's title is built from. Its words, when they're known, let the title keep
/// each word whole; a `Text` built elsewhere (styled, or joined from parts) wraps as text does.
protocol PageTitleSource {
  var pageTitleText: Text { get }
  var pageTitleWords: String? { get }
}

extension Text: PageTitleSource {
  var pageTitleText: Text { self }
  var pageTitleWords: String? { nil }
}

extension String: PageTitleSource {
  var pageTitleText: Text { Text(withSigns: self) }
  var pageTitleWords: String? { self }
}

extension LocalizedStringResource: PageTitleSource {
  var pageTitleText: Text { Text(self) }
  var pageTitleWords: String? { String(localized: self) }
}

extension TypeStyle {
  /// The largest text size, from `size` down to `least`, at which the widest of `words` fits
  /// `width`; below it a title shrinks no further and the word wraps.
  func wholeWordsSize(
    _ words: String, width: CGFloat, upTo size: DynamicTypeSize, least: DynamicTypeSize = .large,
    legibility: LegibilityWeight?
  ) -> DynamicTypeSize {
    DynamicTypeSize.allCases.filter { $0 >= least && $0 <= size }.reversed()
      .first { widestWordWidth(words, at: $0, legibility: legibility) <= width }
      ?? min(size, least)
  }

  func widestWordWidth(
    _ words: String, at size: DynamicTypeSize, legibility: LegibilityWeight?
  ) -> CGFloat {
    let font = uiFont(size, legibility: legibility)
    let attributes: [NSAttributedString.Key: Any] = [.font: font, .kern: tracking * font.pointSize]

    return words.split(whereSeparator: \.isWhitespace).map { word in
      ceil((String(word) as NSString).size(withAttributes: attributes).width)
    }.max() ?? 0
  }
}

extension View {
  /// Steps a text's size down, to no less than `least`, until the widest of `words` fits its
  /// line, so a large text size never breaks a word in two. Without words, as for a `Text` built
  /// elsewhere, it wraps as text does. `balanced` breaks a wrapping title where its lines come out
  /// about even, as a page title does.
  func wholeWords(
    _ words: String?, in style: TypeStyle, alignment: Alignment = .leading, balanced: Bool = false,
    least: DynamicTypeSize = .large
  ) -> some View {
    modifier(
      WholeWords(
        words: words, style: style, alignment: alignment, balanced: balanced, least: least))
  }
}

extension View {
  /// `wholeWords` for running text, which can be in a script written without spaces.
  func wholeWords(of text: AttributedString, in style: TypeStyle) -> some View {
    wholeWords(
      LineBreaks.pieces(of: String(text.characters)).joined(separator: " "), in: style)
  }
}

private struct WholeWords: ViewModifier {
  let words: String?
  let style: TypeStyle
  let alignment: Alignment
  let balanced: Bool
  let least: DynamicTypeSize

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @State private var width: CGFloat?

  func body(content: Content) -> some View {
    if let words {
      let size = size(words)

      Group {
        if balanced {
          content.balancedLines(
            atLeast: style.widestWordWidth(words, at: size, legibility: legibility))
        } else {
          content
        }
      }
      .dynamicTypeSize(size)
      .frame(maxWidth: .infinity, alignment: alignment)
      .onGeometryChange(for: CGFloat.self, of: \.size.width) { width = $0 }
    } else {
      content
    }
  }

  private func size(_ words: String) -> DynamicTypeSize {
    guard let width else { return dynamicTypeSize }

    return style.wholeWordsSize(
      words, width: width, upTo: dynamicTypeSize, least: least, legibility: legibility)
  }
}

extension View {
  /// Centered on the middle of the title's capitals, not on its baseline (craft E6).
  fileprivate func centeredOnCaps(_ capHeight: Double) -> some View {
    alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }
  }
}
