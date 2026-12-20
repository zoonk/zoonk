package com.zoonk.lint

import com.android.tools.lint.checks.infrastructure.LintDetectorTest
import com.android.tools.lint.checks.infrastructure.TestLintTask
import com.android.tools.lint.detector.api.Detector
import com.android.tools.lint.detector.api.Issue

class LoudOtherActionDetectorTest : LintDetectorTest() {
    override fun getDetector(): Detector = LoudOtherActionDetector()

    override fun getIssues(): List<Issue> = listOf(LoudOtherActionDetector.ISSUE)

    override fun lint(): TestLintTask = super.lint().allowMissingSdk()

    private val buttons =
        kotlin(
            """
            package com.zoonk.android.ui.components
            fun Button(onClick: () -> Unit, content: () -> Unit) {}
            fun OutlinedButton(onClick: () -> Unit, content: () -> Unit) {}
            fun TaskActions(content: (main: Int) -> Unit) {}
            """,
        ).indented()

    private fun screen(
        packageName: String,
        other: String,
        inBar: Boolean = true,
    ) = kotlin(
        """
        package $packageName
        import com.zoonk.android.ui.components.Button
        import com.zoonk.android.ui.components.OutlinedButton
        import com.zoonk.android.ui.components.TaskActions
        fun Bar() {
            ${if (inBar) "TaskActions { main ->" else "run {"}
                $other(onClick = {}) {}
                Button(onClick = {}) {}
            }
        }
        """,
    ).indented()

    fun testAnOutlinedOtherActionInAnOnboardingBarIsReported() {
        lint()
            .files(buttons, screen("com.zoonk.android.feature.planlink", "OutlinedButton"))
            .run()
            .expectErrorCount(1)
    }

    fun testAnOutlinedButtonInAHelperIsReported() {
        lint()
            .files(buttons, screen("com.zoonk.android.feature.placementtest", "OutlinedButton", inBar = false))
            .run()
            .expectErrorCount(1)
    }

    fun testAnOutlinedButtonMarkedInThePageIsFine() {
        lint()
            .files(
                buttons,
                kotlin(
                    """
                    package com.zoonk.android.feature.onboarding.start
                    import com.zoonk.android.ui.components.OutlinedButton
                    @Suppress("LoudOtherAction")
                    fun Row() {
                        OutlinedButton(onClick = {}) {}
                    }
                    """,
                ).indented(),
            ).run()
            .expectClean()
    }

    fun testAQuestionBarOutsideTheWayIntoAGoalKeepsItsOutline() {
        lint()
            .files(buttons, screen("com.zoonk.android.feature.practice", "OutlinedButton"))
            .run()
            .expectClean()
    }
}
