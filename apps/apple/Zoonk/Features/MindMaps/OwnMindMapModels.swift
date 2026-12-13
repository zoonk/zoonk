import Foundation

/// A map the learner asked for, at one address from the request's first read to the finished map
/// (`GET /v1/mind-maps/{id}`): made from their words or material, reused or saved.
struct OwnMindMap: Decodable, Equatable, Identifiable, Sendable {
  enum Status: String, Sendable {
    /// The request is being read and matched with maps already made.
    case reading
    /// Its outline is being written, then its picture drawn.
    case drawing
    case ready
    /// The run failed: sending the request again with a new key counts nothing more.
    case failed
    /// The words can't become a map.
    case refused
    /// The learner's maps are used up and nothing like it is drawn yet.
    case notDrawn

    var isOnItsWay: Bool { self == .reading || self == .drawing }
  }

  enum Visibility: String, Sendable {
    /// A general topic's map, anyone's to open, written from its title alone.
    case `public`
    /// Made from the learner's material or personal words: theirs unless they share its link.
    case `private`
  }

  /// A public map close to one not drawn, free to open.
  struct NearMatch: Decodable, Equatable, Hashable, Sendable {
    let slug: String
    let thumbnailUrl: String?
    let title: String
  }

  /// Main's three-part meter while it's on its way.
  enum Stage: Int, CaseIterable, Sendable {
    case reading
    case writing
    case drawing
  }

  let id: String
  let image: ChapterMindMap.Image?
  let nearMatches: [NearMatch]
  let outline: ChapterMindMap.Outline?
  let shareCode: String?
  let slug: String?
  let status: Status
  /// Nil until the request is read.
  let title: String?
  /// Nil until the request is read.
  let visibility: Visibility?
  /// What the learner typed, only ever shown to them.
  let words: String?

  var stage: Stage? {
    switch status {
    case .reading: .reading
    case .drawing: outline == nil ? .writing : .drawing
    case .ready, .failed, .refused, .notDrawn: nil
    }
  }

  var isPrivate: Bool { visibility == .private }

  func sharing(_ code: String?) -> OwnMindMap {
    OwnMindMap(
      id: id, image: image, nearMatches: nearMatches, outline: outline, shareCode: code,
      slug: slug, status: status, title: title, visibility: visibility, words: words)
  }
}

extension OwnMindMap.Status: Decodable {
  /// A state this build doesn't know reads as failed, whose way on is to ask again.
  init(from decoder: any Decoder) throws {
    let raw = try decoder.singleValueContainer().decode(String.self)
    self = Self(rawValue: raw) ?? .failed
  }
}

extension OwnMindMap.Visibility: Decodable {
  /// One this build doesn't know is kept to the learner, as a private map is.
  init(from decoder: any Decoder) throws {
    let raw = try decoder.singleValueContainer().decode(String.self)
    self = Self(rawValue: raw) ?? .private
  }
}

struct OwnMindMapList: Decodable, Equatable, Sendable {
  /// Newest first, each map once; requests that made no map aren't listed.
  let mindMaps: [OwnMindMap]
}

/// A public map's page (`GET /v1/library/mind-maps/{slug}`).
struct PublicMindMap: Decodable, Equatable, Sendable {
  let image: ChapterMindMap.Image?
  let outline: ChapterMindMap.Outline?
  let slug: String
  let title: String
}

/// Whether the learner keeps a public map (`GET /v1/library/mind-maps/{slug}/save`): their row for
/// it, which deleting takes out of their list, or nil.
struct LibraryMindMapSave: Equatable, Sendable {
  let mindMapID: String?
}

/// A private map someone shared by link (`GET /v1/shared/mind-maps/{code}`): its picture is read
/// through the code on every request, so it stops opening once sharing stops.
struct SharedMindMap: Decodable, Equatable, Sendable {
  struct Size: Decodable, Equatable, Sendable {
    let height: Int
    let width: Int
  }

  let image: Size?
  let outline: ChapterMindMap.Outline?
  let title: String
}

/// The address a map is shared at: a public map's page, or a private map's link code.
struct MindMapShare: Decodable, Equatable, Sendable {
  let shareCode: String?
  let slug: String?

  var url: URL? {
    if let slug {
      return MindMapLinks.publicMap(slug: slug)
    }

    return shareCode.map(MindMapLinks.sharedMap(code:))
  }
}

/// What a map reads as wherever it opens: the learner's own, a public page or a shared link.
struct MindMapContent: Equatable, Sendable {
  struct Picture: Equatable, Sendable {
    let url: URL
    let thumbnail: URL?
    let width: Int
    let height: Int
  }

  let title: String
  let outline: ChapterMindMap.Outline?
  let picture: Picture?

  init(title: String, outline: ChapterMindMap.Outline?, image: ChapterMindMap.Image?) {
    self.title = title
    self.outline = outline
    picture = image?.picture
  }

  init(title: String, outline: ChapterMindMap.Outline?, picture: Picture?) {
    self.title = title
    self.outline = outline
    self.picture = picture
  }
}

extension ChapterMindMap.Image {
  var picture: MindMapContent.Picture? {
    guard let url = URL(string: url) else { return nil }
    return .init(
      url: url, thumbnail: thumbnailUrl.flatMap(URL.init(string:)), width: width, height: height)
  }
}

/// Main's addresses for a map: `/map/{slug}` for a public one, `/m/{code}` for a private one
/// shared by link, in the app's language as main's routing names it.
enum MindMapLinks {
  static func publicMap(slug: String) -> URL {
    page("/map/\(slug)")
  }

  static func sharedMap(code: String) -> URL {
    page("/m/\(code)")
  }

  private static func page(_ path: String) -> URL {
    let language = currentCourseCatalogLanguage()
    return URL(string: "https://www.zoonk.com\(language == "en" ? "" : "/\(language)")\(path)")!
  }
}

/// Why a request for a map didn't start: what ran out, or the material it named is gone.
enum MindMapMakeFailure: Equatable, Sendable {
  case refused(MindMapLimit)
  /// Ids the learner's uploads no longer have, to remove and add again.
  case materialUnavailable([String])
  case unreachable
}
