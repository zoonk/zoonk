/// A code runner's or tracer's language: what the server says about it on the step, so a language
/// this build has never seen still shows its name and runs, or the catalog's name when an older
/// server sends nothing.
struct CodeRunnerLanguage: Equatable, Sendable {
  /// The step's `language` as core names it; our servers run the program under it.
  let id: String
  let name: String
  /// Nil when the server sent no descriptor; the header then names the language.
  let fileName: String?
  /// Nil when the program runs on our servers.
  let interpreter: DeviceInterpreter?

  @MainActor
  init(id: String, descriptor: CodeLanguageDescriptor?, catalog: CodeLanguages = .shared) {
    self.id = id
    name = descriptor?.name ?? catalog.language(named: id)?.name ?? id
    fileName = descriptor?.fileName
    interpreter = descriptor?.runsOnDevice == false ? nil : DeviceInterpreter(rawValue: id)
  }

  var runsOnDevice: Bool { interpreter != nil }
}

/// The languages this build runs on the device (`CodeWorkerSources`); every other one runs on our
/// servers (`CodeRunAPI`).
enum DeviceInterpreter: String, Sendable {
  case javascript, python

  /// Core's `PROGRAM_TIME_LIMIT_MS`.
  var timeLimitSeconds: Int {
    self == .python ? 5 : 3
  }
}
