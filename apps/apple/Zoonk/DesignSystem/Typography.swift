import SwiftUI
import UIKit

/// Main's type roles: Geist for words and Geist Mono for data, at the sizes, weights and tracking
/// main measures at 390pt. App text takes a role with `typeStyle(_:)` instead of `font(_:)`;
/// system UI (bars, alerts, menus, pickers, the keyboard) keeps the system font.
///
/// Weights are Geist's named ones, as SwiftUI builds them with `Font.custom`: on iOS a weight
/// change inside a text (Markdown's bold, `typeWeight(_:legibility:)`) can't move a font pinned
/// between them, so main's 550 to 640 take the nearest.
struct TypeStyle: Hashable, Sendable {
  enum Face: Hashable, Sendable {
    case sans
    case mono
  }

  /// In points at the default text size, as main's px.
  var size: Double
  /// The text style whose Dynamic Type growth this size follows.
  var relativeTo: Font.TextStyle
  var weight: Font.Weight
  /// In em, as main's `letter-spacing`; main's body sets −0.006em under every role without its own.
  var tracking = -0.006
  var face = Face.sans
  var isTabular = false
  var isItalic = false
  var isUppercase = false
  /// As a multiple of the size, main's `leading-*`; without it lines keep Geist's own height.
  var lineHeight: Double?
}

