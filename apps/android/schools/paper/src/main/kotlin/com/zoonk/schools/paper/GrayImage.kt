package com.zoonk.schools.paper

import kotlin.math.floor

/*
 * This module is `packages/paper-scan` line by line, so what a phone reads is what the web reads. Change the reader there first, with
 * its bench, then here. Its pictures are both readers' tests.
 */

/** A picture's brightness, a byte a pixel, row by row. */
class GrayImage(
    val data: ByteArray,
    val width: Int,
    val height: Int,
) {
    /** From 0 to 255. */
    operator fun get(at: Int): Int = data[at].toInt() and 0xff
}

data class Point(
    val x: Double,
    val y: Double,
)

internal fun halve(image: GrayImage): GrayImage {
    val width = image.width shr 1
    val height = image.height shr 1
    val small = ByteArray(width * height)
    for (y in 0 until height) {
        val top = 2 * y * image.width
        val bottom = top + image.width
        for (x in 0 until width) {
            val left = 2 * x
            val sum = image[top + left] + image[top + left + 1] + image[bottom + left] + image[bottom + left + 1]
            small[y * width + x] = ((sum + 2) shr 2).toByte()
        }
    }
    return GrayImage(small, width, height)
}

/** Pixel centers sit at whole coordinates. Outside the picture, the nearest edge pixel answers. */
internal fun GrayImage.sampleAt(
    x: Double,
    y: Double,
): Double {
    val inX = minOf(maxOf(x, 0.0), width - 1.001)
    val inY = minOf(maxOf(y, 0.0), height - 1.001)
    val left = floor(inX)
    val top = floor(inY)
    val fx = inX - left
    val fy = inY - top
    val at = top.toInt() * width + left.toInt()
    return (this[at] * (1 - fx) + this[at + 1] * fx) * (1 - fy) + (this[at + width] * (1 - fx) + this[at + width + 1] * fx) * fy
}
