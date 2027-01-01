/// One hour of a week, by the school's clock.
public struct WeekHour: Hashable, Identifiable, Sendable {
  /// `yyyy-MM-dd`.
  public let day: String
  public let hour: Int
  public var id: Self { self }

  public init(day: String, hour: Int) {
    self.day = day
    self.hour = hour
  }
}

/// A part of one day a teacher can meet families in, as `HH:mm`.
public struct Evening: Hashable, Sendable {
  public let day: String
  public let starts: String
  public let ends: String
}

extension Collection<WeekHour> {
  /// Hours one after the other are one evening, so talks go on across them without a gap. As the web's
  /// `toEvenings`.
  public var evenings: [Evening] {
    var spans: [(day: String, from: Int, to: Int)] = []

    for one in sorted(by: { ($0.day, $0.hour) < ($1.day, $1.hour) }) {
      if let last = spans.last, last.day == one.day, last.to == one.hour {
        spans[spans.count - 1].to = one.hour + 1
      } else {
        spans.append((one.day, one.hour, one.hour + 1))
      }
    }

    return spans.map {
      // A day has no 24:00, so its last hour ends a minute before.
      Evening(day: $0.day, starts: clock($0.from), ends: $0.to > 23 ? "23:59" : clock($0.to))
    }
  }

  private func clock(_ hour: Int) -> String { (hour < 10 ? "0" : "") + "\(hour):00" }
}