extension TypeStyle {
  /// Main's `text-headline`: a course's, chapter's or lesson's name on its page, a ceremony.
  static let heroTitle = TypeStyle(
    size: 34, relativeTo: .largeTitle, weight: .semibold, tracking: -0.035, lineHeight: 38.0 / 34)
  /// Main's `text-title`.
  static let pageTitle = TypeStyle(
    size: 30, relativeTo: .title, weight: .semibold, tracking: -0.035, lineHeight: 34.0 / 30)
  /// Main's `text-section`.
  static let section = TypeStyle(size: 20, relativeTo: .title3, weight: .semibold, tracking: -0.02)
  /// Main's `text-lg leading-7` on a course in a company's list, over the line about it.
  static let courseTitle = TypeStyle(
    size: 18, relativeTo: .body, weight: .medium, tracking: -0.025, lineHeight: 28.0 / 18)
  /// Main's `text-2xl leading-tight`: what's next, on a card of its own.
  static let coverTitle = TypeStyle(
    size: 24, relativeTo: .title2, weight: .semibold, tracking: -0.025, lineHeight: 1.25)
  /// Main's `DrawerTitle`: the title a sheet's content starts with.
  static let sheetTitle = TypeStyle(
    size: 18, relativeTo: .body, weight: .semibold, lineHeight: 1.25)
  /// Main's `text-reading leading-normal`: the words under a sheet's title, and the learner's words
  /// in a bubble.
  static let sheetText = TypeStyle(
    size: 15, relativeTo: .subheadline, weight: .regular, lineHeight: 1.5)
  /// A lesson's question.
  static let question = TypeStyle(
    size: 20, relativeTo: .title3, weight: .semibold, tracking: -0.02, lineHeight: 1.35)
  static let spokenSentence = TypeStyle(
    size: 24, relativeTo: .title2, weight: .semibold, tracking: -0.02, lineHeight: 1.25)
  /// An explanation's heading over its running text.
  static let screenTitle = TypeStyle(
    size: 15, relativeTo: .subheadline, weight: .semibold, lineHeight: 1.375)
  /// A lesson step's heading: the size of the text it heads, set apart by weight.
  static let stepHeading = TypeStyle(
    size: 18, relativeTo: .body, weight: .semibold, lineHeight: 1.375)
  /// A lesson's running text.
  static let lessonText = TypeStyle(
    size: 18, relativeTo: .body, weight: .regular, lineHeight: 1.625)
  /// A company's screen of words alone, main's `text-[1.625rem] leading-tight`.
  static let said = TypeStyle(
    size: 26, relativeTo: .title, weight: .regular, tracking: -0.025, lineHeight: 1.25)
  /// The same on a tablet, main's `text-4xl leading-tight`.
  static let wideSaid = TypeStyle(
    size: 36, relativeTo: .largeTitle, weight: .regular, tracking: -0.025, lineHeight: 1.25)
  /// The line over a company's code or picture, main's `text-xl leading-snug`.
  static let lessonLine = TypeStyle(
    size: 20, relativeTo: .title3, weight: .regular, lineHeight: 1.375)
  /// The same beside it, main's `text-2xl leading-snug`.
  static let besideLine = TypeStyle(
    size: 24, relativeTo: .title2, weight: .regular, lineHeight: 1.375)
  /// Main's `LessonContext`, the table, code or words a check asks about, and its `ExampleLine`.
  static let lessonContext = TypeStyle(
    size: 16, relativeTo: .callout, weight: .regular, lineHeight: 1.625)
  /// Main's `text-lead`, in the secondary color.
  static let lead = TypeStyle(
    size: 17, relativeTo: .body, weight: .regular, tracking: -0.01, lineHeight: 26.0 / 17)
  /// Main's `text-base leading-6`: a verdict's reason, a stage's line, a call's situation.
  static let reading = TypeStyle(size: 16, relativeTo: .callout, weight: .regular, lineHeight: 1.5)
  /// Main's `text-base leading-snug`: a line at reading size that heads what follows, such as an
  /// idea's label or a pattern to test.
  static let snugReading = TypeStyle(
    size: 16, relativeTo: .callout, weight: .regular, lineHeight: 1.375)
  /// Main's `text-reading leading-relaxed`: text read at length beside a question, such as Explain's
  /// reasons, a passage or the learner's writing.
  static let passage = TypeStyle(
    size: 15, relativeTo: .subheadline, weight: .regular, lineHeight: 1.625)
  /// Main's `text-reading`: short text read in a list or a card, such as a mind map's outline.
  static let shortReading = TypeStyle(
    size: 15, relativeTo: .subheadline, weight: .regular, lineHeight: 22.0 / 15)
  /// Main's `text-sm leading-relaxed`: a passage set back, such as a missed question's situation.
  static let smallPassage = TypeStyle(
    size: 14, relativeTo: .subheadline, weight: .regular, lineHeight: 1.625)
  /// Main's answer field from `sm:` up, `text-lg`: what the learner types on a wide screen.
  static let wideAnswer = TypeStyle(
    size: 18, relativeTo: .body, weight: .regular, lineHeight: 28.0 / 18)
  /// The buddy's words on its page, its hello included; a panel's answers stay in `.body`, as
  /// main's.
  static let message = TypeStyle(
    size: 15, relativeTo: .subheadline, weight: .regular, lineHeight: 1.55)
  /// A long answer the learner writes, main's essay box: reading size with relaxed lines.
  static let writing = TypeStyle(
    size: 16, relativeTo: .callout, weight: .regular, lineHeight: 1.625)
  static let answerOption = TypeStyle(
    size: 15, relativeTo: .subheadline, weight: .medium, lineHeight: 1.6)
  /// A screen's action.
  static let button = TypeStyle(size: 15, relativeTo: .subheadline, weight: .medium)
  /// Text in the app; text without a role takes it.
  static let body = TypeStyle(
    size: 14, relativeTo: .subheadline, weight: .regular, lineHeight: 20.0 / 14)
  static let rowTitle = TypeStyle(
    size: 14, relativeTo: .subheadline, weight: .medium, lineHeight: 20.0 / 14)
  /// Main's `PageSectionTitle`: a page's block, in the primary color.
  static let sectionTitle = TypeStyle(
    size: 14, relativeTo: .subheadline, weight: .semibold, tracking: -0.01, lineHeight: 20.0 / 14)
  /// A button beside text, main's `size="sm"`.
  static let smallButton = TypeStyle(size: 13, relativeTo: .footnote, weight: .medium)
  /// A note under a block, a hint.
  static let note = TypeStyle(size: 13, relativeTo: .footnote, weight: .regular, lineHeight: 1.375)
  /// Main's `PageSectionLabel`.
  static let sectionLabel = TypeStyle(
    size: 13, relativeTo: .footnote, weight: .medium, lineHeight: 19.0 / 13)
  /// A row's description, in the secondary color.
  static let meta = TypeStyle(
    size: 12, relativeTo: .caption, weight: .regular, lineHeight: 16.0 / 12)
  /// Minutes, counts, dates and a row's trailing value.
  static let data = meta.monospaced()
  /// Main's `DiffLines`: a change, line by line.
  static let diff = TypeStyle(
    size: 12, relativeTo: .caption, weight: .regular, face: .mono, isTabular: true,
    lineHeight: 1.7)
  /// Main's code: a program's lines, read at a table's size on rows a step apart.
  static let code = TypeStyle(
    size: 14, relativeTo: .subheadline, weight: .regular, tracking: 0, face: .mono,
    lineHeight: 24.0 / 14)
  /// Uppercase, inside a panel or over a search group only: `Text.uppercaseLabel()` draws it.
  static let label = TypeStyle(
    size: 11.5, relativeTo: .caption2, weight: .medium, tracking: 0.04, isUppercase: true)
  /// The word that names a checked answer's verdict, in its tone's word color.
  static let verdictWord = TypeStyle(size: 14, relativeTo: .subheadline, weight: .medium)
  static let verdictAnswer = TypeStyle(
    size: 20, relativeTo: .title3, weight: .semibold, tracking: -0.02, lineHeight: 1.4)
  /// The word on a checked answer option, main's `ANSWER_TAG_CLASS` (550).
  static let tag = TypeStyle(size: 11.5, relativeTo: .caption2, weight: .medium)
  /// A chip's word, main's `CHIP_CLASS`.
  static let chip = TypeStyle(size: 11.5, relativeTo: .caption2, weight: .medium)
  /// Plot labels and marks too small for `meta`.
  static let small = TypeStyle(size: 11, relativeTo: .caption2, weight: .regular)
  /// A compact figure in a row, grid or chart.
  static let readout = TypeStyle(
    size: 24, relativeTo: .title2, weight: .semibold, tracking: -0.04, isTabular: true)
  /// Main's `LevelValue`: the level aimed for, after the one reached in a `readout`.
  static let readoutTarget = TypeStyle(size: 16, relativeTo: .callout, weight: .semibold)
  /// A block’s leading figure, the default for BigQuantity and FigureLine.
  static let momentReadout = TypeStyle(
    size: 40, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true,
    lineHeight: 1)
  /// A step's one big letter, main's `text-readout text-5xl`.
  static let letterReadout = TypeStyle(
    size: 48, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, lineHeight: 1)

