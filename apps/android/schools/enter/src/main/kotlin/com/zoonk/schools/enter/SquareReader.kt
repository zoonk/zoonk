package com.zoonk.schools.enter

import androidx.camera.core.ImageProxy
import com.google.zxing.BinaryBitmap
import com.google.zxing.LuminanceSource
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader

/** Reads the square in a picture's middle, which a square of any turn is read in alike. */
internal class SquareReader {
    private val reader = QRCodeReader()

    fun read(frame: ImageProxy): String? {
        val plane = frame.planes.first()
        val bytes = ByteArray(plane.buffer.remaining()).also(plane.buffer::get)
        val side = minOf(frame.width, frame.height)
        return read(
            PlanarYUVLuminanceSource(
                bytes,
                plane.rowStride,
                bytes.size / plane.rowStride,
                (frame.width - side) / 2,
                (frame.height - side) / 2,
                side,
                side.coerceAtMost(bytes.size / plane.rowStride),
                false,
            ),
        )
    }

    fun read(light: LuminanceSource): String? =
        try {
            reader.decode(BinaryBitmap(HybridBinarizer(light))).text
        } catch (_: ReaderException) {
            // No square in this picture. The next one is a blink away.
            null
        } finally {
            reader.reset()
        }
}
