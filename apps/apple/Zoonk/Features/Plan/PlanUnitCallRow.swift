import SwiftUI

/// Main's `UnitCallRow`: a unit's call, right after its unit. It opens its setup only while a day
/// holds it, and otherwise it only says it's there.
struct PlanUnitCallRow: View {
  let call: PlanUnitCall
  let context: PlanContext

  var body: some View {
    if let block = call.block, call.state == .todo {
      PlanRouteLink(route: .checkpoint(blockId: block.blockId, sessionId: block.sessionId)) {
        content
      }
    } else {
      content
    }
  }

  private var name: UnitCallName {
    UnitCallName(characterName: call.characterName, scenarioTitle: call.scenarioTitle)
  }

  private var isSettled: Bool { call.state != .todo }

  private var content: some View {
    ListRow(title) {
      mark
    } trailing: {
      if !isSettled {
        Text(verbatim: studyDuration(minutes: call.minutes))
          .typeStyle(.data)
      }
    }
    .accessibilityElement(children: .combine)
    .accessibilityLabel(Text(verbatim: spokenName))
  }

  private var title: Text {
    let callee = Text(name.title)
      .fontWeight(.medium)
      .foregroundStyle(isSettled ? Color.mutedForeground : Color(.foreground))

    guard let situation = name.situation else {
      return callee
    }

    let rest = Text(verbatim: "\u{00A0}· \(situation)").foregroundStyle(Color.mutedForeground)
    return Text("\(callee)\(rest)")
  }

  @ViewBuilder
  private var mark: some View {
    switch call.state {
    case .done:
      StatusMark(status: .done)
    case .skipped:
      StatusMark(status: .skippedBlock)
    case .todo:
      KindMark(kind: .conversation)
    }
  }

  /// The name, its situation, then whether it's done or skipped, as main's screen-reader suffix.
  private var spokenName: String {
    [name.title, name.situation].compactMap(\.self).joinedFacts() + call.state.spoken
  }
}
