package com.zoonk.android.feature.player.steps

import android.content.Context
import android.graphics.Bitmap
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
    ): ImageRequest =
        ImageRequest
            .Builder(context)
            .data(if (isSmallFile) icon.smallUrl else icon.url)
            .size(Size.ORIGINAL)
            .apply { if (isHalved) transformations(Halved) }
            .build()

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
