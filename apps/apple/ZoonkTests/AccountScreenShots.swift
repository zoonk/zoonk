import SwiftUI
import XCTest

@testable import Zoonk

/// Review pictures of the statistics, exam and account screens with made-up data, written only on
/// demand: `TEST_RUNNER_ZOONK_SHOTS=<folder> make -C apps/apple test
/// ONLY_TESTING=ZoonkTests/AccountScreenShots`. With `TEST_RUNNER_ZOONK_LAYOUT_CAPTURE=1`, the
/// light Patterns page is also measured into the folder's `measured/`, as `pr:media adopt` takes
/// a render.
@MainActor
final class AccountScreenShots: XCTestCase {
  func testWritesStatistics() async throws {
    let folder = try shotsFolder()
    let progress = ShotsProgress()

    for section in [nil, StatsSection.activity, .energy, .level, .patterns] as [StatsSection?] {
      let name = section.map { "stats-\($0)" } ?? "stats"

      for scheme in [ColorScheme.light, .dark] {
        try await write(
          StatisticsScreen(section: section), progress: progress, scheme: scheme,
          to: folder.appending(path: "\(name).\(scheme == .dark ? "dark" : "light").png"),
          measuredAs: section == .patterns && scheme == .light ? "stats-patterns" : nil)
      }

      try await write(
        StatisticsScreen(section: section), progress: progress, scheme: .light,
        size: .accessibility3, to: folder.appending(path: "\(name).ax3.png"))
    }

    try await write(
      StatisticsScreen(), progress: ShotsProgress(empty: true), scheme: .light,
      to: folder.appending(path: "stats-empty.light.png"))
  }

  private func shotsFolder() throws -> URL {
    guard let path = ProcessInfo.processInfo.environment["ZOONK_SHOTS"] else {
      throw XCTSkip("Pass TEST_RUNNER_ZOONK_SHOTS=<folder> to write them")
    }

    let folder = URL(fileURLWithPath: path)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder
  }

  private func write(
    _ screen: some View, progress: ShotsProgress, scheme: ColorScheme,
    size: DynamicTypeSize = .large, to file: URL, measuredAs shot: String? = nil
  ) async throws {
    let dependencies = AppDependencies.hosted()
    let store = ProgressStore(api: progress, cache: dependencies.cache)
    let window = try show(
      NavigationStack { screen }
        .environment(store)
        .appDependencies(dependencies)
        .environment(AppRouter())
        .zoonkStyles()
        .dynamicTypeSize(size)
        .preferredColorScheme(scheme))
    window.overrideUserInterfaceStyle = scheme == .dark ? .dark : .light
    try await waitForLayout(in: window)
    try await Task.sleep(for: .milliseconds(900))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 3
    let image = UIGraphicsImageRenderer(bounds: window.bounds, format: format).image { _ in
      window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    try XCTUnwrap(image.pngData()).write(to: file)

    if let shot, LayoutCapture.isOn {
      try measure(shot, in: file.deletingLastPathComponent())
    }

    window.isHidden = true
  }

  /// The layout capture of the frame drawn, with the picture's bytes and build beside it.
  private func measure(_ shot: String, in folder: URL) throws {
    let measured = folder.appending(path: "measured")
    try FileManager.default.createDirectory(at: measured, withIntermediateDirectories: true)
    var capture = LayoutCaptureWriter.capture(
      scenario: shot, screen: shot, picture: measured.appending(path: "\(shot)-phone-light.png"))
    XCTAssertNil(capture["error"], "\(shot): \(capture["error"] ?? "")")

    var picture = try XCTUnwrap(capture["picture"] as? [String: Any])
    picture["build"] = capture["build"]
    capture["picture"] = picture
    try JSONSerialization.data(withJSONObject: capture, options: [.sortedKeys, .prettyPrinted])
      .write(to: measured.appending(path: "\(shot)-phone-light.json"))
  }
}

/// A learner of four months, on a yellow belt.
private struct ShotsProgress: ProgressAPIClient {
  var empty = false

