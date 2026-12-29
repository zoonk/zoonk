import SwiftUI

/// Whose turn it is, one state at a time, pinned above the reply.
struct CallTurnRow: View {
  let call: LiveCall
  let conversation: LanguageConversation
  @ScaledMetric(relativeTo: .body) private var markSize = 36.0

  var body: some View {
    HStack(spacing: 12) {
      mark
        .frame(width: markSize, height: markSize)
        .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 2) {
        title
          .typeStyle(.body.weight(.semibold))

        if let detail {
          detail
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .combine)
  }

  private var name: String {
    conversation.character.name
  }

  private var state: LiveCall.Turn {
    call.turn
  }

  @ViewBuilder private var mark: some View {
    switch state {
    case .calling, .reconnecting, .ended:
      ProgressView()
    case .goodbye, .characterTalking:
      Text(name.prefix(1).uppercased())
        .typeStyle(.note.weight(.medium))
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color.muted, in: .circle)
        .overlay {
          Circle().strokeBorder(Color.mutedForeground, lineWidth: 1.5)
        }
    case .muted:
      Image(systemName: "mic.slash")
        .foregroundStyle(.mutedForeground)
    case .typing:
      Image(systemName: "keyboard")
        .foregroundStyle(.mutedForeground)
    case .listening:
      Image(systemName: "mic.fill")
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .overlay {
          Circle().strokeBorder(.tint, lineWidth: 2)
        }
    case .yourTurn:
      Image(systemName: "mic.fill")
        .foregroundStyle(.background)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(.tint, in: .circle)
    }
  }

  private var title: Text {
    switch state {
    case .calling:
      Text("Calling \(name)…", tableName: "Voice")
    case .ended:
      Text("Call ended", tableName: "Voice")
    case .reconnecting:
      Text("Reconnecting…", tableName: "Voice")
    case .goodbye:
      Text(
        "\(name) is saying goodbye", tableName: "Voice")
    case .characterTalking:
      Text("\(name) is talking", tableName: "Voice")
    case .muted:
      Text("Muted", tableName: "Voice")
    case .listening:
      Text(
        "Listening…", tableName: "Voice",
        comment:
          "Call status while Zoonk hears the learner speak.")
    case .typing, .yourTurn:
      Text("Your turn", tableName: "Voice")
    }
  }

  private var detail: Text? {
    switch state {
    case .calling:
      return Text(
        "\(name) answers first.", tableName: "Voice")
    case .reconnecting, .goodbye, .ended:
      return nil
    default:
      break
    }

    if let wrapUp {
      return wrapUp
    }

    switch state {
    case .characterTalking:
      return call.turns.contains(where: { $0.speaker == .learner })
        ? nil
        : Text(
          "Listen, then answer.", tableName: "Voice")
    case .muted:
      return Text(
        "Unmute to answer out loud, or type your reply.", tableName: "Voice")
    case .typing:
      return Text(
        "Type your reply below.", tableName: "Voice")
    case .yourTurn:
      return yourTurnDetail
    default:
      return nil
    }
  }

  private var wrapUp: Text? {
    wrapUpLine(call.signals.wrapUp, name: name).map {
      Text(verbatim: $0)
    }
  }

  private var yourTurnDetail: Text? {
    if call.signals.isQuietLong {
      return Text(
        "Take your time.", tableName: "Voice")
    }

    if !call.signals.hasLearnerSpoken {
      return Text(
        "Answer \(name) out loud.", tableName: "Voice")
    }

    guard conversation.speakingTask == nil,
      let next = conversation.objectives?.first(where: { !call.metLabels.contains($0.label) })
    else {
      return nil
    }

    return Text("Tip: \(next.description)", tableName: "Voice")
  }
}

/// From the talk time, or once every goal is met, until the goodbye.
private func wrapUpLine(_ reason: LiveCallEnding.Reason?, name: String) -> String? {
  switch reason {
  case .time:
    String(
      localized: "Almost time. \(name) will say goodbye after your answer.", table: "Voice")
  case .done:
    String(
      localized: "All goals done. \(name) will wrap up after your answer.", table: "Voice")
  case .goodbye, .quiet, nil:
    nil
  }
}

/// VoiceOver reads the transcript on demand and hears the call itself, so only these changes are
/// spoken: speech over the character's voice would also reach the microphone.
struct CallAnnouncements: ViewModifier {
  let call: LiveCall
  let name: String

  func body(content: Content) -> some View {
    content
      .onChange(of: call.signals.wrapUp) { _, wrapUp in
        if let line = wrapUpLine(wrapUp, name: name) {
          announcePolitely(line)
        }
      }
      .onChange(of: call.muted) { _, muted in
        announcePolitely(
          muted
            ? String(localized: "Muted", table: "Voice")
            : String(
              localized: "Microphone on", table: "Voice", comment: "The learner unmuted themselves"
            ))
      }
      .onChange(of: call.reconnecting) { _, reconnecting in
        if reconnecting {
          announcePolitely(
            String(localized: "Reconnecting…", table: "Voice"))
        }
      }
  }
}
