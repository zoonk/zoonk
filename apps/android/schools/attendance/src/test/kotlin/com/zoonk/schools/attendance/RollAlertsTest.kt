package com.zoonk.schools.attendance

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RollAlertsTest {
    @Test
    fun `a kept class has no alerts and the first tap fixes where the school can put them`() {
        val layout = RollAlerts()
        val kept = emptyList<String>()
        val fresh = listOf("Peanuts")
        assertFalse(layout.inBar("Ava", kept))
        layout.onTap { mapOf("Ava" to kept) }
        assertTrue(layout.inBar("Ava", fresh))
        layout.onTap { mapOf("Ava" to fresh) }
        assertTrue(layout.inBar("Ava", fresh))
    }

    @Test
    fun `an alert there before the first tap stays on its face`() {
        val layout = RollAlerts()
        val fresh = listOf("Peanuts")
        assertFalse(layout.inBar("Ava", fresh))
        layout.onTap { mapOf("Ava" to fresh) }
        assertFalse(layout.inBar("Ava", fresh))
    }
}
