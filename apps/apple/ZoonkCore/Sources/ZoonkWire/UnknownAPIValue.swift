/// The API sent a value this version doesn't know, in a type that has no fallback for one.
public struct UnsupportedAPIEnum: Error {
  public init() {}
}

extension RawRepresentable where Self: Decodable, RawValue == String {
  public init(from decoder: any Decoder) throws {
    let container = try decoder.singleValueContainer()
    let raw = try container.decode(String.self)
    let fallback = "__unknown_api_value__"

    let unionFallback = "__unknown_api_union_tag__"
    if let unsupported = Self(rawValue: unionFallback) {
      guard Self(rawValue: raw) == nil || raw == unionFallback else {
        throw DecodingError.dataCorruptedError(in: container, debugDescription: "Known union tag.")
      }
      self = unsupported
    } else if let value = Self(rawValue: raw) ?? Self(rawValue: fallback) {
      self = value
    } else {
      // The value itself, or what the generated client made of it before an app's model read it.
      throw UnsupportedAPIEnum()
    }
  }
}
