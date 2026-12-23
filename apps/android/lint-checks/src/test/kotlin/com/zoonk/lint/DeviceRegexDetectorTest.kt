package com.zoonk.lint

import com.android.tools.lint.checks.infrastructure.LintDetectorTest
import com.android.tools.lint.checks.infrastructure.TestLintTask
import com.android.tools.lint.detector.api.Detector
import com.android.tools.lint.detector.api.Issue

class DeviceRegexDetectorTest : LintDetectorTest() {
    override fun getDetector(): Detector = DeviceRegexDetector()

    override fun getIssues(): List<Issue> = listOf(DeviceRegexDetector.ISSUE)

    override fun lint(): TestLintTask = super.lint().allowMissingSdk()

    fun testPatternsADeviceRejectsAreReported() {
        lint()
            .files(
                kotlin(
                    """
                package test.pkg
                private const val SPACE = "[\\p{IsWhite_Space}\\uFEFF]"
                val leading = Regex("^${'$'}SPACE+\\P{IsHan}")
                val raw = Regex(""${'"'}(?!\p{IsLatin})""${'"'})
                val flag = Regex("(?U)\\w+")
                val flags = Regex("(?iU:\\w+)")
                """,
                ).indented(),
            ).run()
            .expectErrorCount(5)
    }

    fun testPatternsBothEnginesAcceptAreClean() {
        lint()
            .files(
                kotlin(
                    """
                package test.pkg
                /** Never `\p{IsHan}`. */
                val han = Regex(""${'"'}[\p{script=Han}\p{L}]""${'"'})
                val island = "Is {Island} open?"
                """,
                ).indented(),
            ).run()
            .expectClean()
    }
}
