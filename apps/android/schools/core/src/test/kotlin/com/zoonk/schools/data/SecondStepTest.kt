package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.async
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class SecondStepTest {
    private var isProven = false
    private var tries = 0

    private fun open(): String {
        tries++
        if (!isProven) throw ApiException(ApiError.Unavailable, code = "SECOND_STEP_NEEDED", status = 428)
        return "opened"
    }

    @Test
    fun `what somebody was doing goes on once they passed`() =
        runTest(UnconfinedTestDispatcher()) {
            val step = SecondStep()
            val asked = async { step.around { open() } }
            assertTrue(step.isAsked.value)

            isProven = true
            step.settle(passed = true)
            assertEquals("opened", asked.await())
            assertFalse(step.isAsked.value)
        }

    @Test
    fun `closing the question sends nothing again, and it can be asked another time`() =
        runTest(UnconfinedTestDispatcher()) {
            val step = SecondStep()
            repeat(2) {
                val asked = async { runCatching { step.around { open() } } }
                step.settle(passed = false)
                assertTrue((asked.await().exceptionOrNull() as ApiException).needsSecondStep)
            }
            assertEquals(2, tries)
        }
}
