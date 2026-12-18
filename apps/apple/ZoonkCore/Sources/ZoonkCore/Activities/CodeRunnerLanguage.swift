/// A code runner's or tracer's language: what the server says about it on the step, so a language
/// this build has never seen still shows its name and runs, or the catalog's name when an older
/// server sends nothing.
public struct CodeRunnerLanguage: Equatable, Sendable {
  public let id: String
  public let name: String
  public let fileName: String?
  public let interpreter: DeviceInterpreter?

  @MainActor
  public init(id: String, descriptor: CodeLanguageDescriptor?, catalog: CodeLanguages) {
    self.id = id
    name = descriptor?.name ?? catalog.language(named: id)?.name ?? id
    fileName = descriptor?.fileName
    interpreter = descriptor?.runsOnDevice == false ? nil : DeviceInterpreter(rawValue: id)
  }

  public var runsOnDevice: Bool { interpreter != nil }
}

/// The languages this build runs on the device (`CodeWorkerSources`); every other one runs on our
/// servers (`CodeRunAPI`).
public enum DeviceInterpreter: String, Sendable {
  /// HTML prints its parsed tree, as core's `htmlTree` does: scripts never run.
  case html, javascript, python

  public static func hasPythonSyntaxHint(_ diagnostic: String) -> Bool {
    [
      "SyntaxError: invalid syntax. Perhaps you forgot a comma?",
      "SyntaxError: unterminated string literal",
      "SyntaxError: '(' was never closed",
      "SyntaxError: expected ':'",
    ].contains(where: diagnostic.hasPrefix)
  }

  public var timeLimitSeconds: Int {
    self == .python ? 5 : 3
  }
}
