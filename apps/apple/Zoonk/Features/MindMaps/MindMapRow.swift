import SwiftUI

/// Main's map row, the same wherever a chapter's map shows: on the chapter's page, where the
/// chapter ends, and on the Mind maps page. Only a tap makes a map; one on its way is followed
/// until it's done.
struct MindMapRow: View {
  enum Place: Equatable {
    /// The chapter's page, where the row is the chapter's "Mind map".
    case chapter
    /// Where the chapter ends, named after it.
    case finish
    /// The Mind maps page's index, named after the chapter, with its number.
    case library
    /// The Mind maps page's "Not made yet" list. It mixes subjects without their headers, so a
    /// row goes by its title alone, and it offers Create only while a new map can start.
    case notMade(canStart: Bool)

    /// The Mind maps page, which follows every map on its way itself.
    var isMindMapsPage: Bool {
      switch self {
      case .library, .notMade: true
      case .chapter, .finish: false
      }
    }
  }

  private enum Shown {
    case create, writingLessons, drawing, ready, failed, unreachable
  }

  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(MindMapsStore.self) private var store

  let goalId: String
  let map: ChapterMindMap
  let place: Place

  var body: some View {
    // A refusal takes Create's place until its day comes; then it goes, in the room it had.
    OpeningClock(availableAt: refusedLimit?.availableAt) { now in
      VStack(alignment: .leading, spacing: 12) {
        if place.isMindMapsPage, shown == .ready {
          Button(action: open) {
            row(now).disclosureChevron()
          }
        } else {
          row(now)
        }

        HeldSlot(gated: failure?.holdingLimit(at: now) != nil) {
          if let refusal = failure?.holdingLimit(at: now) {
            LimitNotice(limit: refusal.limit, words: refusal.words(now:))
              .controlSize(.small)
          }
        }
      }
    }
    .announcesStatus(waitLine)
    // Read only: a map on its way when the row showed, or once a tap started it, is followed
    // until its status changes or the connection drops; a newer read of the map starts it again.
    // The Mind maps page follows its whole list instead.
    .task(id: !place.isMindMapsPage && map.status.isOnItsWay && failure == nil) {
      if !place.isMindMapsPage, map.status.isOnItsWay, failure == nil {
        await store.follow(goalId: goalId, chapterId: map.chapterId)
      }
    }
    .savesMindMap(
      SaveTarget(
        key: MindMapKey(kind: .chapter, targetId: map.chapterId), title: map.title,
        chapterId: map.chapterId), goalId: goalId, server: map.saved,
      isAvailable: place.isMindMapsPage && shown == .ready)
  }

  private var failure: MindMapRequestFailure? {
    store.failure(goalId: goalId, chapterId: map.chapterId)
  }

  private var refusedLimit: HelpLimit? {
    if case .refused(let refusal) = failure {
      return refusal.limit
    }

    return nil
  }

  @ViewBuilder
  private func row(_ now: Date) -> some View {
    if case .notMade = place {
      // Main's library row: the chapter's name and its action, nothing that repeats on every row.
      HStack(spacing: 12) {
        words
          .frame(maxWidth: .infinity, alignment: .leading)

        if shown == .writingLessons || shown == .drawing {
          ProgressView().controlSize(.small)
        } else if !(failure?.hidesCreate(at: now) ?? false) || shown != .create {
          action
        }
      }
      .layoutRow(.listGroup)
    } else {
      markedRow(now)
    }
  }

  private func markedRow(_ now: Date) -> some View {
    MarkedRow(alignment: place.isMindMapsPage ? .center : .firstTextBaseline) {
      slot
        .layoutPart(.mark, words: false)
    } content: {
      words
    } end: {
      HStack(spacing: 12) {
        if place.isMindMapsPage, shown == .ready,
          store.saves.isSaved(
            MindMapKey(kind: .chapter, targetId: map.chapterId), server: map.saved)
        {
          SavedMark()
        }

        if !(failure?.hidesCreate(at: now) ?? false) || shown != .create {
          action
        }
      }
    }
    .layoutRow(.listGroup)
  }