  static let posterLineHeight = 1.02

  /// The public site's `st-headline`, on the update screen's poster only, at the size its layout
  /// fits to the screen and the text size.
  static func poster(_ size: Double) -> TypeStyle {
    TypeStyle(
      size: size, relativeTo: .largeTitle, weight: .bold, tracking: -0.05,
      lineHeight: posterLineHeight)
  }

  /// The words of the poster's button, at the size its layout fits.
  static func posterButton(_ size: Double) -> TypeStyle {
    TypeStyle(size: size, relativeTo: .body, weight: .semibold, tracking: -0.02)
  }

  func weight(_ weight: Font.Weight) -> TypeStyle {
    var style = self
    style.weight = weight
    return style
  }

  /// For an SF Symbol, which has no lines to tighten.
  func symbol() -> TypeStyle {
    var style = self
    style.lineHeight = nil
    return style
  }

  func bold() -> TypeStyle {
    weight(.bold)
  }

  /// Geist Mono, whose figures are all one width.
  func monospaced() -> TypeStyle {
    withFace(.mono)
  }

  func withFace(_ face: Face) -> TypeStyle {
    var style = self
    style.face = face
    return style
  }

  /// Geist with tabular figures.
  func monospacedDigit() -> TypeStyle {
    var style = self
    style.isTabular = true
    return style
  }

  func italic() -> TypeStyle {
    var style = self
    style.isItalic = true
    return style
  }

