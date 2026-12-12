import SwiftUI

struct LanguageLevelBar: View {
  enum Value {
    case range(LevelRange?)
    case estimate(Double)
  }

  nonisolated static let bands = ["A1", "A2", "B1", "B2", "C1", "C2"]
  let value: Value

  static func share(_ score: Double) -> Double {
    score >= Double(bands.count - 1) ? 1 : (score + 0.5) / Double(bands.count)
  }

  var body: some View {
    MeterParts(parts: Self.bands.indices.map { MeterParts.Part(fill: fill($0)) })
  }

  private func fill(_ band: Int) -> MeterParts.Part.Fill {
    switch value {
    case .estimate(let score):
      return .share(min(1, max(0, Self.share(score) * Double(Self.bands.count) - Double(band))))
    case .range(let range):
      guard let range, let low = Self.bands.firstIndex(of: range.low),
        let high = Self.bands.firstIndex(of: range.high)
      else { return .track }
      if band < low { return .color(.success) }
      return band <= high ? .current : .track
    }
  }
}
