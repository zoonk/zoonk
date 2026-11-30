import Foundation

enum StudySkipTarget: Hashable, Sendable {
  case block(String)
  case ref(DayBlockRef, goalID: String, shownDate: String)

  func matches(_ block: StudyBlock, in day: StudyDay, goalID: String) -> Bool {
    switch self {
    case .block(let id):
      block.id == id
    case .ref(let ref, let shownGoal, let shownDate):
      goalID == shownGoal && day.localDate == shownDate && DayBlockRef(block) == ref
    }
  }
}

struct StudySkipRequest: Encodable, Equatable, Sendable {
  enum Target: Encodable, Equatable, Sendable {
    case block(String)
    case ref(DayBlockRef)

    func encode(to encoder: any Encoder) throws {
      var container = encoder.container(keyedBy: CodingKeys.self)

      switch self {
      case .block(let id):
        try container.encode("block", forKey: .kind)
        try container.encode(id, forKey: .blockId)
      case .ref(let ref):
        try container.encode("ref", forKey: .kind)
        try container.encode(ref, forKey: .ref)
      }
    }

    private enum CodingKeys: String, CodingKey { case blockId, kind, ref }
  }

  let goalID: String
  let shownDate: String
  let target: Target
  let skipped: Bool
  let skipRevision: String?
  let timeZone: String
  let noun: StudySkipNoun
  let blockKind: StudyBlock.Kind

  init?(_ block: StudyBlock, on day: StudyDay, goalID: String, timeZone: String) {
    guard let skip = block.skip else { return nil }

    self.goalID = day.goalId ?? goalID
    shownDate = day.localDate
    target = block.id.map(Target.block) ?? .ref(DayBlockRef(block))
    skipped = skip == .offer
    skipRevision = block.skipRevision
    self.timeZone = timeZone
    noun = StudySkipNoun(block)
    blockKind = block.kind
  }

  @MainActor
  func track(_ result: StudySkipResult, surface: AnalyticsEvent.StudySkipSurface) {
    guard result.removedBlock else { return }

    UsageAnalytics.track(
      skipped
        ? .studyBlockSkipped(kind: blockKind, surface: surface)
        : .studyBlockPutBack(kind: blockKind, surface: surface))
  }

  private enum CodingKeys: String, CodingKey {
    case shownDate, target, skipped, skipRevision, timeZone
  }
}

struct StudySkipResult: Decodable, Equatable, Sendable {
  enum Status: String, Decodable, Sendable {
    case applied
    case settled
    case unchanged
    case changed
    case notSkippable
  }

  let status: Status

  var removedBlock: Bool { status == .applied || status == .settled }
}

extension TodayView {
  var hasOnlySkippedBlocks: Bool {
    session.state == .ahead && session.blocks.contains { $0.skip == .putBack }
  }
}