  private var shown: Shown {
    if store.requesting.contains(map.chapterId) {
      return map.lessonsToWrite > 0 ? .writingLessons : .drawing
    }

    switch map.status {
    case .ready: return .ready
    case _ where failure == .unreachable: return .unreachable
    case .writingLessons: return .writingLessons
    case .drawing: return .drawing
    case .failed: return .failed
    case .available, .unavailable: return .create
    }
  }

  /// The list's small mark, so the title starts where the rows beside it start on a chapter's
  /// summary. A map's picture leads only on the Mind maps page, where every row is a map.
  @ViewBuilder
  private var slot: some View {
    if place.isMindMapsPage {
      if shown == .ready, let thumbnail {
        MindMapSlot(picture: thumbnail)
      } else {
        MindMapSlot { mark }
      }
    } else {
      mark.markColumn()
    }
  }

  @ViewBuilder
  private var mark: some View {
    switch shown {
    case .writingLessons, .drawing:
      ProgressView().controlSize(.small)
    default:
      KindMark(kind: .mindMap)
    }
  }

  private var thumbnail: URL? {
    map.image.flatMap { URL(string: $0.thumbnailUrl ?? $0.url) }
  }

  private var words: some View {
    VStack(alignment: .leading, spacing: 2) {
      title
        .layoutPart(.label, text: title)
        .typeStyle(.rowTitle)
        .foregroundStyle(Color(.foreground))

      Group {
        switch place {
        case .library, .notMade: FactSegments(lines)
        case .chapter, .finish:
          ForEach(lines, id: \.self) { Text($0) }
        }
      }
      .layoutPart(.note)
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .combine)
  }

  /// On the chapter's page a map on its way says so in place of "Mind map", as main's row does.
  private var title: Text {
    switch place {
    case .chapter:
      if let waitLine {
        return Text(waitLine)
      }

      return Text("Mind map", tableName: "MindMaps")
    case .finish, .library, .notMade:
      return Text(map.title)
    }
  }

  private var lines: [String] {
    switch place {
    case .chapter:
      // Main's chapter row says no more than its name until there's a cost or a wait to tell.
      return [waitDetail ?? stateLine(ready: nil)].compactMap(\.self)
    case .finish:
      if let waitLine, let waitDetail {
        return [waitLine, waitDetail]
      }

      return [
        stateLine(
          ready: String(
            localized: "Mind map ready", table: "MindMaps",
            comment: "A finished chapter's map, drawn and ready to open"))
      ].compactMap(\.self)
    case .library, .notMade:
      // The page says once what writing a chapter's lessons first means.
      let words: String? =
        switch shown {
        case .create where map.lessonsToWrite > 0 && (place == .library || !isPlus):
          String(
            localized: "\(map.lessonsToWrite) lessons to write", table: "MindMaps",
            locale: .appLanguage,
            comment: "A chapter on the mind maps page whose lessons a map would write first")
        case .ready where map.image == nil:
          String(
            localized: "As text", table: "MindMaps")
        case .create, .ready: nil
        // The list's spinner shows it, and the page says once that maps are on their way.
        case .writingLessons where place != .library, .drawing where place != .library: nil
        default: waitLine ?? stateLine(ready: nil)
        }

      let number =
        place == .library
        ? String(
          localized: "Chapter \(map.position)", table: "MindMaps", locale: .appLanguage,
          comment: "A chapter's number")
        : nil

      return [number, words].compactMap(\.self)
    }
  }

  /// What a row that isn't on its way says, with `ready` for a drawn map.
  private func stateLine(ready: String?) -> String? {
    switch shown {
    case .create:
      if map.lessonsToWrite == 0 {
        return place == .finish
          ? String(localized: "A mind map of its main ideas", table: "MindMaps") : nil
      }

      return isPlus
        ? String(
          localized: "\(map.lessonsToWrite) lessons get written first, so it takes a few minutes.",
          table: "MindMaps",
          locale: .appLanguage,
          comment: "A Plus learner's map of a chapter whose lessons aren't written yet")
        : String(
          localized:
            "\(map.lessonsToWrite) lessons get written first and count toward your free lessons.",
          table: "MindMaps",
          locale: .appLanguage,
          comment: "A free learner's map of a chapter whose lessons aren't written yet")
    case .ready:
      if map.image == nil {
        return String(
          localized: "Its picture had mistakes, so here's the mind map as text.", table: "MindMaps")
      }

      return ready
    case .failed:
      return String(
        localized: "It couldn't be made this time.", table: "MindMaps")
    case .unreachable:
      return String(
        localized: "We couldn't reach the server. Check your connection.", table: "MindMaps")
    case .writingLessons, .drawing:
      return nil
    }
  }

