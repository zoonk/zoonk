import SwiftUI

extension View {
  /// Asks whoever is signed in to prove it's them when something they do needs it, over whatever
  /// they're on. Only what's on top can.
  func secondStep(isTop: Bool) -> some View {
    modifier(SecondStepPresentation(isTop: isTop))
  }
}

private struct SecondStepPresentation: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies

  let isTop: Bool

  func body(content: Content) -> some View {
    let step = dependencies.secondStep

    content.sheet(
      isPresented: Binding(
        get: { isTop && step.isAsked }, set: { if !$0, step.isAsked { step.settle(passed: false) } }
      )
    ) {
      if let session = dependencies.sessions.authenticatedSession {
        SecondStepSheet(
          step: step, session: session, api: SecondStepAPI(client: dependencies.client))
      }
    }
  }
}

/// One question: the six digits we emailed.
private struct SecondStepSheet: View {
  let step: SecondStep
  let session: AuthenticatedSession
  let api: SecondStepAPI

  @State private var code = ""
  @State private var sending = VisitRequest<Result<String, EnterProblem>>()
  @State private var checking = VisitRequest<EnterProblem>()

  private var sentTo: String? { try? sending.outcome?.get() }

  private var problem: EnterProblem? {
    if case .failure(let problem) = sending.outcome { problem } else { checking.outcome }
  }

  var body: some View {
    DetailsSheet(title: Text("Confirm it’s you", tableName: "Enter")) {
      Section {
        VStack(alignment: .leading, spacing: 16) {
          if let sentTo {
            Text("Type the code we sent to \(sentTo).", tableName: "Enter")
              .foregroundStyle(.mutedForeground)

            if problem?.takesAnother != false {
              CodeBoxes(
                code: $code, label: Text("Code from the email", tableName: "Enter"),
                isWrong: problem == .wrong, isBusy: checking.isRunning, onFull: check)
            }
          } else if problem == nil {
            PageLoading()
          }

          if let problem {
            FailureLine(message: problem.words, reports: problem == .failed ? .line : nil)
          }

          if problem != .tooMany, sending.outcome != nil {
            Button(action: send) {
              if sentTo == nil {
                Text("Try again", tableName: "Enter")
              } else {
                Text("Send a new code", tableName: "Enter")
              }
            }
            .buttonStyle(.outline)
          }
        }
        .typeStyle(.body)
        .listBlock()
      }
    }
    .onAppear(perform: send)
    .onDisappear {
      sending.leave()
      checking.leave()
    }
    .onChange(of: code) { if !code.isEmpty { checking.outcome = nil } }
  }

  private func send() {
    code = ""
    checking.outcome = nil

    sending.run {
      do {
        return .success(try await api.send(session))
      } catch {
        return .failure(EnterProblem(error))
      }
    }
  }

  private func check(_ typed: String) {
    checking.run {
      do {
        try await api.prove(typed, session)
        return nil
      } catch {
        return EnterProblem(error)
      }
    } then: { problem in
      // Empty boxes, so the next try starts by typing.
      code = ""
      if problem == nil { step.settle(passed: true) }
    }
  }
}
