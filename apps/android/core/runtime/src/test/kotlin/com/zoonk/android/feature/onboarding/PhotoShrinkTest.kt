package com.zoonk.android.feature.onboarding

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.GraphicsMode
import java.io.ByteArrayOutputStream

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class PhotoShrinkTest {
    @Test
    fun aCameraPhotoIsSentAt2048PixelsOnItsLongSideAsAJpeg() {
        val shrunk = photo(4000, 3000, Bitmap.CompressFormat.PNG, "IMG_0001.png").shrunkPhoto()
        val bytes = shrunk.open().use { it.readBytes() }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)

        assertEquals(2048, maxOf(bounds.outWidth, bounds.outHeight))
        assertEquals(1536, minOf(bounds.outWidth, bounds.outHeight))
        assertEquals("image/jpeg", shrunk.mimeType)
        assertEquals("IMG_0001.jpg", shrunk.name)
        assertEquals(bytes.size.toLong(), shrunk.size)
    }

    @Test
    fun aSmallPhotoAndAFileThatIsntOneGoAsPicked() {
        val small = photo(800, 600, Bitmap.CompressFormat.JPEG, "page.jpg")
        val kept = small.shrunkPhoto()
        assertEquals("page.jpg", kept.name)
        assertEquals("image/jpeg", kept.mimeType)
        assertTrue(kept.open().use { it.readBytes() }.contentEquals(small.open().use { it.readBytes() }))

        val pdf = PickedFile("notes.pdf", "application/pdf", 3) { "abc".byteInputStream() }
        assertSame(pdf, pdf.shrunkPhoto())
    }

    private fun photo(
        width: Int,
        height: Int,
        format: Bitmap.CompressFormat,
        name: String,
    ): PickedFile {
        val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val bytes = ByteArrayOutputStream().also { bitmap.compress(format, 90, it) }.toByteArray()
        val type = if (format == Bitmap.CompressFormat.PNG) "image/png" else "image/jpeg"
        return PickedFile(name, type, bytes.size.toLong()) { bytes.inputStream() }
    }
}
