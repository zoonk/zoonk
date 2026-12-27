import ZoonkWire

extension LessonPlace {
  /// The furthest screen of these places, with what each of them saw.
  public func adding(_ others: some Collection<LessonPlace>, order: [String]) -> LessonPlace {
    others.reduce(self) { place, other in
      func reached(_ place: LessonPlace) -> (Int, Int, Int) {
        (
          place.atMap ? 1 : 0, place.round ?? 0,
          order.firstIndex(of: place.stepId) ?? -1
        )
      }
      let isFurther = reached(other) > reached(place)
      var merged = isFurther ? other : place
      let behind = isFurther ? place : other
      if behind.stepId == merged.stepId, (behind.round ?? 0) == (merged.round ?? 0) {
        let views: [PracticeView] = [.bridge, .exercise, .debrief]
        merged.view = views.last { $0 == merged.view || $0 == behind.view }
        merged.draft =
          merged.view == .exercise
          ? [merged.draft, behind.draft].compactMap { $0 }.max { $0.revision < $1.revision } : nil
      }
      merged.guesses += behind.guesses.filter { guess in
        !merged.guesses.contains { $0.stepId == guess.stepId }
      }
      for example in behind.examples {
        let index = merged.examples.firstIndex { $0.stepId == example.stepId }
        if let index, merged.examples[index].shown >= example.shown { continue }
        if let index { merged.examples.remove(at: index) }
        merged.examples.append(example)
      }
      merged.samples += behind.samples.filter { !merged.samples.contains($0) }
      return merged
    }
  }
}
