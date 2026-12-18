import Foundation

extension ChallengeContent.Choice {
  public var verdict: TaskSegment {
    switch quality {
    case .strong: .right
    case .fair: .almost
    case .weak: .wrong
    }
  }
}

struct ChallengeWalk {
  let choices: [ChallengeContent.Choice]
  let node: ChallengeContent.Node?
  let ending: ChallengeContent.Ending?

  init?(_ content: ChallengeContent, choiceIds: [String]) {
    var id = content.startNodeId
    var choices: [ChallengeContent.Choice] = []
    for choiceId in choiceIds {
      guard let node = content.nodes.first(where: { $0.id == id }),
        let choice = node.choices.first(where: { $0.id == choiceId })
      else { return nil }
      choices.append(choice)
      id = choice.next
    }
    self.choices = choices
    node = content.nodes.first { $0.id == id }
    ending = content.endings.first { $0.id == id }
    if node == nil && ending == nil { return nil }
  }

  func segments(in content: ChallengeContent, deciding: Bool) -> [TaskSegment] {
    func remaining(_ node: ChallengeContent.Node?) -> Int {
      guard let node else { return 0 }
      return 1
        + (node.choices.map { choice in
          remaining(content.nodes.first { $0.id == choice.next })
        }.max() ?? 0)
    }

    return choices.map(\.verdict)
      + (0..<remaining(node)).map {
        $0 == 0 && deciding ? .current : .ahead
      }
  }
}

public enum ChallengeProgress: Hashable, Sendable {
  case intro
  case deciding(
    node: ChallengeContent.Node, panels: [ChallengeContent.Panel], pick: ChallengeContent.Choice?)
  case result(choice: ChallengeContent.Choice, last: Bool)
  case ended(ending: ChallengeContent.Ending, panels: [ChallengeContent.Panel])

  init(content: ChallengeContent, picks: [String], screen: Int) {
    let count = screen / 2
    guard screen > 0, let walk = ChallengeWalk(content, choiceIds: Array(picks.prefix(count)))
    else {
      self = .intro
      return
    }
    if screen.isMultiple(of: 2), let choice = walk.choices.last {
      self = .result(choice: choice, last: walk.ending != nil)
    } else if let ending = walk.ending {
      let panel = walk.choices.last { $0.timeJump?.panel != nil }?.timeJump?.panel
      self = .ended(ending: ending, panels: panel.map { [$0] } ?? content.panels)
    } else if let node = walk.node {
      let panels =
        count == 0 ? content.panels : [walk.choices.last?.timeJump?.panel].compactMap { $0 }
      let pick = node.choices.first { $0.id == picks.dropFirst(count).first }
      self = .deciding(node: node, panels: panels, pick: pick)
    } else {
      self = .intro
    }
  }
}
