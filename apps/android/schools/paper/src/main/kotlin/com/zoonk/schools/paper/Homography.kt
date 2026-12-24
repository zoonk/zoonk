package com.zoonk.schools.paper

import kotlin.math.abs

/** Row-major 3 by 3, with the last number fixed at 1. */
internal class Homography(
    private val matrix: DoubleArray,
) {
    fun mapX(
        x: Double,
        y: Double,
    ) = (matrix[0] * x + matrix[1] * y + matrix[2]) / (matrix[6] * x + matrix[7] * y + matrix[8])

    fun mapY(
        x: Double,
        y: Double,
    ) = (matrix[3] * x + matrix[4] * y + matrix[5]) / (matrix[6] * x + matrix[7] * y + matrix[8])

    fun map(
        x: Double,
        y: Double,
    ) = Point(mapX(x, y), mapY(x, y))
}

/** Least squares over four or more pairs, so extra corners average their errors out. */
internal fun fitHomography(
    from: List<Point>,
    to: List<Point>,
): Homography? {
    val normal = Array(8) { DoubleArray(9) }
    from.forEachIndexed { i, (x, y) ->
        val target = to[i]
        normal.addEquation(doubleArrayOf(x, y, 1.0, 0.0, 0.0, 0.0, -x * target.x, -y * target.x, target.x))
        normal.addEquation(doubleArrayOf(0.0, 0.0, 0.0, x, y, 1.0, -x * target.y, -y * target.y, target.y))
    }
    return solve(normal)
}

private fun Array<DoubleArray>.addEquation(row: DoubleArray) {
    for (i in 0 until 8) for (j in 0 until 9) this[i][j] += row[i] * row[j]
}

private fun solve(rows: Array<DoubleArray>): Homography? {
    for (column in 0 until 8) {
        var pivot = column
        for (row in column + 1 until 8) if (abs(rows[row][column]) > abs(rows[pivot][column])) pivot = row
        val pivotRow = rows[pivot]
        if (abs(pivotRow[column]) < 1e-9) return null
        rows[pivot] = rows[column]
        rows[column] = pivotRow
        for (row in 0 until 8) {
            if (row == column) continue
            val factor = rows[row][column] / pivotRow[column]
            for (at in column until 9) rows[row][at] -= factor * pivotRow[at]
        }
    }
    return Homography(DoubleArray(9) { if (it == 8) 1.0 else rows[it][8] / rows[it][it] })
}
