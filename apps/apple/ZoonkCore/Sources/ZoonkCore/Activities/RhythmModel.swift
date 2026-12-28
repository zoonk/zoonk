import Foundation

public struct RhythmTapperFields: Decodable, Hashable, Sendable {
  /// One bar on a beat grid: "x" is a tap, "." a rest.
  public let pattern: String
  public let rounds: Int
  public let stepsPerBeat: Int
  public let tempo: Int
  public let toleranceMs: Int

  public var hitSteps: [Int] {
    pattern.enumerated().compactMap { $1 == "x" ? $0 : nil }
  }

  public var stepMs: Double {
    60_000 / Double(tempo) / Double(stepsPerBeat)
  }

  public var beatMs: Double {
    stepMs * Double(stepsPerBeat)
  }

  public var beats: Int {
    pattern.count / stepsPerBeat
  }

  /// When each tap should land, in milliseconds from the first step of the first round.
  public var tapTimesMs: [Double] {
    (0..<rounds).flatMap { round in
      hitSteps.map { Double(round * pattern.count + $0) * stepMs }
    }
  }
}

/// Mirrors core's `music.ts` and main's `rhythm-results.ts`: one steady delay (the device's sound, or
/// the learner's) is taken out before judging.
public enum Rhythm {
  /// How far a whole performance may sit from the beat and still count as the device's delay:
  /// Bluetooth headphones add up to about 300 ms, and people anticipate a click a little.
  private static let maxEarlyShiftMs = 80.0
  private static let maxLateShiftMs = 300.0

  /// Once the device's delay was measured, only a small steady drift is still excused.
  private static let maxCalibratedShiftMs = 60.0

  /// A tap more than half a beat from every hit isn't aimed at any of them.
  private static let matchWindowShare = 0.5

  private static func median(_ values: [Double]) -> Double {
    let sorted = values.sorted()

    guard !sorted.isEmpty else {
      return 0
    }

    let middle = sorted.count / 2
    return sorted.count.isMultiple(of: 2)
      ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle]
  }

  /// The steady delay of the device's audio in a performance: the median of each tap's distance
  /// from its beat, capped so a rhythm moved onto other beats isn't excused as delay.
  public static func delayShift(_ rawOffsetsMs: [Double], calibrated: Bool) -> Double {
    let early = calibrated ? maxCalibratedShiftMs : maxEarlyShiftMs
    let late = calibrated ? maxCalibratedShiftMs : maxLateShiftMs

    return min(max(median(rawOffsetsMs), -early), late)
  }

  /// How early (negative) or late each tap was, once the device's steady delay is out: the
  /// measured one when there is one, then the performance's own shift. Taps pair with beats in
  /// time order; nil when the counts differ.
  public static func tapOffsets(deviceDelayMs: Double?, expectedMs: [Double], tapsMs: [Double])
    -> [Double]?
  {
    guard tapsMs.count == expectedMs.count, !tapsMs.isEmpty else {
      return nil
    }

    let raw = zip(tapsMs.sorted(), expectedMs).map { $0 - (deviceDelayMs ?? 0) - $1 }
    let shift = delayShift(raw, calibrated: deviceDelayMs != nil)

    return raw.map { $0 - shift }
  }

  /// core's verdict (`rhythm` expected answer): every tap within the tolerance once the steady
  /// delay is out.
  public static func grade(_ content: ActivityStepContent, _ answer: ActivityAnswer) -> Bool {
    guard let fields = try? content.fields(as: RhythmTapperFields.self),
      let taps = answer.tapTimesMs,
      let offsets = tapOffsets(
        deviceDelayMs: answer.deviceDelayMs, expectedMs: fields.tapTimesMs, tapsMs: taps)
    else {
      return false
    }

    return offsets.allSatisfy { abs($0) <= Double(fields.toleranceMs) }
  }

  public enum TapStatus: Hashable, Sendable {
    case early, late, missed, onTime
  }

  public struct HitResult: Hashable, Sendable {
    public let offsetMs: Double?
    public let status: TapStatus
  }

  /// How each hit went, for showing the learner (grading stays core's): the measured delay comes
  /// out first, taps pair with the nearest hit, the steady delay left comes out as core takes
  /// it out, and leftover taps count as extra.
  public static func results(
    beatMs: Double, deviceDelayMs: Double?, expectedMs: [Double], tapsMs: [Double],
    toleranceMs: Double
  ) -> (hits: [HitResult], extraTaps: Int) {
    let heardTaps = tapsMs.map { $0 - (deviceDelayMs ?? 0) }
    let window = beatMs * matchWindowShare
    var used = Set<Int>()

    let pairs: [Double?] = expectedMs.map { time in
      let nearest = heardTaps.indices
        .filter { !used.contains($0) && abs(heardTaps[$0] - time) <= window }
        .min { abs(heardTaps[$0] - time) < abs(heardTaps[$1] - time) }

      guard let nearest else {
        return nil
      }

      used.insert(nearest)
      return heardTaps[nearest]
    }

    let raw = zip(pairs, expectedMs).compactMap { tap, time in tap.map { $0 - time } }
    let shift = raw.isEmpty ? 0 : delayShift(raw, calibrated: deviceDelayMs != nil)

    let hits = zip(pairs, expectedMs).map { tap, time -> HitResult in
      guard let tap else {
        return HitResult(offsetMs: nil, status: .missed)
      }

      let offset = ChartsMath.jsRound(tap - time - shift)
      let status: TapStatus =
        abs(offset) <= toleranceMs ? .onTime : offset < 0 ? .early : .late

      return HitResult(offsetMs: offset, status: status)
    }

    return (hits, tapsMs.count - raw.count)
  }

  public static func worstHit(_ hits: [HitResult]) -> (hit: HitResult, index: Int)? {
    let off = hits.enumerated().filter { $0.element.status != .onTime }

    if let missed = off.first(where: { $0.element.status == .missed }) {
      return (missed.element, missed.offset)
    }

    let furthest = off.max { abs($0.element.offsetMs ?? 0) < abs($1.element.offsetMs ?? 0) }
    return furthest.map { ($0.element, $0.offset) }
  }
}

extension ActivityAnswer {
  /// A rhythm: the taps in milliseconds from the first step.
  public static func rhythm(tapTimesMs: [Double]) -> ActivityAnswer {
    ActivityAnswer(
      value: .object([
        "kind": .string("rhythm"), "tapTimesMs": .array(tapTimesMs.map(JSONValue.number)),
      ]))
  }

  public var tapTimesMs: [Double]? {
    guard kind == "rhythm", case .array(let items) = value["tapTimesMs"] else {
      return nil
    }

    return items.compactMap { if case .number(let number) = $0 { number } else { nil } }
  }

  /// The device's measured delay, in an answer from when it was measured before a rhythm.
  public var deviceDelayMs: Double? {
    guard case .number(let number) = value["deviceDelayMs"] else {
      return nil
    }

    return number
  }
}
