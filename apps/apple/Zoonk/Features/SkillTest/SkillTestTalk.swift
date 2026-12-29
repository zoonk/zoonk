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
  /// Something was said in a call that stopped before it was handed in.
  @Binding var unheard: Bool
  let ended: (Bool) -> Void

  var body: some View {
    let character = conversation.character
    Group {
      if let call, call.phase == .failed, let failure = call.failure {
        let title =
          failure == .ended
          ? Text("Your call time is up", tableName: "SkillTest")
          : failure == .dropped
            ? Text("The call dropped", tableName: "Voice")
            : CallRefusal.title(failure, limit: call.limit, now: .now)
        GateScreen(title: title, symbol: CallRefusal.symbol(failure)) {
          switch failure {
          case .callsPaused:
            Text("Your time is stopped. Come back any time to finish it.", tableName: "SkillTest")
          case .ended: Text("What you said so far counts.", tableName: "SkillTest")
          case .connect, .dropped:
            Text("Call again to go on from where you were.", tableName: "SkillTest")
          default: CallRefusal.text(failure, limit: call.limit, now: .now)
          }
        }
      } else {
        FillingScrollView(fillsHeight: true) {
          VStack(alignment: .leading, spacing: 24) {
            Text(verbatim: conversation.situation).typeStyle(.question).lineLimit(nil).fixedSize(
              horizontal: false, vertical: true)
            Spacer(minLength: 0)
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
            }.frame(maxWidth: .infinity).multilineTextAlignment(.center)
            Spacer(minLength: 0)
          }.frame(maxWidth: 600).scenePadding()
        }
      }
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
      } else if let call, call.failure == .ended {
        PracticeMainButton(title: LocalizedStringResource("Continue", table: "Practice")) {
          end(call)
        }
      } else {
        if silent {
          VStack(alignment: .leading, spacing: 4) {
            Text("We didn’t hear you", tableName: "SkillTest")
            Text("Check your microphone, then call again.", tableName: "SkillTest")
          }.frame(maxWidth: .infinity, alignment: .leading).foregroundStyle(.destructiveText)
        }
        if call?.micBlocked == true {
          Text("Allow the microphone. The test ends with a call.", tableName: "SkillTest")
          CallMicrophoneOff(onType: nil)
        }
        PracticeActionRow {
          if let call, call.soFar != nil {
            PracticeSecondaryButton(
              title: LocalizedStringResource("Finish here", table: "SkillTest"), icon: nil
            ) { end(call) }
          }
          Button(action: connect) {
            if call?.phase == .failed {
              Text("Call again", tableName: "Voice")
            } else {
              CallButtonTitle(callee: character.name)
            }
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
        if phase == .failed, call?.soFar != nil { unheard = true }
        let live = phase == .ended && call?.soFar != nil
        if live {
          call?.leave()
          call = nil
        }
        ended(live)
      }
    }
    .onChange(of: scene) { _, state in
      if state == .background { interrupt() }
    }
    // A phone call answered from its banner takes the audio and never covers the app.
    .task { for await _ in SharedAudioSession.interruptions() { interrupt() } }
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

  /// Something else took the call over, so it stops where it was, to go on with while there's time:
  /// handed in, what was said so far would be all of it.
  private func interrupt() {
    guard talking else { return }
    connecting.leave()
    if call?.soFar != nil { unheard = true }
    call?.leave()
    talking = false
    if call?.phase != .failed { call = nil }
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
      if created.micBlocked, !Task.isCancelled { talking = false }
      return true
    }
  }
}
