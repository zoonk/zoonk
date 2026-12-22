package com.zoonk.android.feature.activities.listening

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

/** Radix-2, with [size] a power of two. */
internal class Fft(
    private val size: Int,
) {
    private val order = IntArray(size)
    private val cos = DoubleArray(size / 2) { cos(2 * PI * it / size) }
    private val sin = DoubleArray(size / 2) { sin(2 * PI * it / size) }

    init {
        for (i in 1 until size) order[i] = order[i / 2] / 2 + if (i % 2 == 1) size / 2 else 0
    }

    /** Transforms in place. */
    fun forward(
        re: DoubleArray,
        im: DoubleArray,
    ) {
        swapToBitReversed(re)
        swapToBitReversed(im)

        var half = 1
        while (half < size) {
            val step = size / (half * 2)

            for (start in 0 until size step half * 2) {
                for (i in 0 until half) {
                    val wr = cos[i * step]
                    val wi = -sin[i * step]
                    val low = start + i
                    val high = low + half
                    val hr = re[high]
                    val hi = im[high]
                    val tr = hr * wr - hi * wi
                    val ti = hr * wi + hi * wr
                    val lr = re[low]
                    val li = im[low]
                    re[high] = lr - tr
                    im[high] = li - ti
                    re[low] = lr + tr
                    im[low] = li + ti
                }
            }

            half *= 2
        }
    }

    private fun swapToBitReversed(values: DoubleArray) {
        for (i in order.indices) {
            val other = order[i]

            if (other > i) {
                val held = values[i]
                values[i] = values[other]
                values[other] = held
            }
        }
    }
}