  private var waitLine: String? {
    switch shown {
    case .writingLessons:
      String(
        localized: "Writing the lessons, then the mind map…", table: "MindMaps")
    case .drawing:
      String(localized: "Drawing the mind map…", table: "MindMaps")
    default:
      nil
    }
  }

  private var waitDetail: String? {
    switch shown {
    case .writingLessons:
      String(
        localized: "This takes a few minutes. You can leave; it'll be here.", table: "MindMaps")
    case .drawing:
      String(
        localized: "About half a minute. You can leave; it'll be here.", table: "MindMaps")
    default:
      nil
    }
  }

  private var isPlus: Bool { learner.summary.value?.tier == .plus }

  @ViewBuilder
  private var action: some View {
    switch shown {
    case .create where place != .notMade(canStart: false):
      Button(action: create) {
        Text("Create", tableName: "MindMaps")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    case .failed, .unreachable:
      Button(action: create) {
        Text("Try again", tableName: "MindMaps", comment: "Makes a failed map again")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    case .ready where !place.isMindMapsPage:
      Button(action: open) {
        Text("Open", tableName: "MindMaps")
      }
      .buttonStyle(.outline)
      .controlSize(.small)
    case .create, .ready, .writingLessons, .drawing:
      EmptyView()
    }
  }

  private func create() {
    Task {
      await store.create(goalId: goalId, chapterId: map.chapterId)
    }
  }

  /// From the Mind maps page, into its Chapters deck at this map.
  private func open() {
    if place.isMindMapsPage {
      router.open(
        .mindMapStudy(
          goalId: goalId, tab: .chapters,
          start: MindMapPosition(
            chapterId: map.chapterId, key: MindMapKey(kind: .chapter, targetId: map.chapterId))))
    } else {
      router.open(.mindMap(goalId: goalId, chapterId: map.chapterId))
    }
  }
}

/// The row's leading square: the map's thumbnail once it's drawn, otherwise a dashed slot.
enum MindMapSlotMetrics {
  static let side: CGFloat = 48
}

/// Main's `MindMapSlot`: a map's picture, a dashed square while a chapter map has none, and a
/// filled one for a lesson map, which never has a picture.
enum MindMapSlotLook: Equatable {
  case picture(URL)
  case dashed
  case filled

  init(kind: SavedMindMapKind, picture: URL?) {
    if kind == .lesson {
      self = .filled
    } else if let picture {
      self = .picture(picture)
    } else {
      self = .dashed
    }
  }
}

struct MindMapSlot<Mark: View>: View {
  private let look: MindMapSlotLook
  @ViewBuilder private let mark: Mark

  init(_ look: MindMapSlotLook = .dashed, @ViewBuilder mark: () -> Mark) {
    self.look = look
    self.mark = mark()
  }

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.md, style: .continuous)

    Group {
      switch look {
      case .picture(let picture):
        MindMapPicture(url: picture, maxPixelSize: MindMapPicture.rowSize)
          .clipShape(shape)
          .overlay(shape.strokeBorder(.border))
      case .dashed:
        shape
          .strokeBorder(.input, style: StrokeStyle(lineWidth: 1, dash: [3, 3]))
          .overlay { mark }
      case .filled:
        shape
          .fill(.muted)
          .overlay { mark }
      }
    }
    .frame(width: MindMapSlotMetrics.side, height: MindMapSlotMetrics.side)
    // The square keeps its size, so what's drawn in it does too.
    .dynamicTypeSize(...DynamicTypeSize.xxLarge)
    .accessibilityHidden(true)
  }
}