  /// For a font inside an `AttributedString` made where no view passes the text size, such as a
  /// formula's: it grows with Dynamic Type, but Bold Text doesn't add to it, nor does it hold the
  /// signs `UIFont.geist(_:weight:)` adds. Everywhere else, `runFont(_:legibility:)`.
  var attributeFont: Font {
    styled(
      .custom(face == .mono ? "Geist Mono" : "Geist", size: size, relativeTo: relativeTo),
      weight: weight)
  }

  /// For a run inside a text in another role: a run can't read the environment, so its view passes
  /// the text size and `legibilityWeight`.
  func runFont(_ dynamicTypeSize: DynamicTypeSize, legibility: LegibilityWeight?) -> Font {
    font(pointSize: pointSize(dynamicTypeSize), legibility: legibility)
  }

  /// For a run in Geist Mono at this role's size, such as a level among a row's words.
  func monoRunFont(legibility: LegibilityWeight?) -> Font {
    monospaced().styled(
      .custom("Geist Mono", size: size, relativeTo: relativeTo),
      weight: legibility == .bold ? weight.withBoldText : weight)
  }

  /// For text inside a drawing, which grows with the drawing instead of with Dynamic Type.
  static func drawn(_ size: Double, _ weight: Font.Weight = .medium, legibility: LegibilityWeight?)
    -> Font
  {
    TypeStyle(size: size, relativeTo: .body, weight: weight)
      .font(pointSize: size, legibility: legibility)
  }

  /// For text that can't take `typeStyle(_:)`, such as text a `Canvas` resolves.
  func font(in environment: EnvironmentValues) -> Font {
    font(
      pointSize: pointSize(environment.dynamicTypeSize), legibility: environment.legibilityWeight)
  }

  /// How wide `text` draws on one line in this role, for a layout that must know whether text fits
  /// before it draws it.
  func width(of text: String, dynamicTypeSize: DynamicTypeSize, legibility: LegibilityWeight?)
    -> Double
  {
    let font = uiFont(dynamicTypeSize, legibility: legibility)

    return NSAttributedString(
      string: isUppercase ? text.uppercased() : text,
      attributes: [.font: font, .kern: tracking * font.pointSize]
    ).size().width
  }

  /// From one baseline to the next, as `typeStyle(_:)` sets the role's lines.
  func rowHeight(_ dynamicTypeSize: DynamicTypeSize) -> Double {
    (lineHeight ?? face.ownLineHeight) * pointSize(dynamicTypeSize)
  }

  /// What `typeStyle(_:)` adds between rows: a view that stands for whole rows, such as a line of
  /// code, takes half of it above and half below.
  func rowGap(_ dynamicTypeSize: DynamicTypeSize) -> Double {
    rowHeight(dynamicTypeSize) - face.ownLineHeight * pointSize(dynamicTypeSize)
  }

  /// Main's inline code: Geist Mono at 0.85 of the role's size, for a run inside its text.
  func inlineCodeFont(legibility: LegibilityWeight?) -> Font {
    styled(
      .custom("Geist Mono", size: size * 0.85, relativeTo: relativeTo),
      weight: legibility == .bold ? weight.withBoldText : weight)
  }

  func pointSize(_ dynamicTypeSize: DynamicTypeSize) -> Double {
    UIFontMetrics(forTextStyle: relativeTo.uiTextStyle).scaledValue(
      for: size,
      compatibleWith: UITraitCollection(
        preferredContentSizeCategory: UIContentSizeCategory(dynamicTypeSize)))
  }

  /// SwiftUI doesn't add weight to a custom font for Bold Text, so this adds what iOS adds to the
  /// system font: two steps, regular reading as semibold.
  fileprivate func font(pointSize: Double, legibility: LegibilityWeight?) -> Font {
    let weight = legibility == .bold ? weight.withBoldText : weight

    return switch face {
    case .sans: styled(Font(UIFont.geist(pointSize, weight: weight.uiFontWeight)))
    case .mono: styled(.custom("Geist Mono", fixedSize: pointSize), weight: weight)
    }
  }

