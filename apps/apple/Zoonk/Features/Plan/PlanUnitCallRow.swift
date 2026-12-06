import SwiftUI

/// Main's `UnitCallRow`: a unit's call, right after its unit. It opens its setup only while a day
/// holds it, a locked one opens what it needs, and otherwise it only says it's there.
struct PlanUnitCallRow: View {
  let call: PlanUnitCall
  let context: PlanContext
  /// A new plan's path only says what's there: none of its rows opens.
  var opens = true

  var body: some View {
    if !opens {
      if call.locked && call.state == .todo {
        content
          .frame(maxWidth: .infinity, alignment: .leading)
          .disclosureLock()
      } else {
        content
      }
    } else if call.locked && call.state == .todo {
      Button {
        context.show(.callGate)
      } label: {
        content
          .frame(maxWidth: .infinity, alignment: .leading)
          .disclosureLock()
          .paddedAsDividedRow()
      }
      .foregroundStyle(.primary)
      .padsItselfAsDividedRow()
    } else if let block = call.block, call.state == .todo {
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
    let quiet = isSettled || call.locked
    let callee = Text(name.title)
      .fontWeight(.medium)
      .foregroundStyle(quiet ? Color.mutedForeground : Color(.foreground))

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
    let state: String =
      switch call.state {
      case .done:
        String(localized: ", done", table: "Today", comment: "Said after a finished block's title")
      case .skipped:
        String(
          localized: ", skipped", table: "Today", comment: "Said after a skipped block's title")
      case .todo:
        ""
      }

    return [name.title, name.situation].compactMap(\.self).joinedFacts() + state
  }
}

/// Main's locked unit call: what it needs, and that the plan goes on without it.
struct PlanCallGateSheet: View {
  @Environment(\.planSheetOpen) private var sheetOpen

  var body: some View {
    DetailsSheet(title: CallStartFooter.lockedTitle) {
      Section {
        CallStartFooter.lockedLine
          .foregroundStyle(.mutedForeground)
      }
    } footer: {
      SubscribeButton(action: sheetOpen.map { open in { open.subscribe() } })
        .buttonStyle(.mainAction)
    }
  }
}
