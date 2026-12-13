import Foundation

enum StudyBlockKind: String, Codable, Sendable {
  case checkpoint
  case learn
  case practice
  case produce
  case review
}

/// Through JSON, so features decode only the fields they draw from the API's large generated types.
enum StudyJSON {
  static func recode<Value: Decodable>(_ value: some Encodable, as type: Value.Type = Value.self)
    throws -> Value
  {
    try JSONDecoder().decode(type, from: JSONEncoder().encode(value))
  }
}
