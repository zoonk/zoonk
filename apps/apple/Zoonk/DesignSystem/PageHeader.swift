import SwiftUI

/// Main's page header, as a page's first row: the page's title, at most one supporting line, and at
/// its end the page's main readout or its action. A page has nothing over its title (B1-038); a
/// task's step, card or result may take the one `Chip` there. The page keeps `navigationTitle`
/// through `barTitleAfterHero(_:)`, so Back, VoiceOver and the iPad and iPhone Duo bars name it,
/// and its bar shows the name only once this title scrolls under it. A page about someone, as the
/// buddy's is, leads its title with their `mark` and puts their status `beside` it; at
/// accessibility sizes the mark and the trailing share the first line, as a `MarkedRow`'s do, over
/// the title and its status. A title built from its words (a `String` or a
/// `LocalizedStringResource`) keeps each word whole: where its longest word is wider than the line, as
/// at the largest text sizes, the title steps down a text size at a time until that word fits.
struct PageHeader<Mark: View, Beside: View, Trailing: View>: View {
  let title: Text
  let titleWords: String?
  var chip: Chip?
  /// Where the learner is, on its own line under the chip: a test's time.
  var position: Text?
  /// A step keeps its chip's room without one, so every step's title sits at one height.
  var keepsChipRoom = false
  var supporting: Text?
  var facts: [String] = []
  /// Main's `DetailFacts`: a chapter's, subject's or unit's facts ("Chapter 3 · 3 lessons · 14 min")
  /// are data, in its role, where any other page's line is words.
  var supportingIsFacts = false
  @ViewBuilder let mark: Mark
  @ViewBuilder let beside: Beside
  @ViewBuilder let trailing: Trailing

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @State private var titleWidth: CGFloat?

  private var titleCapHeight: Double {
    TypeStyle.pageTitle.uiFont(dynamicTypeSize, legibility: legibility).capHeight
  }

  init(
    _ title: some PageTitleSource, chip: Chip? = nil, position: Text? = nil,
    keepsChipRoom: Bool = false, supporting: Text? = nil, supportingIsFacts: Bool = false,
    facts: [String] = [], @ViewBuilder mark: () -> Mark, @ViewBuilder beside: () -> Beside,
    @ViewBuilder trailing: () -> Trailing
  ) {
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.chip = chip
    self.position = position
    self.keepsChipRoom = keepsChipRoom
    self.supporting = supporting
    self.facts = facts
    self.supportingIsFacts = supportingIsFacts
    self.mark = mark()
    self.beside = beside()
    self.trailing = trailing()
  }

