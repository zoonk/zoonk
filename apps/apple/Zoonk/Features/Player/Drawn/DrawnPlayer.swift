import SwiftUI

/// Plays one screen on the lesson's drawing. The store keeps it while the lesson is open, so a fold
/// or a rotation doesn't stop a film, and going back shows the screen as they left it.
@MainActor
@Observable
final class DrawnPlayer {
  enum Screen: Equatable {
    case trying(DrawnTrying)
    case watching(DrawnWatching)
  }

  struct Held: Equatable {
    let move: DrawingMove
    let track: DrawingTrack
    let from: Double
    var at: Double
  }

  private struct Running {
    let motion: DrawingMotion
    let start: Date
  }

  /// A change the finger or the press makes before the film.
  private static let settling = 0.32
  private static let changing = 0.48
  /// What came out rests on the screen a moment before its words come.
  private static let rest = 0.25
  /// Nothing moved, so what they're to look at stays alone a little longer.
  private static let stillRest = 0.62
  private static let lost = Duration.seconds(7)

  let book: DrawingBook
  private(set) var screen: Screen
  private(set) var held: Held?
  /// Grows each time they press a drawing that only the button moves, which then points at itself.
  private(set) var pointsAtButton = 0
  private var running: Running?
  private(set) var isMoving = false
  private var soundsEnabled = true
  @ObservationIgnored private var task: Task<Void, Never>?
  /// A drag is no tap, so the lesson hears here that the learner acted.
  @ObservationIgnored var touched: (@MainActor () -> Void)?

  /// Done on an earlier visit.
  let isPast: Bool

  init?(_ step: LessonStep, isPast: Bool, book: DrawingBook) {
    switch step.drawnExplanation {
    case .watch(let watch): screen = .watching(DrawnWatching(watch, isSeen: isPast))
    case .attempt(let attempt): screen = .trying(DrawnTrying(attempt, isPast: isPast))
    case .still, .uses, nil: return nil
    }
    self.book = book
    self.isPast = isPast
  }

  var isDone: Bool {
    switch screen {
    case .trying(let trying): trying.isDone
    case .watching(let watching): watching.isSeen
    }
  }

  /// While it runs, only looking makes sense, so the way back waits too.
  var isBusy: Bool {
    switch screen {
    case .trying(let trying): trying.isBusy
    case .watching(let watching): watching.isRunning
    }
  }

  var press: String? {
    switch screen {
    case .trying(let trying): trying.attempt.press
    case .watching(let watching): watching.watch.press
    }
  }

  var place: Int {
    switch screen {
    case .trying(let trying): trying.place
    case .watching(let watching):
      watching.isRunning || watching.isSeen ? watching.watch.place : watching.watch.start
    }
  }

  var moves: [DrawingMove] {
    guard case .trying(let trying) = screen, trying.canMove else { return [] }
    return book.places[trying.place].moves.filter(trying.allows)
  }

  /// The film has left its thing somewhere else, so nothing points at it until it's touched again.
  var hasRun: Bool {
    guard case .trying(let trying) = screen else { return false }
    return trying.answer != nil
  }

  /// What the drawing shows, once nothing is left to play.
  var label: String? {
    if case .watching(let watching) = screen {
      return book.label(of: place, hasRun: watching.isSeen)
    }
    return book.label(of: place, hasRun: hasRun)
  }

  /// Where each thing is to touch: where the film left it, or where it was when the drawing doesn't
  /// have it there anymore.
  func spot(of move: DrawingMove) -> DrawingBook.Spot? {
    let ended = book.end(of: place).spots
    let isAllThere = book.places[place].moves.allSatisfy { ended[$0.id] != nil }
    return (hasRun && isAllThere ? ended : book.start(of: place).spots)[move.id]
  }

  /// The words the screen's text sets in bold, while there's nothing moving to look at.
  var marks: Set<String> {
    guard case .watching(let watching) = screen, !watching.isRunning else { return [] }
    return Set(watching.isSeen ? watching.watch.afterMarks : watching.watch.marks)
  }

  func shapes(at date: Date) -> [PaintedShape] {
    if let held { return held.shapes(in: book) }
    if let running {
      return isMoving
        ? running.motion.shapes(at: date.timeIntervalSince(running.start)) : running.motion.end
    }
    return resting
  }

  private var resting: [PaintedShape] {
    switch screen {
    case .trying(let trying):
      trying.answer == nil ? book.start(of: trying.place).shapes : book.end(of: trying.place).shapes
    case .watching(let watching):
      watching.isSeen
        ? book.end(of: watching.watch.place).shapes : book.start(of: watching.watch.start).shapes
    }
  }

  func press(soundsEnabled: Bool) {
    self.soundsEnabled = soundsEnabled
    touched?()

    switch screen {
    case .watching(var watching):
      let isAgain = watching.isSeen
      guard watching.press() else { return }
      let watch = watching.watch
      screen = .watching(watching)
      var steps: [DrawingMotion.Step] = []

      if isAgain {
        steps.append(
          .init(
            book.start(of: watch.start).shapes, seconds: Self.settling * watching.pace))
      }
      if watch.start != watch.place {
        steps.append(
          .init(book.start(of: watch.place).shapes, seconds: Self.changing * watching.pace))
      }

      let film = book.film(of: watch.place, pace: watching.pace)
      run(steps + film, then: film.isEmpty ? Self.stillRest * watching.pace : 0)
    case .trying(var trying):
      guard trying.press() else { return }
      screen = .trying(trying)
      runFilm(of: trying)
    }
  }

