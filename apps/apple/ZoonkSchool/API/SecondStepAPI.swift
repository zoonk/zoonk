import ZoonkSchoolsAPI

/// The code an adult proves it's them with. Neither ever needs the second step itself.
@MainActor
struct SecondStepAPI {
  let client: SchoolsClient

  /// The address the code went to.
  func send(_ session: AuthenticatedSession) async throws -> String {
    try await client.ask(session) {
      try await $0.sendSecondStepCode(body: .json(.init())).ok.body.json.data.email
    }
  }

  func prove(_ code: String, _ session: AuthenticatedSession) async throws {
    _ = try await client.ask(session) {
      try await $0.proveSecondStep(body: .json(.init(code: code))).ok
    }
  }
}
