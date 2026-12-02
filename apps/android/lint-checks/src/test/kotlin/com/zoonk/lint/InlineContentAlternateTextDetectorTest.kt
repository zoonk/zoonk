package com.zoonk.lint

import com.android.tools.lint.checks.infrastructure.LintDetectorTest
import com.android.tools.lint.checks.infrastructure.TestLintTask
import com.android.tools.lint.detector.api.Detector
import com.android.tools.lint.detector.api.Issue

class InlineContentAlternateTextDetectorTest : LintDetectorTest() {
    override fun getDetector(): Detector = InlineContentAlternateTextDetector()

    override fun getIssues(): List<Issue> = listOf(InlineContentAlternateTextDetector.ISSUE)

    override fun lint(): TestLintTask = super.lint().allowMissingSdk()

    fun testAMarkWithoutWordsForTalkBackIsReported() {
        lint()
            .files(
                kotlin(
                    """
                package androidx.compose.foundation.text
                class Builder
                fun Builder.appendInlineContent(id: String, alternateText: String = "\uFFFD") {}
                """,
                ).indented(),
                kotlin(
                    """
                package test.pkg
                import androidx.compose.foundation.text.Builder
                import androidx.compose.foundation.text.appendInlineContent
                fun title(builder: Builder) {
                    builder.appendInlineContent("mark")
                    builder.appendInlineContent("mark", " ")
                    builder.appendInlineContent("mark", alternateText = "Saved")
                }
                """,
                ).indented(),
            ).run()
            .expectErrorCount(1)
    }
}
