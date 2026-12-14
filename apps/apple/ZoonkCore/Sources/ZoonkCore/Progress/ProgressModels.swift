import Foundation

public struct ActivitySummary: Codable, Equatable, Sendable {
  public let learningDays: Int
  public let totalLearningSeconds: Int
  public let totalLessonCompletions: Int

  public init(learningDays: Int, totalLearningSeconds: Int, totalLessonCompletions: Int) {
    self.learningDays = learningDays
    self.totalLearningSeconds = totalLearningSeconds
    self.totalLessonCompletions = totalLessonCompletions
  }
}

public struct ActivityProgress: Codable, Equatable, Sendable {
  public let days: [ActivityProgressDay]
  public let summary: ActivitySummary

  public init(days: [ActivityProgressDay], summary: ActivitySummary) {
    self.days = days
    self.summary = summary
  }
}

public struct ActivityProgressDay: Codable, Equatable, Identifiable, Sendable {
  public let date: ProgressDate
  /// Everything finished that day: lessons, replays, reviews, practice, calls, mocks and tests.
  public let lessonCompletions: Int
  public let timeSpentSeconds: Int

  public init(date: ProgressDate, lessonCompletions: Int, timeSpentSeconds: Int) {
    self.date = date
    self.lessonCompletions = lessonCompletions
    self.timeSpentSeconds = timeSpentSeconds
  }

  public var id: ProgressDate { date }
}

public struct EnergyProgress: Codable, Equatable, Sendable {
  public let currentEnergy: Double
  public let days: [EnergyProgressDay]
  public let insights: EnergyInsights?

  public init(currentEnergy: Double, days: [EnergyProgressDay], insights: EnergyInsights?) {
    self.currentEnergy = currentEnergy
    self.days = days
    self.insights = insights
  }
}

public struct EnergyProgressDay: Codable, Equatable, Identifiable, Sendable {
  public let date: ProgressDate
  public let energy: Double?

  public init(date: ProgressDate, energy: Double?) {
    self.date = date
    self.energy = energy
  }

  public var id: ProgressDate { date }
}

public struct EnergyInsights: Codable, Equatable, Sendable {
  public let averageEnergy: Double
  public let fullEnergyDays: Int

  public init(averageEnergy: Double, fullEnergyDays: Int) {
    self.averageEnergy = averageEnergy
    self.fullEnergyDays = fullEnergyDays
  }
}

public struct LevelProgress: Codable, Equatable, Sendable {
  public let belt: ProgressBelt
  public let bpPerLevel: Int
  public let bpToNextLevel: Int
  public let isMaxLevel: Bool
  public let level: Int
  /// The belt after this one and the Brain Power it takes; nil on Black, the last belt.
  public let nextBelt: NextBelt?
  public let progressInLevel: Int
  public let totalBrainPower: Int

  public init(
    belt: ProgressBelt, bpPerLevel: Int, bpToNextLevel: Int, isMaxLevel: Bool, level: Int,
    nextBelt: NextBelt?, progressInLevel: Int, totalBrainPower: Int
  ) {
    self.belt = belt
    self.bpPerLevel = bpPerLevel
    self.bpToNextLevel = bpToNextLevel
    self.isMaxLevel = isMaxLevel
    self.level = level
    self.nextBelt = nextBelt
    self.progressInLevel = progressInLevel
    self.totalBrainPower = totalBrainPower
  }
}

public struct NextBelt: Codable, Equatable, Sendable {
  public let belt: ProgressBelt
  public let brainPowerToGo: Int
  public let startBrainPower: Int

  public init(belt: ProgressBelt, brainPowerToGo: Int, startBrainPower: Int) {
    self.belt = belt
    self.brainPowerToGo = brainPowerToGo
    self.startBrainPower = startBrainPower
  }
}

public enum ProgressBelt: String, CaseIterable, Codable, Equatable, Sendable {
  case white
  case yellow
  case orange
  case green
  case blue
  case purple
  case brown
  case red
  case gray
  case black
}

