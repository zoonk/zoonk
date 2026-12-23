import Foundation

/// `note-weights.json` is a copy of the web listener's file; a test fails when the two differ.
struct NoteWeights: Decodable {
  struct Layer: Decodable {
    let bias: [Double]
    let kernel: [Double]

    private enum CodingKeys: CodingKey {
      case bias, scale, values
    }

    init(from decoder: any Decoder) throws {
      let container = try decoder.container(keyedBy: CodingKeys.self)
      let scale = try container.decode(Double.self, forKey: .scale)
      bias = try container.decode([Double].self, forKey: .bias)
      kernel = try container.decode(Data.self, forKey: .values)
        .map { Double(Int8(bitPattern: $0)) * scale }
    }
  }

  let blend: Layer
  let neighbors: Layer
  let overtones: Layer

  static let url = Bundle.module.url(forResource: "note-weights", withExtension: "json")!
  static let shared = try! JSONDecoder().decode(NoteWeights.self, from: Data(contentsOf: url))
}
