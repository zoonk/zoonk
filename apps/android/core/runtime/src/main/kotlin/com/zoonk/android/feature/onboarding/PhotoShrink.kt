package com.zoonk.android.feature.onboarding

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import kotlin.math.max

/** A page photographed on a phone stays readable at this long side, and a guest's 5 MiB holds it. */
private const val PHOTO_LONG_SIDE = 2048

/** A photo already within the long side is sent as it is unless it's this large. */
private const val PHOTO_KEPT_BYTES = 4L * 1024 * 1024

private const val PHOTO_QUALITY = 85

/** What any server of ours can read. */
val WEB_PHOTO_TYPES = setOf("image/jpeg", "image/png", "image/webp")
private val PHOTO_TYPES = WEB_PHOTO_TYPES + setOf("image/heic", "image/heif")

/** Only a photo is decoded and shrunk; any other file goes as picked, with no work to move off the caller's thread. */
val PickedFile.isPhoto: Boolean
    get() = mimeType in PHOTO_TYPES

/**
 * A photo shrunk on the device before it's sent: its long side to [PHOTO_LONG_SIDE] as a JPEG, upright, so a camera's
 * 12-megapixel shot is never refused for its size. A file that isn't a photo, or one already small, is sent as it is;
 * one the device can't decode goes as picked, for the server to say what it makes of it.
 */
fun PickedFile.shrunkPhoto(
    sketch: Boolean = false,
    /** The kinds that can be sent as they are; null for any. */
    kinds: Set<String>? = null,
): PickedFile {
    val edge = if (sketch) 1024 else PHOTO_LONG_SIDE
    if (!isPhoto) return this
    val bytes = open().use { it.readBytes() }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    val longSide = max(bounds.outWidth, bounds.outHeight)
    val turn = bytes.rotation()
    val kept = PickedFile(name, mimeType, bytes.size.toLong()) { ByteArrayInputStream(bytes) }
    if (longSide <= 0) return kept
    val keepsKind = kinds == null || mimeType in kinds
    if (!sketch && keepsKind && longSide <= edge && bytes.size <= PHOTO_KEPT_BYTES && turn == 0) return kept

    var sample = 1
    while (longSide / (sample * 2) >= edge) sample *= 2
    val decoded =
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return kept
    val scale = minOf(1f, edge.toFloat() / max(decoded.width, decoded.height))
    val matrix =
        Matrix().apply {
            postScale(scale, scale)
            postRotate(turn.toFloat())
        }
    val upright = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, matrix, true)
    val out = ByteArrayOutputStream()
    upright.compress(Bitmap.CompressFormat.JPEG, PHOTO_QUALITY, out)
    if (upright !== decoded) upright.recycle()
    decoded.recycle()
    val shrunk = out.toByteArray()
    return PickedFile(name.withExtension("jpg"), "image/jpeg", shrunk.size.toLong()) { ByteArrayInputStream(shrunk) }
}

/** How far the camera's EXIF says to turn the picture to stand it up; PNG and WebP have none. */
private fun ByteArray.rotation(): Int =
    try {
        when (ExifInterface(ByteArrayInputStream(this)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90
            ExifInterface.ORIENTATION_ROTATE_180 -> 180
            ExifInterface.ORIENTATION_ROTATE_270 -> 270
            else -> 0
        }
    } catch (_: Exception) {
        0
    }

private fun String.withExtension(extension: String): String {
    val dot = lastIndexOf('.')
    val base = if (dot > 0) substring(0, dot) else this
    return "$base.$extension"
}
