package com.zoonk.android.feature.player.steps

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.asAndroidColorFilter
import androidx.compose.ui.graphics.toArgb
import androidx.core.graphics.createBitmap
import androidx.core.graphics.scale
import coil3.request.ImageRequest
import coil3.request.transformations
import coil3.size.Size
import coil3.transform.Transformation
import com.zoonk.api.models.LessonIcon

/**
 * The sizes an icon comes in: its two files, each whole or halved. The screen reads four pixels for each it draws, so slanted
 * lines turn jagged from a picture over twice their size.
 *
 * A file is always decoded whole: Android shrinks a WebP without weighing its colors by alpha, so the black hidden outside the
 * icon's white border would show as gray lines along it.
 */
internal enum class LessonIconSize(
    private val pixels: Int,
    private val isSmallFile: Boolean,
    private val isHalved: Boolean,
) {
    HalfSmall(pixels = 48, isSmallFile = true, isHalved = true),
    Small(pixels = 96, isSmallFile = true, isHalved = false),
    HalfLarge(pixels = 128, isSmallFile = false, isHalved = true),
    Large(pixels = 256, isSmallFile = false, isHalved = false),
    ;

    fun request(
        context: Context,
        icon: LessonIcon,
        ink: Color? = null,
    ): ImageRequest =
        ImageRequest
            .Builder(context)
            .data(if (isSmallFile && ink == null) icon.smallUrl else icon.url)
            .size(Size.ORIGINAL)
            .apply {
                if (ink != null) {
                    transformations(Outline(ink, pixels))
                } else if (isHalved) {
                    transformations(Halved)
                }
            }.build()

    companion object {
        fun covering(drawnPixels: Float): LessonIconSize = entries.firstOrNull { it.pixels >= drawnPixels } ?: Large
    }
}

private object Halved : Transformation() {
    override val cacheKey = "halved"

    override suspend fun transform(
        input: Bitmap,
        size: Size,
    ) = input.scale(input.width / 2, input.height / 2)
}

private class Outline(
    private val ink: Color,
    private val pixels: Int,
) : Transformation() {
    override val cacheKey = "outline:${ink.toArgb()}:$pixels"

    override suspend fun transform(
        input: Bitmap,
        size: Size,
    ): Bitmap = input.outlined(ink, pixels)
}

/**
 * A picture's own dark lines in [ink], for what isn't there yet. They're taken from the whole file, and only then made as small
 * as [pixels]: filtering a small file, or at draw time, loses the thin lines mixed into their neighbors.
 */
fun Bitmap.outlined(
    ink: Color,
    pixels: Int,
): Bitmap {
    val matrix =
        ColorMatrix(
            floatArrayOf(
                0f,
                0f,
                0f,
                0f,
                ink.red * 255,
                0f,
                0f,
                0f,
                0f,
                ink.green * 255,
                0f,
                0f,
                0f,
                0f,
                ink.blue * 255,
                -5f,
                -5f,
                -5f,
                2f,
                0f,
            ),
        )
    val paint = Paint().apply { colorFilter = ColorFilter.colorMatrix(matrix).asAndroidColorFilter() }
    var result = createBitmap(width, height)
    Canvas(result).drawBitmap(this, 0f, 0f, paint)
    while (result.width / 2 >= pixels) result = result.scale(result.width / 2, result.height / 2)
    return result
}