  func seeAgain(soundsEnabled: Bool) {
    self.soundsEnabled = soundsEnabled

    guard case .trying(var trying) = screen else { return press(soundsEnabled: soundsEnabled) }
    guard trying.seeAgain() else { return }
    screen = .trying(trying)
    runFilm(of: trying)
  }

  func move(to place: Int, soundsEnabled: Bool) {
    self.soundsEnabled = soundsEnabled
    let before = shapes(at: .now)
    held = nil
    touched?()
    guard case .trying(var trying) = screen else { return }

    guard place != trying.place else {
      return run(
        [.init(resting, seconds: Self.settling)], from: before,
        then: trying.phase == .resting ? nil : Self.rest)
    }

    let isTry = trying.move(to: place)
    screen = .trying(trying)
    if let label { announcePolitely(label) }

    if isTry {
      let film = book.film(of: place, pace: 1)
      run(
        [.init(book.start(of: place).shapes, seconds: Self.settling)] + film, from: before,
        then: Self.rest)
    } else {
      run([.init(resting, seconds: Self.settling)], from: before, then: nil)
    }
  }

  func hold(_ move: DrawingMove, movedBy offset: CGSize) {
    guard let track = held?.track ?? book.track(of: move) else { return }

    if held == nil {
      stop()
      let at = stop(of: move, on: track)
      held = Held(move: move, track: track, from: at, at: at)
    }

    if let from = held?.from { held?.at = track.place(from: from, movedBy: offset) }
  }

  /// Letting go settles it on the nearest stop, and a call or a gesture that takes the finger away
  /// leaves it as it was.
  func letGo(isSet: Bool, soundsEnabled: Bool) {
    guard let held else { return }
    let to = isSet ? held.move.stops?[Int(held.at.rounded())].to : nil
    move(to: to ?? place, soundsEnabled: soundsEnabled)
  }

  /// Which of its stops a dragged thing is at.
  func stop(of move: DrawingMove, on track: DrawingTrack) -> Double {
    if let index = move.stops?.firstIndex(where: { $0.to == place }) { return Double(index) }
    guard let spot = book.start(of: place).spots[move.id] else { return 0 }
    return track.place(nearest: CGPoint(x: spot.frame.midX, y: spot.frame.midY))
  }

  func pointAtButton() {
    guard case .trying(let trying) = screen, trying.isSet, !trying.isDone, !trying.isBusy else {
      return
    }
    pointsAtButton += 1
  }

  /// They left the screen, so nothing goes on by itself behind it.
  func leave() {
    held = nil
    stop()

    switch screen {
    case .watching(var watching) where watching.isRunning:
      watching.finish()
      screen = .watching(watching)
    case .trying(var trying) where trying.phase != .half:
      trying.finish(isHalf: book.places[trying.place].half == true)
      screen = .trying(trying)
    default: break
    }
  }

  private func runFilm(of trying: DrawnTrying) {
    let film = book.film(of: trying.place, pace: trying.pace)
    run(film, from: book.start(of: trying.place).shapes, then: Self.rest)
  }

  private func stop() {
    task?.cancel()
    task = nil
    running = nil
    isMoving = false
  }

  /// Everything is just there for whoever asked for less motion. `rest`: how long after the film
  /// what came out is said; nil when it only moves.
  private func run(
    _ steps: [DrawingMotion.Step], from shapes: [PaintedShape]? = nil, then rest: Double?
  ) {
    let motion = DrawingMotion(from: shapes ?? self.shapes(at: .now), steps)
    let isStill = UIAccessibility.isReduceMotionEnabled
    stop()
    running = Running(motion: motion, start: .now)
    isMoving = !isStill

    task = Task { [weak self] in
      if !isStill {
        var at = 0.0

        for (start, sound) in motion.sounds {
          guard (try? await Task.sleep(for: .seconds(start - at))) != nil, let self else { return }
          at = start
          Sounds.shared.play(sound, silent: !soundsEnabled)
        }

        guard (try? await Task.sleep(for: .seconds(motion.seconds - at))) != nil else { return }
        self?.isMoving = false
      }

      if let rest {
        guard (try? await Task.sleep(for: .seconds(isStill ? 0.04 : rest))) != nil else { return }
        await self?.finish()
      }

      if !Task.isCancelled { self?.running = nil }
    }
  }

  private func finish() async {
    switch screen {
    case .watching(var watching):
      watching.finish()
      screen = .watching(watching)
    case .trying(var trying):
      let isHalf = book.places[trying.place].half == true
      let isTry = trying.phase != .seeingAgain

      if trying.phase != .half {
        trying.finish(isHalf: isHalf)
        screen = .trying(trying)
      }

      if trying.phase == .half {
        guard (try? await Task.sleep(for: Self.lost)) != nil else { return }
        trying.finish(isHalf: isHalf)
        screen = .trying(trying)
      }

      if trying.answer?.tone == .right, isTry {
        Sounds.shared.play(.right, silent: !soundsEnabled)
      }
    }
  }
}

extension DrawnPlayer.Held {
  fileprivate func shapes(in book: DrawingBook) -> [PaintedShape] {
    guard let stops = move.stops else { return [] }
    let index = min(stops.count - 1, max(0, Int(at)))
    let next = min(stops.count - 1, index + 1)
    return DrawingBlend(
      from: book.start(of: stops[index].to).shapes, to: book.start(of: stops[next].to).shapes
    ).shapes(at: at - Double(index))
  }
}
