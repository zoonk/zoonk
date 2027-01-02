import SwiftUI

/// Who a face is. `id` keeps its color the same on every page.
struct FacePerson: Identifiable, Hashable {
  let id: String
  let initials: String

  init(id: String, initials: String) {
    self.id = id
    self.initials = initials
  }

  init(id: String, name: String) {
    self.init(id: id, initials: Self.initials(of: name))
  }

  /// "Ana Souza" is "AS", and somebody with no name "?".
  static func initials(of name: String) -> String {
    let words = name.split(whereSeparator: \.isWhitespace)
    let letters = [words.first, words.dropFirst().last].compactMap { $0?.first.map(String.init) }
    return letters.isEmpty ? "?" : letters.joined().uppercased()
  }

  /// One of eight soft grounds that's always theirs, the web's `getFaceGround`.
  var ground: Color {
    let hash = id.utf8.reduce(UInt32(0)) { $0 &* 31 &+ UInt32($1) }
    let (light, dark) = Self.grounds[Int(hash % UInt32(Self.grounds.count))]
    return Color(
      UIColor { $0.userInterfaceStyle == .dark ? UIColor(rgb: dark) : UIColor(rgb: light) })
  }

  private static let grounds: [(light: UInt32, dark: UInt32)] = [
    (0xF7DEDD, 0x4E3636), (0xF2E1D2, 0x4A3A2A), (0xE5E7D2, 0x3E3F2A), (0xD7EADD, 0x2F4335),
    (0xD0EBEC, 0x274344), (0xD6E7F6, 0x2E3F4E), (0xE4E2F7, 0x3D3A4E), (0xF1DEEC, 0x493644),
  ]
}

extension UIColor {
  fileprivate convenience init(rgb: UInt32) {
    self.init(
      red: Double(rgb >> 16 & 0xFF) / 255, green: Double(rgb >> 8 & 0xFF) / 255,
      blue: Double(rgb & 0xFF) / 255, alpha: 1)
  }
}

/// A person as their initials. A check is done, a blue ring how far they are and a dot that something
/// waits; each stands outside the face, so faces with and without one line up. Their name is beside it,
/// so VoiceOver hears nothing: whoever draws a mark says it there.
struct PersonFace: View {
  /// Black is something new from them, and amber somebody who needs whoever is looking.
  enum DotTone {
    case needed, new
  }

  let person: FacePerson
  var size: CGFloat = 40
  /// From 0 to 1, drawn as the ring. A whole one is a check.
  var share: Double?
  /// A whole ring when it's full, where a check would say there's nothing left to do for them.
  var keepsRing = false
  var isDone = false
  var hasDot = false
  var dotTone = DotTone.new
  /// Chosen among others.
  var isPicked = false
  /// A class picked whole would be a wall of black: each keeps their ground, and the check says it.
  var keepsGround = false

  private var isFilled: Bool { isPicked && !keepsGround }
  private var done: Bool { !keepsRing && (isDone || (share ?? 0) >= 1) }

  var body: some View {
    Text(verbatim: person.initials)
      .typeStyle(TypeStyle(size: size * 0.34, relativeTo: .body, weight: .medium))
      .dynamicTypeSize(.large)
      .foregroundStyle(isFilled ? Color(.background) : Color(.foreground))
      .frame(width: size, height: size)
      .background(isFilled ? Color(.foreground) : person.ground, in: .circle)
      .background { if let share, !done { ring(share) } }
      .overlay(alignment: .bottomTrailing) {
        if isPicked || done { CheckBadge(size: max(11, size * 0.38), isPicked: isPicked) }
      }
      .overlay(alignment: .topTrailing) {
        if hasDot {
          Circle().fill(dotTone == .needed ? .warning : Color(.foreground))
            .frame(width: max(8, size * 0.2), height: max(8, size * 0.2))
            .background { Circle().fill(Color(.background)).padding(-2) }
        }
      }
      .accessibilityHidden(true)
  }

  private func ring(_ share: Double) -> some View {
    let line = min(5, max(2, size * 0.06))
    let gap = min(3.5, max(1.5, size * 0.05))
    return ZStack {
      Circle().stroke(.surface3, lineWidth: line)
      Circle().trim(from: 0, to: min(1, max(0, share)))
        .stroke(.success, lineWidth: line)
        .rotationEffect(.degrees(-90))
    }
    .padding(-(gap + line / 2))
  }
}

/// A check on the lower corner of a circle, whole: what's under it never shows through its edge.
struct CheckBadge: View {
  let size: CGFloat
  var isPicked = false

  var body: some View {
    Image(systemName: "checkmark")
      .resizable().scaledToFit()
      .fontWeight(.heavy)
      .frame(width: size * 0.48, height: size * 0.48)
      .foregroundStyle(Color(.background))
      .frame(width: size, height: size)
      .background(isPicked ? Color(.foreground) : .success, in: .circle)
      .background { Circle().fill(Color(.background)).padding(-2) }
      .offset(x: size * 0.16, y: size * 0.16)
      .accessibilityHidden(true)
  }
}

/// The first few people overlapped. Who or how many they are is written beside them.
struct FaceStack: View {
  let people: [FacePerson]
  var most = 3
  let size: CGFloat
  /// How many more there are, where nothing beside them says it.
  var countsRest = false

  var body: some View {
    // Any more and a face covers the last letter of the one before it.
    HStack(spacing: -size * 0.2) {
      ForEach(people.prefix(most)) { person in
        PersonFace(person: person, size: size)
          .background { Circle().fill(Color(.background)).padding(-2) }
      }
      if countsRest, people.count > most {
        Text(people.count - most, format: .number.sign(strategy: .always()))
          .typeStyle(TypeStyle(size: size * 0.3, relativeTo: .body, weight: .medium))
          .dynamicTypeSize(.large)
          .foregroundStyle(.mutedForeground)
          .frame(width: size, height: size)
          .background(Color.muted, in: .circle)
          .background { Circle().fill(Color(.background)).padding(-2) }
      }
    }
    .accessibilityHidden(true)
  }
}
