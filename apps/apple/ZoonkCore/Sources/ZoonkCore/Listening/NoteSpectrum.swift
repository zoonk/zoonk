import Accelerate
import Foundation

/// A spectrum on the piano's scale, moved to concert pitch, so a flat guitar reads like a tuned one.
struct NoteSpectrum {
  private static let bins =
    (SpectrumScale.highestMidi - SpectrumScale.lowestMidi) * SpectrumScale.binsPerSemitone + 1

  private let fft = RealFFT(size: Frame.spectrumWindow)
  private let centers: [Double]
  private let reach = pow(
    2, 1 / Double(2 * Pitches.semitones * SpectrumScale.binsPerSemitone))

  init(sampleRate: Double) {
    centers = (0..<Self.bins).map { bin in
      let midi =
        Double(SpectrumScale.lowestMidi) + Double(bin) / Double(SpectrumScale.binsPerSemitone)
      let hz = Pitches.a4Hz * pow(2, (midi - Pitches.a4Midi) / Double(Pitches.semitones))
      return hz * Double(Frame.spectrumWindow) / sampleRate
    }
  }

  func read(_ samples: [Double]) -> [Double] {
    let faded = vDSP.multiply(samples, Hann.window(samples.count))
    let silence = [Double](repeating: 0, count: Frame.spectrumWindow - samples.count)
    let strengths = vForce.sqrt(fft.powers(of: faded + silence))
    let raw = centers.map { strongest(strengths, around: $0) }
    let top = raw.max() ?? 0
    let scaled = raw.map { top > 0 ? ($0 / top).squareRoot() : 0 }
    let shift = tuningShift(scaled)

    return scaled.indices.map { bin in
      interpolate(scaled, at: min(Double(Self.bins - 1), max(0, Double(bin) + shift)))
    }
  }

  private func strongest(_ strengths: [Double], around center: Double) -> Double {
    let from = Int((center / reach).rounded(.up))
    let to = Int(center * reach)
    let between = interpolate(strengths, at: center)
    return from <= to ? max(between, strengths[from...to].max() ?? 0) : between
  }

  private func interpolate(_ values: [Double], at position: Double) -> Double {
    let index = Int(position)
    let share = position - Double(index)
    let next = index + 1 < values.count ? values[index + 1] : 0
    return values[index] * (1 - share) + next * share
  }

  /// How far the peaks sit from concert pitch, in bins. A peak is what a bin holds above the average
  /// around it.
  private func tuningShift(_ spectrum: [Double]) -> Double {
    let perSemitone = Double(SpectrumScale.binsPerSemitone)
    let radius = SpectrumScale.contrastRadius
    var x = 0.0
    var y = 0.0

    for (bin, value) in spectrum.enumerated() {
      var sum = 0.0

      for near in (bin - radius)...(bin + radius) {
        sum += spectrum[min(spectrum.count - 1, max(0, near))]
      }

      let peak = max(0, value - sum / Double(radius * 2 + 1))
      let angle = 2 * Double.pi * Double(bin) / perSemitone
      x += peak * cos(angle)
      y += peak * sin(angle)
    }

    return atan2(y, x) * perSemitone / (2 * Double.pi)
  }
}
