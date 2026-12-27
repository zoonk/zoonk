/// The API sent a value this version doesn't know, in a type that has no fallback for one.
public struct UnsupportedAPIEnum: Error {
  public init() {}
}

extension CodingUserInfoKey {
  /// Set when what's read means nothing with a stand-in for a value this version doesn't know, such
  /// as a drawing: the generated types' own fallback then fails like any other unknown value.
  static let refusesUnknownValues = CodingUserInfoKey(rawValue: "refusesUnknownValues")!
}

extension KeyedDecodingContainer {
  /// A part its screen goes on without when it holds a value this version doesn't know.
  func decodeIfKnown<Value: Decodable>(_ type: Value.Type, forKey key: Key) throws -> Value? {
    do {
      return try decodeIfPresent(type, forKey: key)
    } catch is UnsupportedAPIEnum {
      return nil
    }
  }
}

extension RawRepresentable where Self: Decodable, RawValue == String {
  public init(from decoder: any Decoder) throws {
    let container = try decoder.singleValueContainer()
    let raw = try container.decode(String.self)
    let fallback = "__unknown_api_value__"

    let unionFallback = "__unknown_api_union_tag__"

    if decoder.userInfo[.refusesUnknownValues] != nil,
      raw == fallback || raw == unionFallback || Self(rawValue: raw) == nil
    {
      throw UnsupportedAPIEnum()
    }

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

extension KeyedDecodingContainer {
  func decode<Value>(_ type: IfKnown<Value>.Type, forKey key: Key) throws -> IfKnown<Value> {
    try decodeIfPresent(type, forKey: key) ?? IfKnown(wrappedValue: nil)
  }
}

/// A detail its screen goes on without: nil when it's a value this version doesn't know.
@propertyWrapper
public struct IfKnown<Value: Codable & Hashable & Sendable>: Codable, Hashable, Sendable {
  public var wrappedValue: Value?

  public init(wrappedValue: Value?) {
    self.wrappedValue = wrappedValue
  }

  public init(from decoder: any Decoder) throws {
    do {
      wrappedValue = try Value?(from: decoder)
    } catch is UnsupportedAPIEnum {
      wrappedValue = nil
    }
  }

  public func encode(to encoder: any Encoder) throws {
    try wrappedValue.encode(to: encoder)
  }
}