public struct ScorePerformance: Codable, Equatable, Sendable {
  public let correctAnswers: Int
  public let incorrectAnswers: Int
  public let score: Double
  public let totalAnswers: Int

  public init(correctAnswers: Int, incorrectAnswers: Int, score: Double, totalAnswers: Int) {
    self.correctAnswers = correctAnswers
    self.incorrectAnswers = incorrectAnswers
    self.score = score
    self.totalAnswers = totalAnswers
  }
}

public struct ScoreProgress: Codable, Equatable, Sendable {
  public let dataPoints: [ScoreProgressPoint]
  public let performance: ScorePerformance
  public let periodEnd: ProgressDate
  public let periodStart: ProgressDate

  public init(
    dataPoints: [ScoreProgressPoint], performance: ScorePerformance, periodEnd: ProgressDate,
    periodStart: ProgressDate
  ) {
    self.dataPoints = dataPoints
    self.performance = performance
    self.periodEnd = periodEnd
    self.periodStart = periodStart
  }
}

public struct ScoreProgressPoint: Codable, Equatable, Identifiable, Sendable {
  public let date: ProgressDate
  public let performance: ScorePerformance

  public init(date: ProgressDate, performance: ScorePerformance) {
    self.date = date
    self.performance = performance
  }

  public var id: ProgressDate { date }
}

public struct ScorePatterns: Codable, Equatable, Sendable {
  public let dayparts: [DaypartScorePattern]
  public let dayVerdict: PatternVerdict<WeekdayScorePattern>
  public let minimumAnswers: Int
  public let strongestDaypart: DaypartScorePattern?
  public let strongestWeekday: WeekdayScorePattern?
  public let timeVerdict: PatternVerdict<DaypartScorePattern>
  public let weekdays: [WeekdayScorePattern]

  public init(
    dayparts: [DaypartScorePattern], dayVerdict: PatternVerdict<WeekdayScorePattern>,
    minimumAnswers: Int, strongestDaypart: DaypartScorePattern?,
    strongestWeekday: WeekdayScorePattern?, timeVerdict: PatternVerdict<DaypartScorePattern>,
    weekdays: [WeekdayScorePattern]
  ) {
    self.dayparts = dayparts
    self.dayVerdict = dayVerdict
    self.minimumAnswers = minimumAnswers
    self.strongestDaypart = strongestDaypart
    self.strongestWeekday = strongestWeekday
    self.timeVerdict = timeVerdict
    self.weekdays = weekdays
  }
}

public enum PatternVerdict<Pattern: Codable & Equatable & Sendable>: Codable, Equatable, Sendable {
  case best(Pattern)
  case even(points: Int)
  case notEnough

  public var best: Pattern? {
    if case .best(let group) = self {
      return group
    }

    return nil
  }
}

public struct DaypartScorePattern: Codable, Equatable, Identifiable, Sendable {
  public let daypart: ProgressDaypart
  public let performance: ScorePerformance

  public init(daypart: ProgressDaypart, performance: ScorePerformance) {
    self.daypart = daypart
    self.performance = performance
  }

  public var id: ProgressDaypart { daypart }
}

public enum ProgressDaypart: String, CaseIterable, Codable, Equatable, Sendable {
  case night
  case morning
  case afternoon
  case evening
}

public struct WeekdayScorePattern: Codable, Equatable, Identifiable, Sendable {
  public let performance: ScorePerformance
  public let weekday: ProgressWeekday

  public init(performance: ScorePerformance, weekday: ProgressWeekday) {
    self.performance = performance
    self.weekday = weekday
  }

  public var id: ProgressWeekday { weekday }
}

public enum ProgressWeekday: String, CaseIterable, Codable, Equatable, Sendable {
  case sunday
  case monday
  case tuesday
  case wednesday
  case thursday
  case friday
  case saturday
}