  private func styled(_ font: Font, weight: Font.Weight) -> Font {
    styled(font.weight(weight))
  }

  private func styled(_ font: Font) -> Font {
    let italic = isItalic ? font.italic() : font
    return isTabular && face == .sans ? italic.monospacedDigit() : italic
  }
}

extension View {
  /// Sets the type role of the text in this view, as `font(_:)` sets a font.
  func typeStyle(_ style: TypeStyle) -> some View {
    modifier(TypeStyleModifier(style: style))
  }

  /// Sets the weight of this view's text in the role it inherits, so Bold Text still adds to it.
  func typeWeight(_ weight: Font.Weight) -> some View {
    modifier(TypeWeightModifier(weight: weight))
  }

  /// Sets the face of this view's text in the role it inherits, such as a state's words among
  /// data; nil keeps the role's.
  func typeFace(_ face: TypeStyle.Face?) -> some View {
    modifier(TypeFaceModifier(face: face))
  }
}

extension Text {
  /// Main's `text-label`: uppercase for the eye, as written for VoiceOver. An `accessibilityLabel`
  /// doesn't hold it: SwiftUI puts that in capitals too, for some texts only once the text size
  /// changes.
  @MainActor
  func uppercaseLabel() -> some View {
    typeStyle(.label).accessibilityRepresentation { self }
  }

  /// `typeWeight(_:)` for a piece of an interpolated `Text`, which can't read Bold Text itself: its
  /// view passes `legibilityWeight`, so the piece stays heavier than the bolder text around it.
  func typeWeight(_ weight: Font.Weight, legibility: LegibilityWeight?) -> Text {
    fontWeight(legibility == .bold ? weight.withBoldText : weight)
  }

  /// `Text(_:)` for Markdown in a type role. SwiftUI draws strong emphasis as the font's bold face,
  /// and Geist from semibold up already counts as bold, as regular text does under Bold Text; so
  /// each strong run takes `typeWeight(strong, legibility:)` instead, bold unless a label asks for
  /// main's `font-medium`.
  init(_ text: AttributedString, strong: Font.Weight = .bold, legibility: LegibilityWeight?) {
    var text = text.signsApart()
    for (url, range) in text.runs[\.link] where url != nil {
      text[range].underlineStyle = .softLink
    }
    let runs = text.runs[\.inlinePresentationIntent]

    guard runs.contains(where: { $0.0?.contains(.stronglyEmphasized) == true }) else {
      self.init(text)
      return
    }

    var pieces = LocalizedStringKey.StringInterpolation(
      literalCapacity: 0, interpolationCount: runs.count)

    for (intent, range) in runs {
      var piece = AttributedString(text[range])

      if let intent, intent.contains(.stronglyEmphasized) {
        piece.inlinePresentationIntent = intent.subtracting(.stronglyEmphasized)
        pieces.appendInterpolation(Text(piece).typeWeight(strong, legibility: legibility))
      } else {
        pieces.appendInterpolation(Text(piece))
      }
    }

    self.init(LocalizedStringKey(stringInterpolation: pieces))
  }
}

extension EnvironmentValues {
  /// The role `typeStyle(_:)` set, for a piece that sizes itself from the text around it.
  @Entry var typeStyle = TypeStyle.body
}

private struct TypeStyleModifier: ViewModifier {
  let style: TypeStyle

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.textCase) private var textCase

  func body(content: Content) -> some View {
    let pointSize = style.pointSize(dynamicTypeSize)

    let styled =
      content
      .font(style.font(pointSize: pointSize, legibility: legibilityWeight))
      .tracking(style.tracking * pointSize)
      .textCase(style.isUppercase ? .uppercase : textCase)
      .environment(\.typeStyle, style)
      .layoutType(style)

    let extra = style.lineHeight.map { ($0 - style.face.ownLineHeight) * pointSize } ?? 0

    // A role tighter than Geist's own line (a title, a readout) takes main's line height, which
    // `lineSpacing` can't: it ignores a negative gap. SwiftUI trims each line under its words, so
    // half of that moves over them, as CSS splits it. A looser role adds the rest between its lines.
    if extra < 0, let lineHeight = style.lineHeight {
      styled
        .lineSpacing(0)
        .lineHeight(.multiple(factor: lineHeight))
        .drawsBelowTrimmedLine(-extra)
        .padding(.top, extra / 2)
        .padding(.bottom, -extra / 2)
    } else {
      styled
        .lineSpacing(extra)
        .lineHeight(nil)
    }
  }
}

