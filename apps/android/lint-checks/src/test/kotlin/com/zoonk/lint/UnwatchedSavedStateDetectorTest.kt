package com.zoonk.lint

import com.android.tools.lint.checks.infrastructure.LintDetectorTest
import com.android.tools.lint.checks.infrastructure.TestLintTask
import com.android.tools.lint.detector.api.Detector
import com.android.tools.lint.detector.api.Issue

class UnwatchedSavedStateDetectorTest : LintDetectorTest() {
    override fun getDetector(): Detector = UnwatchedSavedStateDetector()

    override fun getIssues(): List<Issue> = listOf(UnwatchedSavedStateDetector.ISSUE)

    override fun lint(): TestLintTask = super.lint().allowMissingSdk()

    private val stubs =
        arrayOf(
            kotlin(
                """
                package androidx.lifecycle
                class SavedStateHandle
                """,
            ).indented(),
            kotlin(
                """
                package androidx.lifecycle.serialization
                import androidx.lifecycle.SavedStateHandle
                import kotlin.properties.ReadWriteProperty
                fun <T> SavedStateHandle.saved(key: String? = null, init: () -> T): ReadWriteProperty<Any?, T> = TODO()
                """,
            ).indented(),
            kotlin(
                """
                package androidx.compose.runtime
                import kotlin.reflect.KProperty
                class MutableState<T>(var value: T)
                fun <T> mutableStateOf(value: T) = MutableState(value)
                operator fun <T> MutableState<T>.getValue(owner: Any?, property: KProperty<*>): T = value
                operator fun <T> MutableState<T>.setValue(owner: Any?, property: KProperty<*>, next: T) { value = next }
                """,
            ).indented(),
        )

    private fun model(body: String) =
        kotlin(
            """
            package test.pkg
            import androidx.compose.runtime.getValue
            import androidx.compose.runtime.mutableStateOf
            import androidx.compose.runtime.setValue
            import androidx.lifecycle.SavedStateHandle
            import androidx.lifecycle.serialization.saved
            class Model(handle: SavedStateHandle) {
                $body
            }
            """,
        ).indented()

    private fun errors(
        body: String,
        count: Int,
    ) {
        lint().files(*stubs, model(body)).run().expectErrorCount(count)
    }

    fun testAValueAScreenCanReadIsReported() = errors("""var asks by handle.saved(key = "asks") { false }; private set""", 1)

    fun testAPrivateValueReadThroughAGetterOrAFunctionIsReported() =
        errors(
            """
            private var asked by handle.saved<String?> { null }
            private var accepted by handle.saved { false }
            val asking: String? get() = asked
            fun phase() = if (this.accepted) "open" else "offer"
            """,
            2,
        )

    fun testAPrivateValueThatOnlySeedsStateIsAllowed() =
        errors(
            """
            private var saved by handle.saved { "" }
            var level by mutableStateOf(saved.ifEmpty { "new" })
            fun pick(next: String) { level = next; saved = next }
            fun send() { val saved = level.isEmpty(); if (!saved) level = "" }
            """,
            0,
        )
}
