import Foundation

struct Pitch {
  /// 1 for a perfectly periodic sound.
  let clarity: Double
  let midi: Double
}

/// McLeod's pitch method: the normalized square difference of the window with itself, lag by lag.
struct PitchDetector {
  private let sampleRate: Double
  private let fft = RealFFT(size: Frame.pitchWindow * 2)
  private let longest: Int
  private let shortest: Int

  init(sampleRate: Double) {
    self.sampleRate = sampleRate
    longest = min(Frame.pitchWindow - 1, Int((sampleRate / PitchLimits.minHz).rounded(.up)))
    shortest = Int(sampleRate / PitchLimits.maxHz)
  }

  func read(_ window: [Double]) -> Pitch? {
    let curve = matchCurve(window)
    let tops = humpTops(curve)
    let highest = tops.map { curve[$0] }.max() ?? 0

    guard let first = tops.first(where: { curve[$0] >= highest * PitchLimits.firstPeakShare })
    else {
      return nil
    }

    let (lag, value) = refine(curve, at: first)
    let midi =
      Pitches.a4Midi + Double(Pitches.semitones) * log2(sampleRate / lag / Pitches.a4Hz)
    return Pitch(clarity: min(1, value), midi: midi)
  }

  private func matchCurve(_ window: [Double]) -> [Double] {
    let size = window.count
    let padded = window + [Double](repeating: 0, count: size)
    let matches = fft.autocorrelation(ofPowers: fft.powers(of: padded))
    var curve = [Double](repeating: 0, count: size)
    var energy = 2 * matches[0]

    for lag in 0...longest {
      if lag > 0 {
        energy -= window[lag - 1] * window[lag - 1] + window[size - lag] * window[size - lag]
      }

      curve[lag] = energy > 0 ? 2 * matches[lag] / energy : 0
    }

    return curve
  }

  /// One index per hump: the highest lag between two crossings of zero.
  private func humpTops(_ curve: [Double]) -> [Int] {
    var tops: [Int] = []
    var index = 1

    while index < longest, curve[index] > 0 {
      index += 1
    }

    while index < longest {
      while index < longest, curve[index] <= 0 {
        index += 1
      }

      var top = index

      while index < longest, curve[index] > 0 {
        if curve[index] > curve[top] {
          top = index
        }

        index += 1
      }

      if index < longest, top >= shortest {
        tops.append(top)
      }
    }

    return tops
  }

  private func refine(_ curve: [Double], at index: Int) -> (lag: Double, value: Double) {
    let before = curve[index - 1]
    let at = curve[index]
    let after = curve[index + 1]
    let bend = before - 2 * at + after

    guard bend != 0 else {
      return (Double(index), at)
    }

    let shift = (before - after) / (2 * bend)
    return (Double(index) + shift, at - (before - after) * shift / 4)
  }
}
