import SwiftUI
import ZoonkAPI

/// A lesson’s or a topic’s own, one type in both contracts.
typealias WirePicture = ZoonkAPI.Components.Schemas.LessonIcon

/// What stands where a picture goes, on a cover, a card, a row or a page's title: what a thing is by
/// its picture, and who somebody is by their circle.
indirect enum Art {
  /// One of the app's own, by its file's name.
  case sticker(String)
  /// A lesson's or a topic's own, and the app's `fallback` where it has none or it can't be read.
  case picture(String?, fallback: String)
  /// The first of these people.
  case faces([FacePerson])
  case circle(ClassCircle)
  /// Anything else that fills a square of the side it's given.
  case drawing((CGFloat) -> AnyView)

  static func kind(_ kind: PictureKind) -> Art { .sticker(kind.sticker) }

  /// A subject's. A language is read in where it's the school's own (its first one), and spoken where
  /// it's learned.
  static func subject(_ key: String?, languages: [String] = []) -> Art {
    .sticker(subjectSticker(key, languages: languages))
  }

  /// A lesson or a topic by its own picture, or its subject's while it has none.
  static func topic(
    _ picture: WirePicture?, subject: String?, languages: [String] = []
  ) -> Art {
    .picture(picture?.url, fallback: subjectSticker(subject, languages: languages))
  }

  static func topic(_ picture: WirePicture?, kind: PictureKind) -> Art {
    .picture(picture?.url, fallback: kind.sticker)
  }

  private static func subjectSticker(_ key: String?, languages: [String]) -> String {
    if let language = key.flatMap({ SubjectStickers.languages[$0] }) {
      let isOwn = languages.first?.hasPrefix(language) ?? true
      return isOwn ? "open-book" : "speech-bubble"
    }
    return key.flatMap { SubjectStickers.bySubject[$0] } ?? "book"
  }
}

/// It fills a square. `isWritten` false is a line drawing, for what nobody wrote yet.
struct ArtView: View {
  let art: Art
  let side: CGFloat
  var isWritten = true
  /// How much of the side one face takes, by how many there are. These keep a row's to the square.
  var faceShares: [CGFloat] = [0.86, 0.55, 0.38]

  var body: some View {
    switch art {
    case .sticker(let name):
      StickerImage(name: name, inColor: isWritten).frame(width: side, height: side)
    case .picture(let url, let fallback):
      Group {
        if let url {
          LoadedLessonPicture(url: url) { picture, isMissing in
            if let picture {
              picture.image(
                inColor: isWritten, ink: isWritten ? Color(.foreground) : .mutedForeground)
            } else if isMissing {
              StickerImage(name: fallback, inColor: isWritten)
            }
          }
        } else {
          StickerImage(name: fallback, inColor: isWritten)
        }
      }
      .frame(width: side, height: side)
    case .faces(let people):
      let shown = min(people.count, faceShares.count)
      FaceStack(people: people, most: faceShares.count, size: side * faceShares[max(0, shown - 1)])
        .frame(minWidth: side, minHeight: side)
    case .circle(let circle): circle.sized(side)
    case .drawing(let draw):
      draw(side).frame(width: side, height: side)
    }
  }
}

/// One of the app's own pictures, which a room with no signal has too.
struct StickerImage: View {
  let name: String
  var inColor = true
  var ink = Color.mutedForeground

  var body: some View {
    if inColor {
      if let image = Stickers.color(name) {
        Image(uiImage: image).resizable().scaledToFit().accessibilityHidden(true)
      }
    } else if let picture = Stickers.drawing(name) {
      picture.image(inColor: false, ink: ink)
    }
  }
}

@MainActor
enum Stickers {
  private static var colors: [String: UIImage] = [:]
  private static var drawings: [String: LessonPicture] = [:]

  static func color(_ name: String) -> UIImage? {
    if let image = colors[name] { return image }
    let path = Bundle.main.path(forResource: name, ofType: "webp")
    let image = path.flatMap(UIImage.init(contentsOfFile:))
    assert(image != nil, "No picture is called \(name)")
    colors[name] = image
    return image
  }

  static func drawing(_ name: String) -> LessonPicture? {
    if let picture = drawings[name] { return picture }
    let picture = color(name).flatMap { LessonPicture($0) }
    drawings[name] = picture
    return picture
  }
}
