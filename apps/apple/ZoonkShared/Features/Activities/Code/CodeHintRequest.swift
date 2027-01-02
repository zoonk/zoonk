import Foundation

struct CodeHintRequest: Sendable {
  let id = UUID().uuidString.lowercased()
  let previousHint: String?
  let work: JSONValue

  var body: JSONValue {
    var fields: [String: JSONValue] = ["requestId": .string(id), "work": work]
    fields["previousHint"] = previousHint.map(JSONValue.string)
    return .object(fields)
  }

  static func code(edits: [Int: EditorSource], input: [String], run: CodeProgramRun?) -> JSONValue {
    let lines = edits.sorted { $0.key < $1.key }.map { line, source in
      JSONValue.object(["line": .number(Double(line)), "text": .string(source.text)])
    }
    return .object([
      "kind": .string("code"), "edits": .array(lines), "input": .array(input.map(JSONValue.string)),
      "run": run.flatMap { run -> JSONValue? in
        guard run.stop != .unavailable else { return nil }
        return .object([
          "stop": .string(run.stop.rawValue),
          "output": .string(run.output), "error": run.error.map(JSONValue.string) ?? .null,
          "readLines": run.readLines.map { .number(Double($0)) } ?? .null,
        ])
      } ?? .null,
    ])
  }

  static func sql(query: String, run: SQLRun?) -> JSONValue {
    .object(["kind": .string("sql"), "query": .string(query), "run": run?.hintResult ?? .null])
  }
}

extension SQLRun {
  fileprivate var hintResult: JSONValue {
    if case .done(let result) = self {
      return .object([
        "columns": .array(result.columns.map(JSONValue.string)),
        "rows": .array(result.rows.map(JSONValue.array)), "error": .null,
      ])
    }
    let message: String
    if case .error(let error) = self {
      message = error
    } else {
      message = String(describing: self)
    }
    return .object(["error": .string(message), "columns": .array([]), "rows": .array([])])
  }
}

enum CodeHintOutcome: Sendable {
  case hinted(Components.Schemas.ActivityHint)
  case refused(LessonRunRefusal)
  case alreadyAsked
  case failed
}
