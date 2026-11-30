package com.zoonk.android.feature.activities.code

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EditorRunTest {
    @Test
    fun `starts one run at a time`() {
        val run = EditorRun()
        assertTrue(run.start())
        assertTrue(run.isRunning)
        assertFalse(run.start())
        run.finish()
        assertFalse(run.isRunning)
        assertTrue(run.start())
    }

    @Test
    fun `undo restores a stale result for the exact program that ran`() {
        val run = EditorRun()
        val code = "print('é')"
        val changed = "print('e\u0301')"
        assertFalse(run.showResult(ran = code, current = changed))
        assertTrue(run.isStale)

        assertTrue(run.edit(code))
        assertFalse(run.isStale)
        assertFalse(run.edit(changed))
        assertTrue(run.isStale)
        assertTrue(run.edit(code))
        assertFalse(run.isStale)
    }

    @Test
    fun `a reopened result with no recorded program counts until an edit`() {
        val run = EditorRun()
        assertFalse(run.isStale)

        assertFalse(run.edit("SELECT 1"))
        assertTrue(run.isStale)
    }
}