  var body: some View {
    let titleCapHeight = titleCapHeight
    return VStack(alignment: .leading, spacing: 4) {
      if let chip {
        ChipRow(chip: chip, position: position)
          .padding(.bottom, 8)
      } else if keepsChipRoom {
        Chip(Text(verbatim: " "))
          .hidden()
          .accessibilityHidden(true)
          .padding(.bottom, 8)
      }

      if Mark.self == EmptyView.self {
        AccessibilityStack(alignment: .firstTextBaseline, spacing: 12) {
          titled(titleCapHeight)
            .frame(maxWidth: .infinity, alignment: .leading)
            .onGeometryChange(for: CGFloat.self, of: \.size.width) { titleWidth = $0 }

          trailing
            .centeredOnCaps(titleCapHeight)
        }
      } else {
        MarkedRow(alignment: .firstTextBaseline, stackedSpacing: 4) {
          mark
            .centeredOnCaps(titleCapHeight)
        } content: {
          titled(titleCapHeight)
        } end: {
          trailing
            .centeredOnCaps(titleCapHeight)
        }
      }

      if let supporting {
        supporting
          .typeStyle(supportingIsFacts ? .data : .body)
          .foregroundStyle(.mutedForeground)
      }

      if !facts.isEmpty {
        FactSegments(facts)
          .typeStyle(.data)
          .foregroundStyle(.mutedForeground)
      }
    }
    .fixedSize(horizontal: false, vertical: true)
    .padding(.bottom, 8)
    .listRowSeparator(.hidden)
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

  private func titled(_ capHeight: Double) -> some View {
    AccessibilityStack(alignment: .firstTextBaseline, spacing: 10, stackedSpacing: 0) {
      title
        .typeStyle(.pageTitle)
        .layoutBlock(.heading, text: title)
        .balancedLines(atLeast: widestWordWidth)
        .foregroundStyle(Color(.foreground))
        .resultStepTitle()
        .dynamicTypeSize(wholeWordsSize)
        .heroTitle()

      beside
        .centeredOnCaps(capHeight)
    }
  }
}

extension PageHeader where Mark == EmptyView, Beside == EmptyView {
  init(
    _ title: some PageTitleSource, chip: Chip? = nil, position: Text? = nil,
    keepsChipRoom: Bool = false, supporting: Text? = nil, supportingIsFacts: Bool = false,
    facts: [String] = [], @ViewBuilder trailing: () -> Trailing
  ) {
    self.init(
      title, chip: chip, position: position, keepsChipRoom: keepsChipRoom,
      supporting: supporting, supportingIsFacts: supportingIsFacts, facts: facts,
      mark: { EmptyView() }, beside: { EmptyView() }, trailing: trailing)
  }
}

extension PageHeader where Mark == EmptyView, Beside == EmptyView, Trailing == EmptyView {
  init(
    _ title: some PageTitleSource, chip: Chip? = nil, position: Text? = nil,
    keepsChipRoom: Bool = false, supporting: Text? = nil, supportingIsFacts: Bool = false,
    facts: [String] = []
  ) {
    self.init(
      title, chip: chip, position: position, keepsChipRoom: keepsChipRoom,
      supporting: supporting, supportingIsFacts: supportingIsFacts, facts: facts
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
  var pageTitleText: Text { Text(verbatim: self) }
  var pageTitleWords: String? { self }
}

extension LocalizedStringResource: PageTitleSource {
  var pageTitleText: Text { Text(self) }
  var pageTitleWords: String? { String(localized: self) }
}

extension TypeStyle {
  /// The largest text size, from `size` down to the default one, at which the widest of `words`
  /// fits `width`; below the default size a title shrinks no further and the word wraps.
  func wholeWordsSize(
    _ words: String, width: CGFloat, upTo size: DynamicTypeSize, legibility: LegibilityWeight?,
    trailingWidth: (UIFont) -> CGFloat = { _ in 0 }
  ) -> DynamicTypeSize {
    DynamicTypeSize.allCases.filter { $0 >= .large && $0 <= size }.reversed()
      .first {
        widestWordWidth(words, at: $0, legibility: legibility, trailingWidth: trailingWidth)
          <= width
      }
      ?? min(size, .large)
  }

  func widestWordWidth(
    _ words: String, at size: DynamicTypeSize, legibility: LegibilityWeight?,
    trailingWidth: (UIFont) -> CGFloat = { _ in 0 }
  ) -> CGFloat {
    let font = uiFont(size, legibility: legibility)
    let attributes: [NSAttributedString.Key: Any] = [.font: font, .kern: tracking * font.pointSize]
    let pieces = words.split(whereSeparator: \.isWhitespace)

    return pieces.indices.map { index in
      let width = ceil((String(pieces[index]) as NSString).size(withAttributes: attributes).width)
      return index == pieces.indices.last ? width + trailingWidth(font) : width
    }.max() ?? 0
  }
}

extension View {
  /// Steps a text's size down, to no less than the default, until the widest of `words` fits its
  /// line, so a large text size never breaks a word in two. Without words, as for a `Text` built
  /// elsewhere, it wraps as text does. `balanced` breaks a wrapping title where its lines come out
  /// about even, as a page title does.
  func wholeWords(
    _ words: String?, in style: TypeStyle, alignment: Alignment = .leading, balanced: Bool = false,
    trailingWidth: @escaping (UIFont) -> CGFloat = { _ in 0 }
  ) -> some View {
    modifier(
      WholeWords(
        words: words, style: style, alignment: alignment, balanced: balanced,
        trailingWidth: trailingWidth))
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
  let trailingWidth: (UIFont) -> CGFloat

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @State private var width: CGFloat?

  func body(content: Content) -> some View {
    if let words {
      let size = size(words)

      Group {
        if balanced {
          content.balancedLines(
            atLeast: style.widestWordWidth(
              words, at: size, legibility: legibility, trailingWidth: trailingWidth))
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
      words, width: width, upTo: dynamicTypeSize, legibility: legibility,
      trailingWidth: trailingWidth)
  }
}

extension View {
  /// Centered on the middle of the title's capitals, not on its baseline (craft E6).
  fileprivate func centeredOnCaps(_ capHeight: Double) -> some View {
    alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + capHeight / 2 }
  }
}
