import Accelerate
import Foundation

/// Finds where a sound starts: many bands getting louder at once, against how much they usually move.
struct OnsetDetector {
  private let fft = RealFFT(size: Frame.onsetWindow)
  private let fade = Hann.window(Frame.onsetWindow)
  private let bands: [Range<Int>]
  private let minGap: Int
  private var past: [[Double]] = []
  private var rises: [Double] = []
  private var sinceOnset: Int

  init(sampleRate: Double) {
    let ratio = OnsetLimits.highestHz / OnsetLimits.lowestHz
    let edges = (0...OnsetLimits.bands).map { band in
      let hz = OnsetLimits.lowestHz * pow(ratio, Double(band) / Double(OnsetLimits.bands))
      return Int((hz * Double(Frame.onsetWindow) / sampleRate).rounded())
    }

    // A headset's microphone can be too slow to hear the highest bands, which then stay silent.
    let highest = Frame.onsetWindow / 2
    bands = zip(edges, edges.dropFirst()).map { from, to in
      min(from, highest)..<min(max(from + 1, to), highest)
    }
    minGap = Int((OnsetLimits.minGapSeconds * sampleRate / Double(Frame.hop)).rounded(.up))
    sinceOnset = minGap
  }

  /// Called once per hop with the newest samples. True one hop after the rise peaks. A rise too
  /// quiet to be playing, such as a hand brushing the strings, doesn't hide the strum right behind
  /// it.
  mutating func read(_ window: [Double], isPlaying: Bool) -> Bool {
    let loudness = bandLoudness(window)
    let rise = riseOf(loudness)
    past.append(loudness)
    rises.append(rise)
    sinceOnset += 1

    if rises.count > OnsetLimits.meanFrames {
      rises.removeFirst()
      past.removeFirst()
    }

    let peak = rises.dropLast().last ?? 0
    let earlier = rises.dropLast(2).last ?? 0
    let mean = rises.reduce(0, +) / Double(rises.count)

    let starts =
      isPlaying && peak >= earlier && peak > rise
      && peak > OnsetLimits.threshold + mean * OnsetLimits.overMean && sinceOnset >= minGap

    if starts {
      sinceOnset = 0
    }

    return starts
  }

  private func bandLoudness(_ window: [Double]) -> [Double] {
    let strengths = vForce.sqrt(fft.powers(of: vDSP.multiply(window, fade)))

    return bands.map { band in
      log1p(OnsetLimits.loudness * strengths[band].reduce(0, +) / Double(max(1, band.count)))
    }
  }

  private func riseOf(_ loudness: [Double]) -> Double {
    guard past.count >= OnsetLimits.lag else {
      return 0
    }

    let before = past[past.count - OnsetLimits.lag]
    return zip(loudness, before).reduce(0) { $0 + max(0, $1.0 - $1.1) } / Double(OnsetLimits.bands)
  }
}
