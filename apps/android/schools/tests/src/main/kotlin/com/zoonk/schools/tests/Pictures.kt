package com.zoonk.schools.tests

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import androidx.core.graphics.createBitmap
import com.zoonk.schools.paper.GrayImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException

private const val PICTURE_QUALITY = 70
private const val OPAQUE = 0xff shl 24
private const val GRAY = 0x010101

/** A printed page at about 200 dots an inch, which is what an office scanner makes. */
private const val PAGE_WIDTH = 1700

internal fun GrayImage.toBitmap(): Bitmap {
    val colors = IntArray(data.size) { OPAQUE + this[it] * GRAY }
    return Bitmap.createBitmap(colors, width, height, Bitmap.Config.ARGB_8888)
}

internal fun toWebp(image: GrayImage): ByteArray {
    @Suppress("DEPRECATION") // The one there was before Android 11.
    val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
    val bytes = ByteArrayOutputStream()
    image.toBitmap().compress(format, PICTURE_QUALITY, bytes)
    return bytes.toByteArray()
}

private fun Bitmap.toGray(): GrayImage {
    val colors = IntArray(width * height)
    getPixels(colors, 0, width, 0, 0, width, height)
    val data =
        ByteArray(colors.size) {
            val color = colors[it]
            (((color shr 16 and 0xff) * 77 + (color shr 8 and 0xff) * 150 + (color and 0xff) * 29) shr 8).toByte()
        }
    return GrayImage(data, width, height)
}

/** What a school's scanner made of a pile. */
internal class ScannedFiles(
    private val resolver: ContentResolver,
    private val files: List<Uri>,
) {
    /** One page at a time, since a class's pile is a hundred. Null for one that can't be opened. */
    suspend fun forEachPage(onPage: suspend (GrayImage?) -> Unit) {
        for (file in files) {
            try {
                if (resolver.getType(file) ==
                    "application/pdf"
                ) {
                    readPdf(file, onPage)
                } else {
                    onPage(withContext(Dispatchers.IO) { readPicture(file) })
                }
            } catch (_: IOException) {
                onPage(null)
            } catch (_: SecurityException) {
                // It has a password, or its app took it back.
                onPage(null)
            }
        }
    }

    private fun readPicture(file: Uri) = resolver.openInputStream(file)?.use { BitmapFactory.decodeStream(it) }?.toGray()

    private suspend fun readPdf(
        file: Uri,
        onPage: suspend (GrayImage?) -> Unit,
    ) {
        val pdf = withContext(Dispatchers.IO) { resolver.openFileDescriptor(file, "r")?.let(::PdfRenderer) } ?: return onPage(null)
        pdf.use { for (index in 0 until it.pageCount) onPage(withContext(Dispatchers.IO) { it.draw(index) }) }
    }

    private fun PdfRenderer.draw(index: Int): GrayImage =
        openPage(index).use { page ->
            val drawn = createBitmap(PAGE_WIDTH, PAGE_WIDTH * page.height / page.width)
            // What isn't printed is see-through, which would be black.
            drawn.eraseColor(Color.WHITE)
            page.render(drawn, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
            drawn.toGray()
        }
}
