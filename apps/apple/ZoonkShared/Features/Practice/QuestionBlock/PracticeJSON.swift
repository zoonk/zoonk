import Foundation

/// Re-reads a generated payload as a practice model. The generator writes one nested type per
/// place a schema is inlined (a block's question, a checkpoint's, a drill's), all with the same
/// JSON, so each practice model decodes from that JSON once instead of mapping every copy.
enum PracticeJSON {
  static func recode<Value: Decodable>(_ payload: some Encodable, as type: Value.Type) throws
    -> Value
  {
    try JSONDecoder().decode(type, from: JSONEncoder().encode(payload))
  }

  static func recode<Value: Decodable>(_ payload: some Encodable) throws -> Value {
    try recode(payload, as: Value.self)
  }
}
