/// How a school's screens write somebody.
public struct ShownName: Codable, Hashable, Sendable {
  public let full: String
  public let initials: String
  /// The first name alone, which is all a device keeps.
  public let kept: String
  /// As short as tells them from the others in their class.
  public let short: String

  public init(full: String, initials: String, kept: String, short: String) {
    self.full = full
    self.initials = initials
    self.kept = kept
    self.short = short
  }
}
