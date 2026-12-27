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
      merged.guesses += behind.guesses.filter { guess in
        !merged.guesses.contains { $0.stepId == guess.stepId }
      }
      merged.examples += behind.examples.filter { example in
        !merged.examples.contains { $0.stepId == example.stepId }
      }
      merged.samples += behind.samples.filter { !merged.samples.contains($0) }
      return merged
    }
  }
}