extension View {
  /// iOS 26 draws text only inside its lines, so one trimmed by `room` loses the bottom of its last
  /// line's "p" and "g". iOS 27.3 draws them whole. A text with a renderer of its own, such as
  /// `handMarks(_:)`, sets it before its role: the one nearest the text draws it.
  @ViewBuilder
  fileprivate func drawsBelowTrimmedLine(_ room: Double) -> some View {
    if #available(iOS 27.3, *) {
      self
    } else {
      textRenderer(RoomBelowRenderer(room: room))
    }
  }
}

private struct RoomBelowRenderer: TextRenderer {
  let room: Double

  var displayPadding: EdgeInsets {
    EdgeInsets(top: 0, leading: 0, bottom: room, trailing: 0)
  }

  func draw(layout: Text.Layout, in context: inout GraphicsContext) {
    for line in layout {
      context.draw(line)
    }
  }
}

extension TypeStyle.Face {
  /// A line's own height as a multiple of the size, as text lays it out.
  fileprivate var ownLineHeight: Double {
    switch self {
    case .sans: Self.sansLineHeight
    case .mono: Self.monoLineHeight
    }
  }

  private static let sansLineHeight = lineHeight(of: "Geist-Regular")
  private static let monoLineHeight = lineHeight(of: "GeistMono-Regular")

  private static func lineHeight(of postScriptName: String) -> Double {
    (UIFont(name: postScriptName, size: 100)?.lineHeight ?? 121) / 100
  }
}

private struct TypeFaceModifier: ViewModifier {
  let face: TypeStyle.Face?

  @Environment(\.typeStyle) private var style

  @ViewBuilder
  func body(content: Content) -> some View {
    if let face {
      content.typeStyle(style.withFace(face))
    } else {
      content
    }
  }
}

private struct TypeWeightModifier: ViewModifier {
  let weight: Font.Weight

  @Environment(\.typeStyle) private var style

  func body(content: Content) -> some View {
    content.typeStyle(style.weight(weight))
  }
}

extension Font.Weight {
  fileprivate var withBoldText: Font.Weight {
    let weights: [Font.Weight] = [
      .ultraLight, .thin, .light, .regular, .medium, .semibold, .bold, .heavy, .black,
    ]

    guard let index = weights.firstIndex(of: self) else {
      return self
    }

    return weights[min(index + 2, weights.count - 1)]
  }

  fileprivate var uiFontWeight: UIFont.Weight {
    let weights: [(Font.Weight, UIFont.Weight)] = [
      (.ultraLight, .ultraLight), (.thin, .thin), (.light, .light), (.medium, .medium),
      (.semibold, .semibold), (.bold, .bold), (.heavy, .heavy), (.black, .black),
    ]

    return weights.first { $0.0 == self }?.1 ?? .regular
  }
}

extension Font.TextStyle {
  fileprivate var uiTextStyle: UIFont.TextStyle {
    switch self {
    case .largeTitle: .largeTitle
    case .title: .title1
    case .title2: .title2
    case .title3: .title3
    case .headline: .headline
    case .subheadline: .subheadline
    case .callout: .callout
    case .footnote: .footnote
    case .caption: .caption1
    case .caption2: .caption2
    default: .body
    }
  }
}

extension TypeStyle {
  /// The font this role draws in at this text size.
  func uiFont(_ dynamicTypeSize: DynamicTypeSize, legibility: LegibilityWeight?) -> UIFont {
    let weight = legibility == .bold ? weight.withBoldText : weight
    let size = pointSize(dynamicTypeSize)

    return switch face {
    case .sans: .geist(size, weight: weight.uiFontWeight)
    case .mono:
      UIFont(
        descriptor: UIFontDescriptor(fontAttributes: [
          .family: "Geist Mono",
          .traits: [UIFontDescriptor.TraitKey.weight: weight.uiFontWeight],
        ]), size: size)
    }
  }
}

