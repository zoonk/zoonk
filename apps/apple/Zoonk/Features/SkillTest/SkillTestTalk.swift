import SwiftUI
import UIKit

struct SkillTestTalk: View {
  @Environment(VoiceServices.self) private var voice
  @Environment(\.scenePhase) private var scene
  @State private var call: LiveCall?
  @State private var connecting = VisitRequest<Bool>()
  @State private var confirmEnd = false
  let conversation: LanguageConversation
  @Binding var talking: Bool
  @Binding var silent: Bool
  let ended: (Bool) -> Void

  var body: some View {
    let character = conversation.character
    ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        Text(verbatim: conversation.situation).typeStyle(.question).lineLimit(nil).fixedSize(
          horizontal: false, vertical: true)
        VStack(spacing: 8) {
          Text(character.name.prefix(1).uppercased()).typeStyle(.momentReadout).frame(
            width: 112, height: 112
          )
          .background(Color.muted, in: .circle)
          .overlay {
            Circle().strokeBorder(
              call?.signals.isCharacterTalking == true ? Color.mutedForeground : .clear,
              lineWidth: 3)
          }
          .accessibilityHidden(true)
          Text(verbatim: character.name).typeStyle(.section)
          Text(verbatim: character.role).typeStyle(.meta).foregroundStyle(.mutedForeground)
        }.frame(maxWidth: .infinity).padding(.vertical, 36)
      }.scenePadding().readableColumn(600)
    }.bottomBar {
      if let call, talking {
        HStack(spacing: 12) {
          CallTurnRow(call: call, conversation: conversation)
          Button(action: call.toggleMute) {
            Label {
              Text("Mute", tableName: "Voice")
            } icon: {
              Image(systemName: call.muted ? "mic.slash.fill" : "mic.fill")
            }
          }.buttonStyle(.outline.round).labelStyle(.iconOnly).disabled(call.phase != .live)
            .accessibilityAddTraits(call.muted ? .isSelected : [])
          Button(role: .destructive) {
            if call.phase == .live, Double(call.callSeconds) - call.elapsed(at: .now) > 10 {
              confirmEnd = true
            } else {
              end(call)
            }
          } label: {
            Label {
              Text("End", tableName: "Voice")
            } icon: {
              Image(systemName: "phone.down.fill")
            }
          }.buttonStyle(.outline.round).labelStyle(.iconOnly)
        }.controlSize(.large)
      } else {
        if silent {
          Text(
            "We didn’t hear you. Check your microphone, then call again.", tableName: "SkillTest"
          ).foregroundStyle(.destructiveText)
        }
        if let call, call.phase == .failed {
          if call.micBlocked {
            Text("Allow the microphone. The test ends with a call.", tableName: "SkillTest")
          } else if call.soFar != nil {
            Text("The call dropped", tableName: "SkillTest")
          } else {
            Text("The call didn’t connect", tableName: "SkillTest")
          }
        }
        PracticeActionRow {
          if let call, call.soFar != nil {
            PracticeSecondaryButton(
              title: LocalizedStringResource(
                "Finish", table: "Practice",
                comment: "[finish-button] Sends a test's answers to be graded."), icon: nil
            ) { end(call) }
          }
          Button(action: connect) {
            CallButtonTitle(callee: character.name)
          }.buttonStyle(.mainAction)
        }
      }
    }.toolbar {
      if let call, talking && call.signals.hasGreeted {
        ToolbarItem(placement: .principal) { CallHeader(call: call) }
      }
    }.alert(Text("End the call now?", tableName: "SkillTest"), isPresented: $confirmEnd) {
      Button(role: .cancel) {
      } label: {
        Text("Keep talking", tableName: "SkillTest")
      }
      Button(role: .destructive) {
        call?.hangUp()
      } label: {
        Text("End", tableName: "Voice")
      }
    } message: {
      Text("You can’t call again, and there’s still time to talk.", tableName: "SkillTest")
    }
    .onChange(of: call?.phase) { _, phase in
      UIApplication.shared.isIdleTimerDisabled = phase == .live
      if phase == .ended || phase == .failed {
        talking = false
        let live = phase == .ended && call?.soFar != nil
        if live {
          call?.leave()
          call = nil
        }
        ended(live)
      }
    }
    .onChange(of: scene) { _, state in
      if state == .background, talking, let call { end(call) }
    }
    .onVisitEnd {
      connecting.leave()
      call?.leave()
      UIApplication.shared.isIdleTimerDisabled = false
    }
  }

  private func end(_ current: LiveCall) {
    if current.phase == .failed {
      call = nil
      ended(current.soFar != nil)
    } else if current.endFromControl() {
      connecting.leave()
      call = nil
      talking = false
      ended(false)
    }
  }

  private func connect() {
    guard !talking else { return }
    talking = true
    silent = false
    let previous = call
    connecting.run {
      await previous?.settled()
      guard !Task.isCancelled else { return nil }
      let soFar = previous?.soFar
      previous?.leave()
      let created = LiveCall(
        conversation: conversation,
        client: .live(
          conversationId: conversation.id, voice: voice, api: voice.liveCalls, skillTest: true),
        soFar: soFar)
      call = created
      await created.start()
      return true
    }
  }
}
