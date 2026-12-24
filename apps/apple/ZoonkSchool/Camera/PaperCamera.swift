@preconcurrency import AVFoundation
import SwiftUI
import Synchronization

/// The camera reading paper: `read` gets one picture at a time on a thread of its own, and what it says
/// of it comes to `seen` with the picture's size. A picture that comes while another is read is dropped.
struct PaperCamera<Seen: Sendable, Overlay: View>: View {
  let label: Text
  let off: Text
  var missing: () -> Void = {}
  /// While it's false nothing is read, such as while a person answers.
  var isReading = true
  let read: @Sendable (GrayImage) -> Seen
  let seen: (Seen, CGSize) -> Void
  @ViewBuilder let overlay: Overlay

  @State private var feed = PaperFeed()
  @State private var latest = Latest()

  /// What `seen` is by the time a picture was read: the camera outlives many drawings of its screen.
  private final class Latest {
    private(set) var seen: (Seen, CGSize) -> Void = { _, _ in }
    func follow(_ seen: @escaping (Seen, CGSize) -> Void) { self.seen = seen }
  }

  var body: some View {
    let _ = latest.follow(seen)

    CameraGate(off: off, missing: missing) {
      picture
        .overlay { overlay.allowsHitTesting(false) }
        .clipped()
        .accessibilityElement()
        .accessibilityLabel(label)
        .onChange(of: isReading, initial: true) { feed.isReading = isReading }
        .task {
          for await picture in feed.pictures() {
            let found = await Self.read(picture, with: read)
            if !Task.isCancelled {
              latest.seen(found, CGSize(width: picture.width, height: picture.height))
            }
          }
        }
    }
  }

  @ViewBuilder private var picture: some View {
    #if DEBUG
      if let stored = StoredCamera.picture {
        // Offered at its own size, a picture wider than the screen would widen the page.
        Color.clear
          .overlay { Image(uiImage: stored.shown).resizable().scaledToFill() }
          .task {
            while !Task.isCancelled {
              feed.offer(stored.gray)
              try? await Task.sleep(for: .milliseconds(100))
            }
          }
      } else {
        CameraPreview(reader: feed)
      }
    #else
      CameraPreview(reader: feed)
    #endif
  }

  @concurrent
  private nonisolated static func read(
    _ picture: GrayImage, with read: @Sendable (GrayImage) -> Seen
  ) async -> Seen {
    read(picture)
  }
}

/// The camera's pictures, only the newest waiting to be read.
private final class PaperFeed: NSObject, CameraReader, AVCaptureVideoDataOutputSampleBufferDelegate,
  Sendable
{
  private struct Reading {
    var next: AsyncStream<GrayImage>.Continuation?
    var isOn = true
  }

  /// Sharp enough for a card nine meters away.
  var preset: AVCaptureSession.Preset { .hd1920x1080 }
  private let reading = Mutex(Reading())
  private let queue = DispatchQueue(label: "com.zoonk.schools.paper", qos: .userInitiated)

  var isReading: Bool {
    get { reading.withLock { $0.isOn } }
    set { reading.withLock { $0.isOn = newValue } }
  }

  /// For whoever reads from here on, as a screen that comes back does.
  func pictures() -> AsyncStream<GrayImage> {
    let (pictures, next) = AsyncStream<GrayImage>.makeStream(bufferingPolicy: .bufferingNewest(1))
    reading.withLock { $0.next = next }
    return pictures
  }

  func offer(_ picture: @autoclosure () -> GrayImage?) {
    guard let next = reading.withLock({ $0.isOn ? $0.next : nil }), let picture = picture() else {
      return
    }

    next.yield(picture)
  }

  func attach(to session: AVCaptureSession) {
    let output = AVCaptureVideoDataOutput()
    guard session.canAddOutput(output) else { return }
    session.addOutput(output)
    output.alwaysDiscardsLateVideoFrames = true
    // Its first plane is the brightness alone.
    output.videoSettings = [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarFullRange
    ]
    output.setSampleBufferDelegate(self, queue: queue)
  }

  func captureOutput(
    _ output: AVCaptureOutput, didOutput sample: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    offer(CMSampleBufferGetImageBuffer(sample).flatMap(GrayImage.init))
  }
}

extension GrayImage {
  /// Its brightness alone, without the padding a camera leaves at the end of each line.
  fileprivate convenience init?(_ buffer: CVPixelBuffer) {
    CVPixelBufferLockBaseAddress(buffer, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
    let width = CVPixelBufferGetWidthOfPlane(buffer, 0)
    let height = CVPixelBufferGetHeightOfPlane(buffer, 0)
    guard width > 1, height > 1, let base = CVPixelBufferGetBaseAddressOfPlane(buffer, 0) else {
      return nil
    }

    let step = CVPixelBufferGetBytesPerRowOfPlane(buffer, 0)
    self.init(width: width, height: height) { pixels in
      guard let start = pixels.baseAddress else { return }
      for y in 0..<height { memcpy(start + y * width, base + y * step, width) }
    }
  }

  /// A page of a scanner's file, or a piece cut out of one, to look at.
  convenience init?(_ image: CGImage) {
    let (width, height) = (image.width, image.height)
    guard width > 1, height > 1 else { return nil }
    self.init(width: width, height: height) { pixels in
      let context = CGContext(
        data: pixels.baseAddress, width: width, height: height, bitsPerComponent: 8,
        bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(),
        bitmapInfo: CGImageAlphaInfo.none.rawValue)
      // What isn't printed is see-through, which would be black.
      context?.setFillColor(gray: 1, alpha: 1)
      context?.fill(CGRect(x: 0, y: 0, width: width, height: height))
      context?.draw(image, in: CGRect(x: 0, y: 0, width: width, height: height))
    }
  }

  var picture: CGImage? {
    let data = Data((0..<(width * height)).map { UInt8(self[$0]) })
    return CGDataProvider(data: data as CFData).flatMap {
      CGImage(
        width: width, height: height, bitsPerComponent: 8, bitsPerPixel: 8, bytesPerRow: width,
        space: CGColorSpaceCreateDeviceGray(),
        bitmapInfo: CGBitmapInfo(rawValue: CGImageAlphaInfo.none.rawValue), provider: $0,
        decode: nil, shouldInterpolate: true, intent: .defaultIntent)
    }
  }
}

/// Where a place in a camera's picture is on a view it fills: its longer side is cut at both ends.
struct OnView {
  private let scale: Double
  private let left: Double
  private let top: Double

  init(_ view: CGSize, picture: CGSize) {
    scale = max(view.width / picture.width, view.height / picture.height)
    left = (view.width - picture.width * scale) / 2
    top = (view.height - picture.height * scale) / 2
  }

  func point(_ place: PaperPoint) -> CGPoint {
    CGPoint(x: left + place.x * scale, y: top + place.y * scale)
  }

  /// Around `places`, in order and back to the first.
  func path(around places: [PaperPoint]) -> Path {
    Path { path in
      path.addLines(places.map(point))
      path.closeSubpath()
    }
  }
}
