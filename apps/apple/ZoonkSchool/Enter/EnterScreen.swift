import SwiftUI

/// The way in, whoever it is. `close` leaves it over an app somebody is signed in to.
struct EnterScreen: View {
  let flow: EnterFlow
  var close: (() -> Void)?

  var body: some View {
    NavigationStack(path: Binding(get: { flow.path }, set: { flow.show($0) })) {
      EnterStepView(step: flow.root, flow: flow, close: close)
        .navigationDestination(for: EnterStep.self) {
          EnterStepView(step: $0, flow: flow, close: close)
        }
    }
    .onDisappear { flow.leave() }
  }
}

private struct EnterStepView: View {
  let step: EnterStep
  let flow: EnterFlow
  let close: (() -> Void)?

  var body: some View {
    Group {
      switch step {
      case .email: EmailStep(flow: flow)
      case .emailCode(let email):
        SentCodeStep(
          title: LocalizedStringResource("Type the code we sent to \(email)", table: "Enter"),
          flow: flow)
      case .classCode: ClassCodeStep(flow: flow)
      case .number: NumberStep(flow: flow)
      case .pictures(let number): PictureStep(number: number, flow: flow)
      case .cardCode: CardCodeStep(flow: flow)
      case .camera: CameraStep(flow: flow)
      case .card: CardStep(flow: flow, close: close)
      case .device: DeviceStep(flow: flow)
      case .askTeacher(let schoolLeft): AskTeacherStep(schoolLeft: schoolLeft)
      case .familyAddress: FamilyAddressStep(flow: flow)
      case .familyLink: FamilyLinkStep(flow: flow)
      case .familyCode(let address, let sentTo):
        FamilyCodeStep(address: address, sentTo: sentTo, flow: flow)
      case .familyAccount(_, _, let name, let isOther):
        if isOther {
          OtherPersonStep(name: name, flow: flow, close: close)
        } else {
          FamilyAccountStep(name: name, flow: flow)
        }
      }
    }
    .toolbar {
      if let close {
        ToolbarItem(placement: .topBarTrailing) { Button(role: .close, action: close) }
      }
    }
  }
}

/// The boxes for a code, what was wrong with the last one and how to get another.
struct CodeEntry: View {
  let label: LocalizedStringResource
  var kind = CodeBoxes.Kind.digits
  var wrongWords: LocalizedStringResource?
  var sendsAgain = false
  @Bindable var flow: EnterFlow

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      if flow.problem?.takesAnother != false {
        CodeBoxes(
          code: $flow.code, label: Text(label), kind: kind, isWrong: flow.problem == .wrong,
          isBusy: flow.isBusy, onFull: flow.check)
      }

      ProblemLine(problem: flow.problem, words: flow.problem == .wrong ? wrongWords : nil)

      if sendsAgain, flow.problem != .tooMany {
        Button(action: flow.sendAgain) { Text("Send a new code", tableName: "Enter") }
          .buttonStyle(.outline)
          .disabled(flow.isBusy)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

struct SentCodeStep: View {
  let title: LocalizedStringResource
  let flow: EnterFlow

  var body: some View {
    StepPage(title) {
      CodeEntry(
        label: LocalizedStringResource("Code from the email", table: "Enter"), sendsAgain: true,
        flow: flow)
    }
  }
}
