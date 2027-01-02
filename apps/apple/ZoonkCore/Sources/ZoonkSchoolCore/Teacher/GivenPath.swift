/// One activity of the path a student is on.
public struct GivenStop: Hashable, Sendable, Identifiable {
  /// The work it was given as.
  public let id: String
  public let kind: StopKind
  public let title: String
  public let picture: String?
  public let lessonID: String?
  public let skillID: String?
  public let isDone: Bool
  /// It can be taken out until then.
  public let isOpened: Bool

  public init(
    id: String, kind: StopKind, title: String, picture: String?, lessonID: String?,
    skillID: String?, isDone: Bool, isOpened: Bool
  ) {
    self.id = id
    self.kind = kind
    self.title = title
    self.picture = picture
    self.lessonID = lessonID
    self.skillID = skillID
    self.isDone = isDone
    self.isOpened = isOpened
  }
}

extension [GivenStop] {
  /// What can go at the path's end: a lesson it doesn't have and a practice that isn't still ahead, when
  /// they're written.
  public func additions(from found: [ProposedStop]) -> [ProposedStop] {
    guard count < ProposedPath.mostStops else { return [] }

    return found.filter { one in
      one.state == .ready
        && !contains {
          switch one.kind {
          case .lesson: $0.lessonID == one.lessonID
          case .practice: $0.kind == .practice && $0.skillID == one.skillID && !$0.isDone
          }
        }
    }
  }
}

/// The work a path came from: where the student missed the most of what it's for, the first of two alike.
public func mostMissed<Answer>(_ answers: [Answer], in work: (Answer) -> String) -> [Answer] {
  var groups: [[Answer]] = []
  for answer in answers {
    if let index = groups.firstIndex(where: { work($0[0]) == work(answer) }) {
      groups[index].append(answer)
    } else {
      groups.append([answer])
    }
  }
  return groups.reduce([]) { $1.count > $0.count ? $1 : $0 }
}