  private static let today = "2026-12-02"

  private static func day(_ offset: Int) -> ProgressDate {
    let date = PlanDate.date(today)!.addingTimeInterval(Double(offset) * 86_400)
    return ProgressDate(PlanDate.isoDate(date))!
  }

  /// A year of days from a Sunday to today.
  private static var days: [ProgressDate] {
    let weekday = PlanDate.weekday(today) ?? 0
    let count = 52 * 7 + weekday + 1
    return (0..<count).map { day($0 - count + 1) }
  }

  func getActivity(token: String) async throws -> ActivityProgress {
    let days = Self.days.enumerated().map { index, date in
      let studied = !empty && index > Self.days.count - 120 && (index * 7) % 5 != 0
      return ActivityProgressDay(
        date: date, lessonCompletions: studied ? 1 + index % 4 : 0,
        timeSpentSeconds: studied ? 300 + (index * 97) % 1800 : 0)
    }
    let studied = days.filter { $0.lessonCompletions > 0 }
    return ActivityProgress(
      days: days,
      summary: ActivitySummary(
        learningDays: studied.count,
        totalLearningSeconds: studied.reduce(0) { $0 + $1.timeSpentSeconds },
        totalLessonCompletions: studied.reduce(0) { $0 + $1.lessonCompletions }))
  }

  func getEnergy(token: String) async throws -> EnergyProgress? {
    guard !empty else { return nil }
    return EnergyProgress(
      currentEnergy: 72,
      days: (0..<30).map { offset in
        EnergyProgressDay(
          date: Self.day(offset - 29), energy: offset < 12 ? nil : 40 + Double(offset) * 2)
      },
      insights: EnergyInsights(averageEnergy: 61, fullEnergyDays: 3))
  }

  func getLevel(token: String) async throws -> LevelProgress? {
    guard !empty else { return nil }
    return LevelProgress(
      belt: .yellow, bpPerLevel: 400, bpToNextLevel: 160, isMaxLevel: false, level: 4,
      nextBelt: NextBelt(belt: .orange, brainPowerToGo: 3_160, startBrainPower: 7_500),
      progressInLevel: 240, totalBrainPower: 4_340)
  }

  func getScore(token: String) async throws -> ScoreProgress? {
    guard !empty else { return nil }
    let performance = ScorePerformance(
      correctAnswers: 71, incorrectAnswers: 29, score: 71, totalAnswers: 100)
    return ScoreProgress(
      dataPoints: (0..<12).map {
        ScoreProgressPoint(
          date: Self.day($0 * 7 - 84),
          performance: ScorePerformance(
            correctAnswers: 6 + $0 % 3, incorrectAnswers: 3, score: 60 + Double($0 % 5) * 4,
            totalAnswers: 9 + $0 % 3))
      }, performance: performance, periodEnd: Self.day(0), periodStart: Self.day(-90))
  }

  func getScorePatterns(token: String) async throws -> ScorePatterns? {
    guard !empty else { return nil }
    let weekdays = ProgressWeekday.allCases.enumerated().map { index, weekday in
      WeekdayScorePattern(
        performance: ScorePerformance(
          correctAnswers: 10 + index, incorrectAnswers: 6, score: 55 + Double((index * 13) % 30),
          totalAnswers: 16 + index), weekday: weekday)
    }
    let dayparts = ProgressDaypart.allCases.enumerated().map { index, daypart in
      DaypartScorePattern(
        daypart: daypart,
        performance: ScorePerformance(
          correctAnswers: 10, incorrectAnswers: 5, score: 50 + Double(index) * 9,
          totalAnswers: index == 0 ? 6 : 15))
    }
    let best = weekdays.max { $0.performance.score < $1.performance.score }!
    return ScorePatterns(
      dayparts: dayparts, dayVerdict: .best(best), minimumAnswers: 10,
      strongestDaypart: dayparts.last, strongestWeekday: best,
      timeVerdict: .best(dayparts.last!), weekdays: weekdays)
  }
}
