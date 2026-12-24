package com.zoonk.schools.enter

import com.google.zxing.BarcodeFormat
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.qrcode.QRCodeWriter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SchoolLinkTest {
    @Test
    fun `a card and a family's link open in any of our languages, and nothing else does`() {
        assertEquals(SchoolLink.Card("a.b"), SchoolLink.parse("https://schools.zoonk.com/card#a.b"))
        assertEquals(SchoolLink.Family("a.b"), SchoolLink.parse("https://schools.zoonk.com/pt/m#a.b"))
        for (other in listOf(
            "https://schools.zoonk.com/card",
            "https://schools.zoonk.com/today#a",
            "https://schools.zoonk.com/x/y/card#a",
            "a.b",
        )) {
            assertNull(other, SchoolLink.parse(other))
        }
    }

    @Test
    fun `a printed card is read whichever way up it's held`() {
        val address = "https://schools.zoonk.com/card#1f0c9f5e-6c0a-4f1e-9d5b-0d5f7f1c2a33.Zm9vYmFyYmF6"
        val square = QRCodeWriter().encode(address, BarcodeFormat.QR_CODE, SIDE, SIDE)
        val turned =
            listOf<(Int, Int) -> Boolean>(
                { x, y -> square[x, y] },
                { x, y -> square[y, SIDE - 1 - x] },
                { x, y -> square[SIDE - 1 - x, SIDE - 1 - y] },
            )
        for (dark in turned) {
            val pixels = IntArray(SIDE * SIDE) { if (dark(it % SIDE, it / SIDE)) BLACK else WHITE }
            assertEquals(address, SquareReader().read(RGBLuminanceSource(SIDE, SIDE, pixels)))
        }
    }

    private companion object {
        const val SIDE = 400
        const val BLACK = 0x000000
        const val WHITE = 0xFFFFFF
    }
}
