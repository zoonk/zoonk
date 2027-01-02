/// What a class's students need of whoever looks after them, one cover at a time.
public struct StudentCovers<Group> {
  /// Past this nobody gets to the end of them, and the largest come first.
  public static var most: Int { 3 }

  /// Everybody who needs a hand and has no path, each once, in the class's own order.
  public let needAHand: [String]
  /// Who's stuck on the same thing.
  public let groups: [Group]

  public var count: Int { groups.count + (needAHand.isEmpty ? 0 : 1) }

  /// A path is what helps somebody who only needs a hand, so after it a group is what several got wrong
  /// the same way. Whoever may not give keeps them all.
  public init(
    students: [String], needs: [[String]], groups: [Group], mayGive: Bool,
    isOneMistake: (Group) -> Bool
  ) {
    let who = Set(needs.joined())
    needAHand = students.filter(who.contains)
    let most = Self.most - (needAHand.isEmpty ? 0 : 1)
    self.groups = Array(groups.filter { !mayGive || isOneMistake($0) }.prefix(most))
  }
}
