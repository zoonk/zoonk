import Foundation

/// How sure we are that each of the 12 notes sounds in some octave, from 0 to 1. Two small layers of
/// weights, trained on recordings, tell a played note from the overtones of the ones below it.
struct SoundingNotes {
  private static let notes = SpectrumScale.highestNote - SpectrumScale.lowestNote + 1
  /// The first kernel spans two octaves below a note, where what it could be an overtone of lies.
  private static let reachBelow = 24

  private let weights = NoteWeights.shared

  func chances(in bins: [Double]) -> [Double] {
    let matches = overtoneMatches(bins)
    let neighbors = neighborMatches(matches)
    var strongest = [Double](repeating: -.infinity, count: Pitches.semitones)

    for note in 0..<Self.notes {
      var sum = weights.blend.bias[0]

      for (channel, weight) in weights.blend.kernel.enumerated() {
        sum += weight * neighbors[channel * Self.notes + note]
      }

      let name = (SpectrumScale.lowestNote + note) % Pitches.semitones
      strongest[name] = max(strongest[name], sum)
    }

    return strongest.map { 1 / (1 + exp(-$0)) }
  }

  private func overtoneMatches(_ bins: [Double]) -> [Double] {
    let layer = weights.overtones
    let channels = layer.bias.count
    let width = layer.kernel.count / channels
    var matches = [Double](repeating: 0, count: channels * Self.notes)

    for channel in 0..<channels {
      for note in 0..<Self.notes {
        let midi = SpectrumScale.lowestNote + note - Self.reachBelow - SpectrumScale.lowestMidi
        let start = midi * SpectrumScale.binsPerSemitone
        var sum = layer.bias[channel]

        for index in max(0, -start)..<min(width, bins.count - start) {
          sum += layer.kernel[channel * width + index] * bins[start + index]
        }

        matches[channel * Self.notes + note] = max(0, sum)
      }
    }

    return matches
  }

  private func neighborMatches(_ matches: [Double]) -> [Double] {
    let layer = weights.neighbors
    let channels = layer.bias.count
    let inputs = weights.overtones.bias.count
    let width = layer.kernel.count / channels / inputs
    var result = [Double](repeating: 0, count: channels * Self.notes)

    for channel in 0..<channels {
      for note in 0..<Self.notes {
        let start = note - (width - 1) / 2
        var sum = layer.bias[channel]

        for input in 0..<inputs {
          let row = (channel * inputs + input) * width

          for index in max(0, -start)..<min(width, Self.notes - start) {
            sum += layer.kernel[row + index] * matches[input * Self.notes + start + index]
          }
        }

        result[channel * Self.notes + note] = max(0, sum)
      }
    }

    return result
  }
}
