import Foundation

/// Tests patterns in a worker on a hidden page, like main, so one that backtracks without end stops
/// at main's `REGEX_TIME_LIMIT_MS` and reads as unable to run: grading stops a regex after 50 ms on
/// the server, so it fails there too. Closing the preview, or dropping it, releases the page.
@MainActor
final class PatternRegexPreview {
  enum Outcome {
    case tested(PatternRegex.Results)
    case unfinished
    case unsafe
    case unavailable

    var results: PatternRegex.Results? {
      if case .tested(let results) = self { return results }
      return nil
    }
  }

  private let page: CodeSandboxPage

  init(timeLimit: TimeInterval = 1) {
    page = CodeSandboxPage(html: CodeWorkerSources.regexPage(timeLimit: timeLimit))
  }

  func test(_ pattern: String, regex: PatternTesterFields.Regex) async -> Outcome {
    let samples = regex.shouldMatch + regex.shouldNotMatch

    guard
      let result = try? await page.call(
        """
        try { new RegExp(source, "u"); } catch { return { stop: "unfinished" }; }
        return safe ? await run({ flags: "u", samples, source }) : { stop: "unsafe" };
        """,
        arguments: ["safe": PatternRegex.isSafe(pattern), "samples": samples, "source": pattern]
      ) as? [String: Any],
      let stop = result["stop"] as? String, stop != "unavailable"
    else {
      return .unavailable
    }

    if stop == "unfinished" { return .unfinished }
    guard stop == "done", let matches = result["matches"] as? [Any] else { return .unsafe }

    let results = zip(samples, matches).enumerated().map { index, item in
      let (sample, found) = item
      let bounds = found as? [String: Any]
      let match = (bounds?["start"] as? Int).flatMap { start in
        (bounds?["end"] as? Int).map { start..<$0 }
      }
      let shouldMatch = index < regex.shouldMatch.count

      return PatternSampleResult(
        sample: sample, match: match, passes: shouldMatch ? match != nil : match == nil)
    }

    return .tested(
      (
        Array(results.prefix(regex.shouldMatch.count)),
        Array(results.dropFirst(regex.shouldMatch.count))
      ))
  }

  func close() {
    page.close()
  }
}
