import SwiftUI

/// `next` is what's now or next, `needed` somebody who needs whoever is reading, `language` a language,
/// `unwritten` what nobody wrote yet and `calm` has nothing to do in it. `alarm` is only a child nobody
/// can find.
enum CoverGround {
  case alarm, calm, language, needed, next, unwritten

  var color: Color {
    switch self {
    case .alarm: .warning
    case .calm, .unwritten: Color.muted.opacity(0.7)
    case .language: Color(.kindConversation).opacity(0.15)
    case .needed: Color.warning.opacity(0.15)
    case .next: Color.success.opacity(0.14)
    }
  }
}

/// What a page is about now: one picture, a name, a line and its button. It goes in a `SchoolShelf`,
/// with what waits after it. Two answers of the same weight are two `.onCover` buttons.
struct SchoolCover<Chip: View, Fields: View, Actions: View, Note: View>: View {
  let art: Art
  let title: String
  var line: String?
  /// For whoever works at more than one school.
  var crest: SchoolCrest?
  private var openLine: (() -> Void)?
  private var lineSymbol = "chevron.forward"
  var ground = CoverGround.next
  /// Why the last press didn't go through.
  var failure: LocalizedStringResource?
  @ViewBuilder let chip: Chip
  @ViewBuilder let fields: Fields
  @ViewBuilder let actions: Actions
  @ViewBuilder let note: Note

  init(
    _ art: Art, title: String, line: String? = nil, crest: SchoolCrest? = nil,
    ground: CoverGround = .next,
    failure: LocalizedStringResource? = nil,
    @ViewBuilder actions: () -> Actions = { EmptyView() },
    @ViewBuilder chip: () -> Chip = { EmptyView() },
    @ViewBuilder fields: () -> Fields = { EmptyView() },
    @ViewBuilder note: () -> Note = { EmptyView() }
  ) {
    self.art = art
    self.title = title
    self.line = line
    self.crest = crest
    self.ground = ground
    self.failure = failure
    self.actions = actions()
    self.chip = chip()
    self.fields = fields()
    self.note = note()
  }

  /// What its line names has more behind it, such as the question some students got wrong.
  func openingLine(_ open: (() -> Void)?) -> Self {
    var cover = self
    cover.openLine = open
    return cover
  }

  /// Its line is a choice, such as a class's minutes a week. Nil for whoever can't change it.
  func pickingLine(_ pick: (() -> Void)?) -> Self {
    var cover = openingLine(pick)
    cover.lineSymbol = "chevron.up.chevron.down"
    return cover
  }

  var body: some View {
    Cover(
      title: title, line: line ?? "", lineMark: crest.map { AnyView($0.sized(20)) },
      openLine: openLine, lineSymbol: lineSymbol, keepsLineRoom: false, failure: failure
    ) { side, width in
      SchoolCoverFace(art: art, ground: ground, side: side, width: width)
    } tag: {
      EmptyView()
    } chip: {
      chip
    } fields: {
      fields
    } actions: {
      actions
    } note: {
      note
    }
    .modifier(OnAlarm(isAlarm: ground == .alarm))
  }
}

/// An alarm's card is solid amber, whose words are as dark as by day.
private struct OnAlarm: ViewModifier {
  @Environment(\.isCoverCard) private var isCard
  @Environment(\.colorScheme) private var scheme
  let isAlarm: Bool

  func body(content: Content) -> some View {
    content.environment(\.colorScheme, isAlarm && isCard ? .light : scheme)
  }
}

private struct SchoolCoverFace: View {
  let art: Art
  let ground: CoverGround
  let side: CGFloat
  let width: CGFloat?

  private var isWritten: Bool { ground != .unwritten }

  var body: some View {
    Color(.background)
      .overlay { ground.color }
      .overlay { if width != nil, isWritten, let paper { paper } }
      .overlay(alignment: .trailing) {
        picture.frame(maxWidth: width ?? .infinity)
      }
  }

  @ViewBuilder private var picture: some View {
    switch art {
    case .sticker, .picture:
      // A sticker, put down by hand.
      ArtView(art: art, side: side, isWritten: isWritten).rotationEffect(.degrees(6))
    case .faces:
      ArtView(
        art: art, side: side, faceShares: width == nil ? [0.9, 0.82, 0.7] : [0.92, 0.58, 0.42])
    case .circle, .drawing:
      ArtView(art: art, side: side * 0.86)
    }
  }

  private var paper: AnyView? {
    switch art {
    case .sticker(let name):
      AnyView(CoverPaper(size: 60) { StickerImage(name: name, inColor: false) })
    case .picture(let url?, _):
      AnyView(
        LoadedLessonPicture(url: url) { picture, _ in
          if let picture {
            CoverPaper(size: 60) { picture.image(inColor: false, ink: .mutedForeground) }
          }
        })
    case .picture(nil, let fallback):
      AnyView(CoverPaper(size: 60) { StickerImage(name: fallback, inColor: false) })
    case .circle, .drawing, .faces: nil
    }
  }
}

extension View {
  /// For a plain button or a field on a cover, which has no fill of its own and would take the cover's
  /// color.
  func onCover() -> some View {
    background(Color(.background), in: .rect(cornerRadius: Radius.lg, style: .continuous))
  }
}
