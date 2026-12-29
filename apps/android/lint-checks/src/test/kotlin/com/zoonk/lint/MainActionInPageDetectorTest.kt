package com.zoonk.lint

import com.android.tools.lint.checks.infrastructure.LintDetectorTest
import com.android.tools.lint.checks.infrastructure.TestLintTask
import com.android.tools.lint.detector.api.Detector
import com.android.tools.lint.detector.api.Issue

class MainActionInPageDetectorTest : LintDetectorTest() {
    override fun getDetector(): Detector = MainActionInPageDetector()

    override fun getIssues(): List<Issue> = listOf(MainActionInPageDetector.ISSUE)

    override fun lint(): TestLintTask = super.lint().allowMissingSdk()

    private val pieces =
        kotlin(
            """
            package com.zoonk.android.ui.components
            fun Button(onClick: () -> Unit, modifier: Int = 0, content: () -> Unit) {}
            fun OutlinedButton(onClick: () -> Unit, content: () -> Unit) {}
            fun TaskActions(content: (main: Int) -> Unit) {}
            fun Column(content: () -> Unit) {}
            fun PageScaffold(bottomBar: (() -> Unit)?, content: () -> Unit) {}
            """,
        ).indented()

    private fun screen(body: String) =
        kotlin(
            """
            package com.zoonk.android.feature.account
            import com.zoonk.android.ui.components.*
            fun Screen(failed: Boolean) {
                $body
            }
            """,
        ).indented()

    private fun errors(
        body: String,
        count: Int,
    ) {
        lint().files(pieces, screen(body)).run().expectErrorCount(count)
    }

    fun testAMainActionAmongTheContentIsReported() = errors("Column { if (failed) Button(onClick = {}) {} }", 1)

    fun testOneInTheScaffoldsContentIsReported() = errors("PageScaffold(bottomBar = null) { Column { Button(onClick = {}) {} } }", 1)

    fun testOneInTheBarIsFine() =
        errors("PageScaffold(bottomBar = { Column { Button(onClick = {}) {} } }) { Column { OutlinedButton(onClick = {}) {} } }", 0)

    fun testABarDrawnOnlySometimesIsFine() =
        errors("PageScaffold(bottomBar = if (failed) ({ Column { Button(onClick = {}) {} } }) else null) {}", 0)

    fun testARowOfActionsAmongTheContentIsReported() =
        errors("Column { TaskActions { main -> Button(onClick = {}, modifier = main) {} } }", 1)

    fun testARowOfActionsIsItsCallersToPlace() = errors("TaskActions { main -> Button(onClick = {}, modifier = main) {} }", 0)

    fun testAHelperIsItsCallersToPlace() = errors("Button(onClick = {}) {}", 0)
}