/// The signs Geist lacks that iOS would take from a Japanese font, each as wide as a kanji
/// ("E ♭ .").
private let borrowedSigns = CharacterSet(charactersIn: "♭♮♯◦⅐⅑⅒⅖⅗⅘⅙⅚↉")

extension UIFont {
  nonisolated(unsafe) private static let fontsWithSigns = NSCache<NSString, UIFont>()

  static func geist(_ size: CGFloat, weight: UIFont.Weight) -> UIFont {
    withSigns("Geist", size: size, weight: weight)
  }

  /// A font with the signs it lacks from the system font, as the web's `font-sans` has them.
  static func withSigns(_ family: String, size: CGFloat, weight: UIFont.Weight) -> UIFont {
    let key = "\(family) \(size) \(weight.rawValue)" as NSString

    if let kept = fontsWithSigns.object(forKey: key) {
      return kept
    }

    let font = UIFont(
      descriptor: UIFontDescriptor(fontAttributes: [
        .family: family, .traits: [UIFontDescriptor.TraitKey.weight: weight],
        .cascadeList: [signs(size.rounded(), weight: weight)],
      ]), size: size)

    fontsWithSigns.setObject(font, forKey: key)
    return font
  }

  /// The system font for `borrowedSigns` only. Whole, it would take Greek too and draw it upright
  /// and regular in italic and bold runs, which a fallback list doesn't follow. CoreText draws a
  /// limited system font as empty boxes unless it's made from its graphics font, and takes Greek
  /// from it anyway at a size that isn't whole.
  private static func signs(_ size: CGFloat, weight: UIFont.Weight) -> UIFontDescriptor {
    let system = CTFontCopyGraphicsFont(systemFont(ofSize: size, weight: weight), nil)

    return CTFontDescriptorCreateCopyWithAttributes(
      CTFontCopyFontDescriptor(CTFontCreateWithGraphicsFont(system, size, nil, nil)),
      [kCTFontCharacterSetAttribute: borrowedSigns as CFCharacterSet] as CFDictionary)
  }
}

extension AttributedString {
  /// After a Japanese or Korean letter ("ミ♭"), iOS keeps that letter's font for the sign too, so
  /// each sign gets an attribute of its own: a tracking too small to see. It splits a run, so it
  /// comes last, once highlights and code chips are measured.
  func signsApart() -> AttributedString {
    guard unicodeScalars.contains(where: borrowedSigns.contains) else {
      return self
    }

    var text = self

    for index in characters.indices
    where characters[index].unicodeScalars.contains(where: borrowedSigns.contains) {
      let sign = index..<characters.index(after: index)

      if text[sign].tracking == nil {
        text[sign].tracking = 0.001
      }
    }

    return text
  }
}

extension Text {
  /// Words that can hold a sign after a Japanese or Korean letter, such as a note's name.
  init(withSigns words: String) {
    self.init(AttributedString(words).signsApart())
  }
}

extension View {
  /// Text in `style` beside the first line of text in `other` (a row's "3." before its title): its
  /// capitals center on `other`'s instead of sharing its baseline, where they'd sit low (craft E6).
  func capitalsLevel(_ style: TypeStyle, with other: TypeStyle) -> some View {
    modifier(CapitalsLevel(style: style, other: other))
  }
}

private struct CapitalsLevel: ViewModifier {
  let style: TypeStyle
  let other: TypeStyle

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility

  func body(content: Content) -> some View {
    let own = style.uiFont(dynamicTypeSize, legibility: legibility).capHeight
    let line = other.uiFont(dynamicTypeSize, legibility: legibility).capHeight

    content.alignmentGuide(.firstTextBaseline) { $0[.firstTextBaseline] + (line - own) / 2 }
  }
}
