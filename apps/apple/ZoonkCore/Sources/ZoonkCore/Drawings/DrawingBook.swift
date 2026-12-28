import CoreGraphics
import Foundation

/// A lesson's drawing, ready to draw: every picture as painted shapes.
public final class DrawingBook: Sendable {
  public struct Spot: Equatable, Sendable {
    public let frame: CGRect
    public let round: Double

    public init(frame: CGRect, round: Double) {
      self.frame = frame
      self.round = round
    }
  }

  public struct Picture: Sendable {
    public let shapes: [PaintedShape]
    public let spots: [String: Spot]
  }

  public let id: String
  public let size: CGSize
  public let places: [DrawingPlace]
  public let icons: [String: LessonIcon]
  private let pictures: [Picture]
  /// What a finger moves in some place.
  let touchable: Set<String>

  public init(_ drawing: LessonDrawing) {
    let paints = drawing.colors.map {
      DrawnPaint(day: DrawnColor(hex: $0.day), night: DrawnColor(hex: $0.night))
    }
    let shapes = drawing.shapes.map { PaintedShape($0, paints: paints) }

    id = drawing.id
    size = CGSize(width: drawing.width, height: drawing.height)
    places = drawing.places
    touchable = Set(drawing.places.flatMap { $0.moves.map(\.id) })
    icons = drawing.icons.compactMapValues(\.self)
    pictures = drawing.pictures.map { picture in
      Picture(
        shapes: picture.shapes.map { shapes[$0] },
        spots: Dictionary(
          picture.spots.map {
            (
              $0.id,
              Spot(
                frame: CGRect(x: $0.x, y: $0.y, width: $0.width, height: $0.height),
                round: $0.round)
            )
          }, uniquingKeysWith: { first, _ in first }))
    }
  }

  /// Every icon drawn inside a picture.
  public var drawnIcons: Set<String> {
    Set(pictures.flatMap { $0.shapes.compactMap(\.traits.icon) })
  }

  public func start(of place: Int) -> Picture {
    pictures[places[place].picture]
  }

  /// Whether the place's film shows anything but the picture it starts from.
  public func changes(at place: Int) -> Bool {
    places[place].film.contains { $0.picture != places[place].picture }
  }

  /// Once the place's film has run.
  public func end(of place: Int) -> Picture {
    pictures[places[place].film.last?.picture ?? places[place].picture]
  }

  /// What the place shows, said only once nothing is left to play there: its words tell what comes out.
  public func label(of place: Int, hasRun: Bool) -> String? {
    hasRun || places[place].film.isEmpty ? places[place].label : nil
  }

  public func film(of place: Int, pace: Double) -> [DrawingMotion.Step] {
    places[place].film.map {
      DrawingMotion.Step(
        pictures[$0.picture].shapes, seconds: $0.ms / 1000 * pace, isSteady: $0.steady == true,
        sound: $0.sound)
    }
  }

  public func track(of move: DrawingMove) -> DrawingTrack? {
    guard let stops = move.stops else { return nil }
    return DrawingTrack(
      stops: stops.map { stop in
        start(of: stop.to).spots[move.id].map { CGPoint(x: $0.frame.midX, y: $0.frame.midY) }
          ?? .zero
      })
  }

  /// `part` of the picture a place ends in, drawn at `scale`: words come whole and big enough to be
  /// read or not at all, and an icon mostly outside stays out.
  public func small(_ part: DrawingArea, of place: Int, scale: Double) -> [PaintedShape] {
    let area = CGRect(x: part.x, y: part.y, width: part.width, height: part.height)

    return plain(end(of: place).shapes).filter { shape in
      guard !shape.traits.isDetail else { return false }

      switch shape.traits.kind {
      case .box, .path:
        return true
      case .image:
        return area.contains(CGPoint(x: shape.frame.midX, y: shape.frame.midY))
      case .text:
        return shape.size * scale >= Self.leastText && shape.frame.minX >= area.minX - 1
          && shape.frame.maxX <= area.maxX + 1 && shape.frame.minY <= area.maxY
          && shape.frame.minY - shape.size * 0.75 >= area.minY - 1
      }
    }
  }

  private static let leastText = 10.0
}

extension [DrawingArea] {
  /// Beside its name a picture this wide would be a sliver, so it gets a row of its own.
  public var areLong: Bool {
    !isEmpty && allSatisfy { $0.width / $0.height >= 2.6 }
  }
}
