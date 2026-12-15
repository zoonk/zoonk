public enum CheckpointResponse<
  Mock: Codable & Hashable & Sendable, Lesson: Codable & Hashable & Sendable
>:
  Codable, Hashable, Sendable
{
  case mock(Mock)
  case lesson(Lesson)

  private enum CodingKeys: String, CodingKey {
    case mock
  }

  public init(from decoder: any Decoder) throws {
    let fields = try decoder.container(keyedBy: CodingKeys.self)

    if try fields.decode(Bool.self, forKey: .mock) {
      self = .mock(try Mock(from: decoder))
    } else {
      self = .lesson(try Lesson(from: decoder))
    }
  }

  public func encode(to encoder: any Encoder) throws {
    switch self {
    case .mock(let mock): try mock.encode(to: encoder)
    case .lesson(let lesson): try lesson.encode(to: encoder)
    }
  }
}
