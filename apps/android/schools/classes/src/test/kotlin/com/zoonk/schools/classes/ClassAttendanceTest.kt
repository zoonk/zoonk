package com.zoonk.schools.classes

import com.zoonk.api.ApiJson
import com.zoonk.schools.api.models.SeeClassOutputAttendance
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class ClassAttendanceTest {
    @Test
    fun `a kept count stops opening yesterday once the school crosses midnight`() {
        val roll =
            ApiJson.decodeFromString<SeeClassOutputAttendance>(
                """{"day":"2026-12-24","slot":1,"taken":{"here":23,"of":26}}""",
            )
        val zone = ZoneId.of("America/Sao_Paulo")
        val midnight = Instant.parse("2026-12-25T03:00:00Z")

        assertEquals(roll, roll.forToday(midnight.minusSeconds(1), zone))
        assertNull(roll.forToday(midnight, zone))
    }
}
