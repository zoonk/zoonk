import Accelerate

/// A Fourier transform of real samples, with `size` a power of two.
final class RealFFT {
  let size: Int
  private let log2Size: vDSP_Length
  private let setup: FFTSetupD
  private var real: [Double]
  private var imaginary: [Double]

  init(size: Int) {
    self.size = size
    log2Size = vDSP_Length(size.trailingZeroBitCount)
    setup = vDSP_create_fftsetupD(log2Size, FFTRadix(kFFTRadix2))!
    real = Array(repeating: 0, count: size / 2)
    imaginary = Array(repeating: 0, count: size / 2)
  }

  deinit {
    vDSP_destroy_fftsetupD(setup)
  }

  /// The squared strength of each frequency from zero to half the sample rate.
  func powers(of samples: [Double]) -> [Double] {
    precondition(samples.count == size)

    return withPacked { packed in
      samples.withUnsafeBytes { bytes in
        vDSP_ctozD(
          bytes.bindMemory(to: DSPDoubleComplex.self).baseAddress!, 2, &packed, 1,
          vDSP_Length(size / 2))
      }

      vDSP_fft_zripD(setup, &packed, 1, log2Size, FFTDirection(FFT_FORWARD))
      let (zero, half) = (packed.realp[0], packed.imagp[0])
      var powers = [Double](repeating: 0, count: size / 2 + 1)
      vDSP_zvmagsD(&packed, 1, &powers, 1, vDSP_Length(size / 2))
      powers[0] = zero * zero
      powers[size / 2] = half * half
      // vDSP's forward transform is twice the mathematical one, so its powers are four times.
      return vDSP.multiply(0.25, powers)
    }
  }

  /// How the samples behind `powers` match themselves, moved by each number of samples up to half
  /// the size.
  func autocorrelation(ofPowers powers: [Double]) -> [Double] {
    precondition(powers.count == size / 2 + 1)

    return withPacked { packed in
      for index in 0..<(size / 2) {
        packed.realp[index] = powers[index]
        packed.imagp[index] = 0
      }

      packed.imagp[0] = powers[size / 2]
      vDSP_fft_zripD(setup, &packed, 1, log2Size, FFTDirection(FFT_INVERSE))
      var matches = [Double](repeating: 0, count: size)

      matches.withUnsafeMutableBytes { bytes in
        vDSP_ztocD(
          &packed, 1, bytes.bindMemory(to: DSPDoubleComplex.self).baseAddress!, 2,
          vDSP_Length(size / 2))
      }

      return vDSP.divide(matches[...(size / 2)], Double(size))
    }
  }

  private func withPacked<Result>(_ body: (inout DSPDoubleSplitComplex) -> Result) -> Result {
    real.withUnsafeMutableBufferPointer { real in
      imaginary.withUnsafeMutableBufferPointer { imaginary in
        var packed = DSPDoubleSplitComplex(
          realp: real.baseAddress!, imagp: imaginary.baseAddress!)
        return body(&packed)
      }
    }
  }
}

enum Hann {
  static func window(_ count: Int) -> [Double] {
    vDSP.window(
      ofType: Double.self, usingSequence: .hanningDenormalized, count: count, isHalfWindow: false)
  }
}