/// A map's picture filling its place, muted until it loads. A learner's private map is read from
/// the API's files with their session, which `ImageLoader` adds only for those.
struct MindMapPicture: View {
  var picture = MindMapPictureLoad()
  static let rowSize = 160
  static let tileSize = 512

  let url: URL
  var thumbnail: URL?
  var maxPixelSize: Int?

  var body: some View {
    MindMapBitmap(
      image: picture.original(url, maxPixelSize: maxPixelSize) ?? picture.preview(thumbnail)
    )
    .task(id: picture.key(url, maxPixelSize: maxPixelSize)) {
      await picture.load(url, maxPixelSize: maxPixelSize)
    }
  }
}

struct MindMapBitmap: View {
  let image: UIImage?

  var body: some View {
    if let image {
      Image(uiImage: image).resizable().scaledToFill()
    } else {
      Color.muted
    }
  }
}

@MainActor
struct MindMapPictureLoad: DynamicProperty {
  @Environment(\.imageLoader) private var images
  @Environment(SessionStore.self) private var session
  @State private var result: (key: String, image: UIImage?)?

  private var token: String? { session.authenticatedSession?.bearerToken }

  func key(_ url: URL?, maxPixelSize: Int? = nil) -> String? {
    url.flatMap { images?.key($0, token: token, maxPixelSize: maxPixelSize) }
  }

  func original(_ url: URL?, maxPixelSize: Int? = nil) -> UIImage? {
    guard let url else { return nil }
    if result?.key == key(url, maxPixelSize: maxPixelSize), let image = result?.image {
      return image
    }
    return images?.cachedImage(for: url, token: token, maxPixelSize: maxPixelSize)
  }

  func preview(_ url: URL?) -> UIImage? {
    guard let url else { return nil }
    return images?.cachedImage(for: url, token: token, maxPixelSize: MindMapPicture.tileSize)
      ?? images?.cachedImage(for: url, token: token, maxPixelSize: MindMapPicture.rowSize)
  }

  func failed(_ url: URL) -> Bool {
    guard let key = key(url) else { return true }
    return result?.key == key && result?.image == nil
  }

  func load(_ url: URL?, maxPixelSize: Int? = nil) async {
    guard let url, let key = key(url, maxPixelSize: maxPixelSize) else { return }
    let image = await images?.image(for: url, token: token, maxPixelSize: maxPixelSize)
    guard !Task.isCancelled else { return }
    result = (key, image)
  }
}

extension MindMapSlot where Mark == EmptyView {
  init(picture: URL) {
    self.init(.picture(picture)) {
      EmptyView()
    }
  }
}

extension MindMapLimit {
  /// Main's `MindMapLimitNotice` words: the maps, the lessons a map writes first (which count as
  /// new lessons), or the day's AI spend.
  func words(now: Date = .now) -> LimitWords {
    switch resource {
    case .aiSpend: limit.words(now: now)
    case .chapterLessons: limit.mapLessonsWords(now: now)
    case .lessons: limit.words(.lessons, now: now)
    case .mindMap: limit.words(.mindMaps, now: now)
    }
  }
}

/// The row inside a section of its own or one it shares, as the chapter page's "For reference".
struct MindMapRowContent: View {
  let goalId: String
  let map: Resource<ChapterMindMap>
  let place: MindMapRow.Place
  let placeholder: Text
  var loadsMap = false

  var body: some View {
    if loadsMap {
      row.loads(map, refreshable: false)
    } else {
      row
    }
  }

  @ViewBuilder
  private var row: some View {
    if let value = map.value {
      MindMapRow(goalId: goalId, map: value, place: place)
    } else {
      MarkedRow(alignment: place.isMindMapsPage ? .center : .firstTextBaseline) {
        MindMapSlot {
          if case .failed = map.state {
            KindMark(kind: .mindMap)
          } else {
            ProgressView()
          }
        }
      } content: {
        placeholder
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
      } end: {
        if case .failed = map.state {
          Button {
            Task { await map.refresh() }
          } label: {
            Text("Try again", tableName: "MindMaps", comment: "Retries")
          }
          .buttonStyle(.outline)
          .controlSize(.small)
        }
      }
    }
  }
}
