import Foundation

struct MindMapReference: Decodable, Hashable, Sendable {
  let chapterId: String
  let lessonId: String?
}

struct MindMapReview: Hashable, Sendable {
  let goalId: String
  let sessionId: String
  let blockId: String
  let references: [MindMapReference]
  let canFinish: Bool

  init?(block: StudyBlock, goalId: String, sessionId: String) {
    guard let blockId = block.id, let references = block.maps,
      block.status == .active || block.status == .completed
    else { return nil }

    self.goalId = goalId
    self.sessionId = sessionId
    self.blockId = blockId
    self.references = references
    canFinish = block.status == .active
  }
}

enum MindMapDeckSource: Hashable, Sendable {
  case library(GoalMindMaps.Tab)
  case review(MindMapReview)

  var positionKey: String {
    switch self {
    case .library(let tab): tab.rawValue
    case .review(let review): "review.\(review.blockId)"
    }
  }
}

/// One map of a deck.
enum MindMapCard: Hashable, Sendable {
  case chapter(chapterId: String)
  case lesson(chapterId: String, lessonId: String)

  var chapterId: String {
    switch self {
    case .chapter(let chapterId), .lesson(let chapterId, _):
      chapterId
    }
  }

  /// What a resume position keeps: the map itself, not its place, so a deck that changed still
  /// opens at it.
  var mapKey: MindMapKey {
    switch self {
    case .chapter(let chapterId): MindMapKey(kind: .chapter, targetId: chapterId)
    case .lesson(_, let lessonId): MindMapKey(kind: .lesson, targetId: lessonId)
    }
  }
}

/// A tab's maps in syllabus order, as the reader pages through them. Locked maps and saves that
/// can't open are left out.
enum MindMapDeck {
  static func cards(source: MindMapDeckSource, maps: GoalMindMaps) -> [MindMapCard] {
    switch source {
    case .library(let tab):
      return cards(tab: tab, maps: maps)
    case .review(let review):
      let chapters = Dictionary(uniqueKeysWithValues: maps.chapters.map { ($0.chapterId, $0) })
      let lessons = Set(cards(tab: .lessons, maps: maps))

      return review.references.compactMap { reference in
        guard let chapter = chapters[reference.chapterId] else { return nil }

        if let lessonId = reference.lessonId {
          let card = MindMapCard.lesson(chapterId: reference.chapterId, lessonId: lessonId)
          return lessons.contains(card) ? card : nil
        }

        guard chapter.status == .ready, chapter.outline != nil else { return nil }
        return .chapter(chapterId: reference.chapterId)
      }
    }
  }

  static func cards(tab: GoalMindMaps.Tab, maps: GoalMindMaps) -> [MindMapCard] {
    switch tab {
    case .chapters:
      return maps.chapters.filter { $0.status == .ready }.map { .chapter(chapterId: $0.chapterId) }
    case .lessons:
      return maps.lessonGroups.flatMap { group in
        group.lessonIds.map { MindMapCard.lesson(chapterId: group.chapterId, lessonId: $0) }
      }
    case .saved:
      return maps.saved.compactMap { save in
        guard save.available, let chapterId = save.chapterId else {
          return nil
        }

        switch save.kind {
        case .chapter:
          return maps.chapter(save.targetId)?.status == .ready
            ? .chapter(chapterId: save.targetId) : nil
        case .lesson:
          return .lesson(chapterId: chapterId, lessonId: save.targetId)
        }
      }
    }
  }

  /// A saved map's row opens it in the Saved deck, or in its kind's once the learner removed it
  /// there, since the Saved deck no longer holds it.
  static func tab(opening save: SavedMindMap, isSaved: Bool) -> GoalMindMaps.Tab {
    guard !isSaved else {
      return .saved
    }

    return save.kind == .chapter ? .chapters : .lessons
  }

  static func unavailable(
    in cards: [MindMapCard], lessons: [String: LoadState<ChapterLessonMaps>]
  ) -> Set<MindMapCard> {
    Set(
      cards.filter { card in
        guard case .lesson(let chapterId, let lessonId) = card else { return false }

        switch lessons[chapterId] {
        case .failed(.notFound), .empty:
          return true
        case .loaded(let chapter):
          return !chapter.lessons.contains { $0.lessonId == lessonId }
        default:
          return false
        }
      })
  }

  static func remaining(
    in cards: [MindMapCard], afterDropping unavailable: Set<MindMapCard>, at current: MindMapCard?
  ) -> (cards: [MindMapCard], current: MindMapCard?) {
    let remaining = cards.filter { !unavailable.contains($0) }
    let index = current.flatMap { cards.firstIndex(of: $0) } ?? 0
    let next = cards[index...].first { !unavailable.contains($0) } ?? remaining.last
    return (remaining, next)
  }

  /// Where a deck opens: the tapped map, else the last one read on this device, else the first. A
  /// chapter opens at its first map. A lesson in two chapters opens in the one it was read in.
  static func start(
    in cards: [MindMapCard], at wanted: MindMapPosition?
  ) -> MindMapCard? {
    guard let wanted else {
      return cards.first
    }

    if let card = cards.first(where: { MindMapPosition($0) == wanted }) {
      return card
    }

    if let key = wanted.key, let card = cards.first(where: { $0.mapKey == key }) {
      return card
    }

    return cards.first { $0.chapterId == wanted.chapterId } ?? cards.first
  }
}

/// A place in a deck: a chapter, and which of its maps when it names one.
struct MindMapPosition: Codable, Equatable, Hashable, Sendable {
  let chapterId: String
  let kind: SavedMindMapKind?
  let targetId: String?

  init(chapterId: String, key: MindMapKey? = nil) {
    self.chapterId = chapterId
    kind = key?.kind
    targetId = key?.targetId
  }

  init(_ card: MindMapCard) {
    self.init(chapterId: card.chapterId, key: card.mapKey)
  }

  var key: MindMapKey? {
    guard let kind, let targetId else {
      return nil
    }

    return MindMapKey(kind: kind, targetId: targetId)
  }
}

/// Where each learner last was in each deck, on this device only.
struct MindMapPositions {
  let defaults: UserDefaults

  init(defaults: UserDefaults = .standard) {
    self.defaults = defaults
  }

  func position(userId: String, goalId: String, source: MindMapDeckSource) -> MindMapPosition? {
    defaults.data(forKey: Self.key(userId: userId, goalId: goalId, source: source))
      .flatMap { try? JSONDecoder().decode(MindMapPosition.self, from: $0) }
  }

  func save(
    _ position: MindMapPosition?, userId: String, goalId: String, source: MindMapDeckSource
  ) {
    let key = Self.key(userId: userId, goalId: goalId, source: source)

    if let position, let data = try? JSONEncoder().encode(position) {
      defaults.set(data, forKey: key)
    } else {
      defaults.removeObject(forKey: key)
    }
  }

  private static func key(userId: String, goalId: String, source: MindMapDeckSource) -> String {
    "mindMapPosition.\(userId).\(goalId).\(source.positionKey)"
  }
}
