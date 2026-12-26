package com.zoonk.schools.paper

import kotlin.math.ceil

private const val TILE = 4
private const val MIN_CONTRAST = 24
private const val DARK_SHARE = 0.33

/**
 * 1 where a pixel is darker than a third of the way from the darkest to the brightest near it. A flat area counts as light. The cut
 * sits low so paper stays light beside a window, and most hands stay light beside ink.
 */
internal fun findDarkPixels(image: GrayImage): ByteArray {
    val width = image.width
    val height = image.height
    val dark = ByteArray(width * height)
    val columns = width / TILE
    val rows = height / TILE
    val low = IntArray(columns * rows) { 255 }
    val high = IntArray(columns * rows)
    findTileRanges(image, columns, rows, low, high)
    val darkest = spread(low, columns, rows) { one, other -> if (one < other) one else other }
    val brightest = spread(high, columns, rows) { one, other -> if (one > other) one else other }

    for (row in 0 until rows) {
        for (column in 0 until columns) {
            val tile = row * columns + column
            val contrast = brightest[tile] - darkest[tile]
            val limit = darkest[tile] + ceil(contrast * DARK_SHARE).toInt()
            if (contrast < MIN_CONTRAST || low[tile] >= limit) continue
            val start = row * TILE * width + column * TILE
            for (line in 0 until TILE) {
                for (at in start + line * width until start + line * width + TILE) if (image[at] < limit) dark[at] = 1
            }
        }
    }

    clearBorder(dark, width, height)
    return dark
}

private fun findTileRanges(
    image: GrayImage,
    columns: Int,
    rows: Int,
    low: IntArray,
    high: IntArray,
) {
    for (y in 0 until rows * TILE step 2) {
        val line = y * image.width
        val tiles = y / TILE * columns
        for (column in 0 until columns) {
            val tile = tiles + column
            for (at in line + column * TILE until line + column * TILE + TILE) {
                val value = image[at]
                if (value < low[tile]) low[tile] = value
                if (value > high[tile]) high[tile] = value
            }
        }
    }
}

private inline fun spread(
    tiles: IntArray,
    columns: Int,
    rows: Int,
    pick: (Int, Int) -> Int,
): IntArray {
    val across = IntArray(tiles.size)
    for (i in tiles.indices) {
        val column = i % columns
        var value = tiles[i]
        if (column > 0) value = pick(value, tiles[i - 1])
        if (column < columns - 1) value = pick(value, tiles[i + 1])
        across[i] = value
    }
    val both = IntArray(tiles.size)
    for (i in tiles.indices) {
        var value = across[i]
        if (i >= columns) value = pick(value, across[i - columns])
        if (i < (rows - 1) * columns) value = pick(value, across[i + columns])
        both[i] = value
    }
    return both
}

private fun clearBorder(
    dark: ByteArray,
    width: Int,
    height: Int,
) {
    dark.fill(0, 0, width)
    dark.fill(0, (height - 1) * width, dark.size)
    for (y in 0 until height) {
        dark[y * width] = 0
        dark[y * width + width - 1] = 0
    }
}
