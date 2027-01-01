package com.zoonk.android.feature.player.steps

import org.junit.Assert.assertEquals
import org.junit.Test

class ProductPlaceTest {
    @Test
    fun readsEachKeyOfAShortcut() {
        mapOf(
            "Ctrl+Enter" to listOf("Ctrl", "Enter"),
            "Ctrl-C" to listOf("Ctrl", "C"),
            "cmd-Shift + K" to listOf("cmd", "Shift", "K"),
            "Ctrl++" to listOf("Ctrl", "+"),
            "+" to listOf("+"),
            "Page-Up" to listOf("Page-Up"),
        ).forEach { (written, keys) -> assertEquals(written, keys, readKeys(written)) }
    }

    @Test
    fun knowsAnAddressAndAFileFromAPage() {
        listOf("https://marlowick.example", "/settings/keys", "localhost:3000", "marlowick.example/keys").forEach {
            assertEquals(it, Opened.Address, toOpened(it))
        }
        listOf("src/send-invoice.ts", ".env", "robots.txt").forEach { assertEquals(it, Opened.File, toOpened(it)) }
        listOf("Settings", "Invoices and reminders", "Save draft.").forEach { assertEquals(it, Opened.Page, toOpened(it)) }
    }
}
