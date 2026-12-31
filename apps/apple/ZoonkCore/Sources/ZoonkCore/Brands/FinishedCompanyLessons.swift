import Foundation
import Observation

/// The lessons of companies' pages someone finished on this device. Only the device knows, with an
/// account or without one.
@MainActor
@Observable
public final class FinishedCompanyLessons {
  private static let key = "brands.finishedLessons"
  /// Far more than anyone finishes, so what a device keeps never grows without end.
  private static let most = 500

  private var ids: [String]
  @ObservationIgnored private let defaults: UserDefaults

  public init(defaults: UserDefaults) {
    self.defaults = defaults
    ids = defaults.stringArray(forKey: Self.key) ?? []
  }

  public func contains(_ lessonID: String) -> Bool { ids.contains(lessonID) }

  public func progress(in course: CompanyCourse) -> CompanyCourseProgress {
    let finished = Set(ids)
    return CompanyCourseProgress(course) { finished.contains($0) }
  }

  func keep(_ lessonID: String) {
    ids = Array((ids.filter { $0 != lessonID } + [lessonID]).suffix(Self.most))
    defaults.set(ids, forKey: Self.key)
  }
}
