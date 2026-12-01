public enum StudyDayResponse: Codable, Hashable, Sendable {
  case saved(Components.Schemas.StudySession)
  case unopened(Components.Schemas.UnstartedStudyDay)

  private enum CodingKeys: String, CodingKey {
    case id
    case status
  }

  public init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)
    let status = try fields.decode(String.self, forKey: .status)
    let savedStatus = Components.Schemas.StudySession.StatusPayload(rawValue: status)

    if status == Components.Schemas.UnstartedStudyDay.StatusPayload.unstarted.rawValue {
      self = .unopened(try .init(from: decoder))
    } else if fields.contains(.id) || (savedStatus != nil && savedStatus != .unrecognized) {
      self = .saved(try .init(from: decoder))
    } else {
      self = .unopened(try .init(from: decoder))
    }
  }

  public func encode(to encoder: any Encoder) throws {
    switch self {
    case .saved(let session): try session.encode(to: encoder)
    case .unopened(let day): try day.encode(to: encoder)
    }
  }
}
