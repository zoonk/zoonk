import Foundation
import WebKit

struct CodeProgramRun: Equatable, Sendable {
  enum Stop: String, Sendable {
    case done, error, timeout, tooMuchOutput, unavailable
  }

  var stop: Stop
  var output = ""
  var errorOutput = ""
  var error: String?
  var errorLine: Int?
  var readLines: Int?
  /// A run on our servers, whose output the server grades: the answer names it.
  var runID: String?

  /// Byte for byte, as core grades output, so a run that printed "é" another way replaces the last.
  static func == (lhs: Self, rhs: Self) -> Bool {
    lhs.stop == rhs.stop && lhs.output.isSameProgram(as: rhs.output)
      && lhs.errorOutput.isSameProgram(as: rhs.errorOutput)
      && (lhs.error.map(\.utf8).map(Array.init) == rhs.error.map(\.utf8).map(Array.init))
      && lhs.errorLine == rhs.errorLine && lhs.runID == rhs.runID && lhs.readLines == rhs.readLines
  }
}

/// Runs a learner's program on the device, never on our servers, in main's sandbox
/// (`CodeWorkerSources`). Closing the runner, or dropping it, releases the page and everything in it.
@MainActor
final class CodeProgramRunner {
  private let page: CodeSandboxPage

  init(interpreter: DeviceInterpreter, timeLimit: TimeInterval? = nil) {
    page = CodeSandboxPage(
      html: CodeWorkerSources.page(
        interpreter, timeLimit: timeLimit ?? TimeInterval(interpreter.timeLimitSeconds)))
  }

  /// False when the runtime didn't load, like when offline.
  func warmUp() async -> Bool {
    (try? await page.call("return await warmUp()")) as? Bool ?? false
  }

  /// `input` is the lines the program reads, in order; past the last one, input ends.
  func run(_ code: String, input: [String] = []) async -> CodeProgramRun {
    guard
      let result = try? await page.call(
        "return await run({ code, input })", arguments: ["code": code, "input": input])
        as? [String: Any]
    else {
      return CodeProgramRun(stop: .unavailable)
    }

    return CodeProgramRun(
      stop: (result["stop"] as? String).flatMap(CodeProgramRun.Stop.init) ?? .unavailable,
      output: result["output"] as? String ?? "",
      errorOutput: result["errorOutput"] as? String ?? "",
      error: result["message"] as? String,
      errorLine: result["line"] as? Int, readLines: result["readLines"] as? Int)
  }

  func close() {
    page.close()
  }
}

/// A hidden page hosting one of `CodeWorkerSources`' pages, loaded on the first call. Closing it,
/// or dropping it, releases the page and everything in it.
@MainActor
final class CodeSandboxPage {
  /// Nothing a page does is saved on the device; sharing one store lets a later activity reuse
  /// what an earlier one cached.
  private static let dataStore = WKWebsiteDataStore.nonPersistent()

  private let html: String
  private var page: Task<WebPage, any Error>?

  init(html: String) {
    self.html = html
  }

  func close() {
    page?.cancel()
    page = nil
  }

  func call(_ body: String, arguments: [String: Any] = [:]) async throws -> Any? {
    do {
      return try await loadedPage().callJavaScript(body, arguments: arguments)
    } catch {
      // A page that didn't load, or whose process ended, starts over on the next call.
      page = nil
      throw error
    }
  }

  private func loadedPage() async throws -> WebPage {
    if let page {
      return try await page.value
    }

    let html = html
    let loading = Task {
      var configuration = WebPage.Configuration()
      configuration.websiteDataStore = Self.dataStore
      let page = WebPage(configuration: configuration)
      for try await _ in page.load(html: html) {}
      return page
    }
    page = loading
    return try await loading.value
  }
}
