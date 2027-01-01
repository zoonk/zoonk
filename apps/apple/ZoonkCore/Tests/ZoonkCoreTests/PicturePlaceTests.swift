import CoreGraphics
import Testing
import ZoonkWire

@testable import ZoonkCore

struct PicturePlaceTests {
  private let screen = CGSize(width: 1000, height: 2000)

  @Test func aRingStaysOnItsButtonWhenTheScreenShowsOnlyAPart() {
    let frame = PictureArea(x: 0.1, y: 0.5, width: 0.8, height: 0.25)
    let ring = PictureArea(x: 0.5, y: 0.625, width: 0.2, height: 0.05)
    let place = frame.place(of: ring, in: CGSize(width: 400, height: 250))

    #expect(abs(place.minX - 200) < 0.01)
    #expect(abs(place.minY - 125) < 0.01)
    #expect(abs(place.width - 100) < 0.01)
    #expect(abs(place.height - 50) < 0.01)
  }

  @Test func aRingAroundATinyIconLeavesTheIconClear() {
    let icon = PictureArea(x: 0.5, y: 0.5, width: 0.02, height: 0.3)
    let ring = PictureArea.whole.ringPlace(around: icon, in: CGSize(width: 400, height: 800))

    #expect(abs(ring.width - 36) < 0.01 && abs(ring.midX - 204) < 0.01)
    #expect(abs(ring.height - 240) < 0.01 && abs(ring.midY - 520) < 0.01)
  }

  @Test func aCardShowsTheTopOfATallScreenAndTheMiddleOfAWideOne() {
    let tall = PictureArea.whole.cropped(to: 1.5, of: screen)
    #expect(tall.y == 0 && tall.width == 1)
    #expect(abs(tall.aspectRatio(of: screen) - 1.5) < 0.01)

    let wide = PictureArea(x: 0, y: 0.4, width: 1, height: 0.1).cropped(to: 1.5, of: screen)
    #expect(abs(wide.x + wide.width / 2 - 0.5) < 0.01)
    #expect(abs(wide.aspectRatio(of: screen) - 1.5) < 0.01)
  }

  @Test func aPlayButtonLeavesTheCornerWithWhatsPressed() {
    let frame = PictureArea(x: 0.5, y: 0.5, width: 0.5, height: 0.5)
    #expect(frame.isUnderCorner(PictureArea(x: 0.9, y: 0.9, width: 0.08, height: 0.05)))
    #expect(!frame.isUnderCorner(PictureArea(x: 0.9, y: 0.6, width: 0.08, height: 0.05)))
    #expect(!frame.isUnderCorner(PictureArea(x: 0.55, y: 0.9, width: 0.2, height: 0.05)))
  }
}
