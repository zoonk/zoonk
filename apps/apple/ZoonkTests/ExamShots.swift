import HTTPTypes
import OpenAPIRuntime
import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the exam page, written only on demand:
/// `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test ONLY_TESTING=ZoonkTests/ExamShots` (an
/// iPad destination for the wide page). A DELE exam with its speaking paper in place, from the top
/// and as the Collection's Heart door opens it, at its Speaking section; and an exam with no format,
/// whose subjects and topics show instead.
@MainActor
final class ExamShots: XCTestCase {
  func testWritesPictures() async throws {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    let size = UIDevice.current.userInterfaceIdiom == .pad ? "tablet" : "phone"

    let shots: [(String, String, Bool, Bool)] = [
      ("exam-speaking-top", DeleExamTransport.json, false, false),
      ("exam-speaking-opened", DeleExamTransport.json, true, false),
      ("exam-speaking-opened-dark", DeleExamTransport.json, true, true),
      ("exam-map", try DeleExamTransport.mapJSON(), false, false),
      ("exam-map-dark", try DeleExamTransport.mapJSON(), false, true),
    ]

    for (shot, json, opensAtSpeaking, dark) in shots {
      let dependencies = AppDependencies.hosted(transport: DeleExamTransport(json: json))
      let exam = dependencies.examStore.exam(goalId: DeleExamTransport.goalId)
      await exam.load()
      let view = try XCTUnwrap(exam.value, "\(exam.state)")
      let window = try show(
        NavigationStack {
          ExamList(exam: view, options: nil, opensAtSpeaking: opensAtSpeaking)
        }
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles())
      window.overrideUserInterfaceStyle = dark ? .dark : .light
      try await waitForLayout(in: window)
      try await Task.sleep(for: .seconds(1))
      let name = "\(shot)-\(size)"
      try writeRender(scenario: name, named: name, in: folder)
      window.isHidden = true
    }
  }
}

private struct DeleExamTransport: ClientTransport {
  static let goalId = "00000000-0000-4000-8000-0000000000d1"

  let json: String

  func send(
    _ request: HTTPRequest, body: HTTPBody?, baseURL: URL, operationID: String
  ) async throws -> (HTTPResponse, HTTPBody?) {
    guard operationID == "getExam" else { return (HTTPResponse(status: .noContent), nil) }

    return (
      HTTPResponse(status: .ok, headerFields: [.contentType: "application/json"]),
      HTTPBody(json)
    )
  }

