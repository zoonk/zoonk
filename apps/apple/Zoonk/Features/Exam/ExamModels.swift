import Foundation

struct ExamView: Hashable, Decodable, Sendable {
  enum Stage: String, Decodable, Sendable {
    case preparing
    case finalStretch
    case dayBefore
    case examDay
    case afterExam
  }

  enum ChecklistItem: String, OmittableAPIContent, Sendable {
    case documents
    case blackPen
    case route
    case examTime
    case sleep
    case materials
  }

  struct Day: Hashable, Decodable, Sendable {
    var date: String
    var label: String?
    var startTime: String?
  }

  struct FormatDay: Hashable, Decodable, Sendable {
    struct Part: Hashable, Decodable, Sendable {
      var name: String
      var questions: Int?
      var written: Bool
    }

    var date: String?
    var day: Int
    var minutes: Int?
    var parts: [Part]
  }

  struct Map: Hashable, Decodable, Sendable {
    struct Subject: Hashable, Decodable, Sendable, Identifiable {
      struct Topic: Hashable, Decodable, Sendable {
        var appearances: Int?
        var frequency: String?
        var name: String
      }

      var frequency: String?
      var group: String?
      var name: String
      var qualifyingParts: [QualifyingPart]?
      var questions: Int?
      var share: Double?
      var topics: [Topic]

      var id: String { name }
    }

    struct QuestionsSource: Hashable, Decodable, Sendable {
      var edition: String?
      var url: String
    }

    var hasFrequency: Bool
    var questionsSource: QuestionsSource?
    var subjects: [Subject]

    /// Main's `groupSubjects` without modules: subjects with no group first, so none reads as part
    /// of the group above it, then the notice's groups in its order.
    var groups: [(name: String?, subjects: [Subject])] {
      var keys: [String] = []

      for subject in subjects where !keys.contains(subject.group ?? "") {
        keys.append(subject.group ?? "")
      }

      return (keys.filter(\.isEmpty) + keys.filter { !$0.isEmpty }).map { key in
        (key.isEmpty ? nil : key, subjects.filter { ($0.group ?? "") == key })
      }
    }
  }

  struct NoticeDay: Hashable, Decodable, Sendable {
    var dayNumber: Int?
    var date: String
    var estimated: Bool
  }

  struct NoSitting: Hashable, Decodable, Sendable {
    var closest: [String]
    var month: String
  }

  enum SpeakingMock: String, OmittableAPIContent, Sendable {
    case ielts
    case toefl
  }

  struct Progress: Hashable, Decodable, Sendable {
    struct Point: Hashable, OmittableAPIContent, Sendable, Identifiable {
      var finishedAt: Date
      var number: Int
      var percent: Int
      var shape: MockShape?

      var id: Int { number }
    }

    struct Subject: Hashable, Decodable, Sendable, Identifiable {
      var change: Int?
      var colorKey: ExamAreaColor
      var name: String
      var percents: [Int]

      var id: String { name }
    }

    var improved: [String]
    var mocks: [Point]
    var needsWork: [String]
    var subjects: [Subject]
  }

  struct Result: Hashable, Decodable, Sendable {
    var maxScore: Double?
    var passed: Bool?
    var scale: String
    var score: Double?
  }

  struct RunningMock: Hashable, Decodable, Sendable, Identifiable {
    var answered: Int
    var deadline: Date?
    var id: String
    var number: Int
    var questions: Int
    var shape: MockShape?
  }

  struct Scoring: Hashable, Decodable, Sendable {
    struct NoticeScale: Hashable, Decodable, Sendable {
      var max: Double
      var min: Double
      var name: String?
      var passScore: Double?
    }

    enum Scale: String, Decodable, Sendable {
      case ap
      case sat
      case toefl
    }

    var method: MockView.Scoring
    var note: String?
    var noticeScale: NoticeScale?
    var rule: MockView.Scoring?
    var scale: Scale?
    var stated: Bool
    var wrongPenalty: Double
  }

  var calibration: NetCalibration?
  var checklist: [ChecklistItem]
  var days: [Day]
  var daysEstimated: Bool
  var daysLeft: Int?
  var examDocument: ExamDocument
  var examName: String
  var format: [FormatDay]
  var goalId: String
  var map: Map?
  var mocks: [ExamMockSummary]
  var mocksRequirePlus: Bool
  var namedMonth: Bool
  var noSitting: NoSitting?
  var noticeDay: NoticeDay?
  var passMarks: PassMarks?
  var progress: Progress?
  var result: Result?
  var runningMocks: [RunningMock]
  var scoring: Scoring
  var sessionsDone: Int
  /// DELE, DELF or DALF, Goethe-Zertifikat and Cambridge English: the exam's speaking paper.
  var speaking: Components.Schemas.SpeakingPaper?
  var speakingMock: SpeakingMock?
  var speakingMockPaused: Bool
  var stage: Stage
  var tools: [String]
  /// The exam's projected score with its written part; nil for an exam without one.
  var writtenProjection: WrittenProjection?

  var takesResult: Bool { stage == .examDay || stage == .afterExam }
}

struct QualifyingPart: Hashable, Decodable, Sendable {
  let max: Double?
  let minimum: PointsMinimum?
  let name: String
}