  /// The DELE exam with no format and no speaking paper: its map shows instead.
  static func mapJSON() throws -> String {
    var exam = try XCTUnwrap(
      JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any])
    exam["map"] = try JSONSerialization.jsonObject(with: Data(map.utf8))
    exam["format"] = [Any]()
    exam["speaking"] = NSNull()
    return String(decoding: try JSONSerialization.data(withJSONObject: exam), as: UTF8.self)
  }

  private static let map = #"""
    {"hasFrequency":true,"topicCount":9,
     "questionsSource":{"edition":"DELE 2025","title":"Key","url":"https://examenes.cervantes.es/key.pdf"},
     "subjects":[
      {"colorKey":"languages","frequency":"high","group":null,"level":null,"name":"Reading","questions":30,"share":null,
       "topics":[{"appearances":null,"frequency":"high","name":"Notices and short texts"},
        {"appearances":null,"frequency":null,"name":"Literature"}]},
      {"colorKey":"general","frequency":"medium","group":null,"level":null,"name":"Listening","questions":25,"share":null,
       "topics":[{"appearances":null,"frequency":null,"name":"Announcements"},{"appearances":null,"frequency":null,"name":"Interviews"}]},
      {"colorKey":"math","frequency":"high","group":"Day 2","level":null,"name":"Grammar","questions":null,"share":0.25,
       "topics":[{"appearances":12,"frequency":"high","name":"Subjunctive"},{"appearances":9,"frequency":"high","name":"Past tenses"},
        {"appearances":3,"frequency":"medium","name":"Prepositions"}]}]}
    """#

  static let json = #"""
    {
      "map":null,
      "progress":{"improved":[],"mocks":[{"finishedAt":"2026-12-07T00:29:10.476Z","number":1,"percent":70,"purpose":"planned","shape":null}],"needsWork":[],"subjects":[{"change":null,"name":"Comprensión de lectura","percents":[75],"colorKey":"general"},{"change":null,"name":"Comprensión auditiva","percents":[64],"colorKey":"health"}]},
      "calibration":null,
      "checklist":["documents","blackPen"],
      "cutoff":null,
      "dayBefore":"light",
      "days":[{"date":"2027-05-21","label":null,"startTime":"09:00"}],
      "daysEstimated":false,
      "daysLeft":340,
      "estimate":null,
      "examDocument":"notice",
      "examName":"DELE B1",
      "format":[{"date":"2027-05-21","day":1,"minutes":220,"parts":[{"name":"Comprensión de lectura","questions":30,"written":false},{"name":"Comprensión auditiva","questions":25,"written":false},{"name":"Expresión e interacción escritas","questions":null,"written":true}]}],
      "goalId":"00000000-0000-4000-8000-0000000000d1",
      "mocks":[{"blockId":"d0790c31-d96e-8a01-823f-778161887c13","correct":38,"examQuestions":55,"finishedAt":"2026-12-07T00:29:10.476Z","measure":69,"number":1,"purpose":"planned","scoring":"raw","shape":null,"total":55}],
      "mocksRequirePlus":false,
      "namedMonth":false,
      "nextMock":null,
      "runningMocks":[],
      "noSitting":null,
      "noticeDay":null,
      "passMarks":null,
      "prepared":true,
      "remainingPlannedMocks":2,
      "result":null,
      "scoring":{"method":"raw","note":null,"noticeScale":null,"rule":null,"scale":null,"stated":true,"wrongPenalty":0},
      "sessionsDone":15,
      "speaking":{"exam":"dele","language":"es","level":"B1","paper":"Expresión e interacción orales","source":"https://examenes.cervantes.es/es/dele/examenes/b1","title":"DELE B1","access":"open","minutes":{"min":15,"max":15},"prepMinutes":15,"prepTasks":["t1","t2"],"tasks":[{"activity":"presentTopic","key":"t1","minutes":{"min":2,"max":3},"mode":"monologue","name":"Presentación de un tema","options":2,"prepMinutes":15,"prepShared":null,"role":"examiner","stimulus":"topic","criteria":[{"key":"coherence","name":"Coherencia"},{"key":"fluency","name":"Fluidez"}],"lastTry":{"atLevel":1,"nearLevel":1,"rated":3,"conversationId":"00000000-0000-4000-8000-0000000000c1"}},{"activity":"interviewOnTalk","key":"t2","minutes":{"min":3,"max":4},"mode":"interaction","name":"Conversación sobre la presentación","options":1,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"topic","criteria":[{"key":"interaction","name":"Interacción"}],"lastTry":null},{"activity":"describePhoto","key":"t3","minutes":{"min":2,"max":3},"mode":"monologue","name":"Descripción de una fotografía","options":2,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"photos","criteria":[{"key":"range","name":"Alcance"}],"lastTry":null},{"activity":"negotiate","key":"t4","minutes":{"min":2,"max":3},"mode":"rolePlay","name":"Diálogo en una situación simulada","options":1,"prepMinutes":0,"prepShared":null,"role":"examiner","stimulus":"topic","criteria":[{"key":"accuracy","name":"Corrección"}],"lastTry":null}]},
      "speakingMock":null,
      "speakingMockPaused":false,
      "stage":"preparing",
      "targetScore":null,
      "timeZone":"Europe/Madrid",
      "tools":[],
      "writtenProjection":null
    }
    """#
}
