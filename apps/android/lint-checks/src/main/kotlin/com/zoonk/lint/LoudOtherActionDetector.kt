package com.zoonk.lint

import com.android.tools.lint.detector.api.Category
import com.android.tools.lint.detector.api.Detector
import com.android.tools.lint.detector.api.Implementation
import com.android.tools.lint.detector.api.Issue
import com.android.tools.lint.detector.api.JavaContext
import com.android.tools.lint.detector.api.Scope
import com.android.tools.lint.detector.api.Severity
import com.android.tools.lint.detector.api.SourceCodeScanner
import com.intellij.psi.PsiMethod
import org.jetbrains.uast.UCallExpression
import org.jetbrains.uast.ULambdaExpression
import org.jetbrains.uast.getParentOfType

/** On the ways into a goal, a bar's other action is `QuietAction`, never a louder button beside the main one. */
class LoudOtherActionDetector :
    Detector(),
    SourceCodeScanner {
    override fun getApplicableMethodNames(): List<String> = LOUD

    override fun visitMethodCall(
        context: JavaContext,
        node: UCallExpression,
        method: PsiMethod,
    ) {
        if (method.containingClass?.qualifiedName?.substringBeforeLast('.') != DESIGN_SYSTEM) return
        val pkg = context.uastFile?.packageName.orEmpty()
        val entry = ENTRY_PACKAGES.any { pkg == it || pkg.startsWith("$it.") } || context.file.name in ENTRY_FILES
        if (!entry) return
        // An outlined or secondary button is a bar's other action wherever it's drawn, a helper included; one in the page says so
        // with `@Suppress("LoudOtherAction")`. A plain text button is a link in the page unless a bar holds it.
        if (method.name == "TextButton" && !node.isInTaskActions()) return
        context.report(ISSUE, node, context.getNameLocation(node), MESSAGE)
    }

    private fun UCallExpression.isInTaskActions(): Boolean {
        var lambda = getParentOfType<ULambdaExpression>(true)
        while (lambda != null) {
            val call = lambda.getParentOfType<UCallExpression>(true)
            if (call?.methodName == TASK_ACTIONS) return true
            lambda = lambda.getParentOfType(true)
        }
        return false
    }

    companion object {
        private const val DESIGN_SYSTEM = "com.zoonk.android.ui.components"
        private const val TASK_ACTIONS = "TaskActions"
        private val LOUD = listOf("OutlinedButton", "SecondaryButton", "TextButton")
        private val ENTRY_FILES = listOf("LessonOneEnd.kt")
        private val ENTRY_PACKAGES =
            listOf(
                "com.zoonk.android.feature.onboarding",
                "com.zoonk.android.feature.planlink",
                "com.zoonk.android.feature.placementtest",
                "com.zoonk.android.feature.focustest",
            )
        private const val MESSAGE =
            "A bar's other action on the way into a goal is `QuietAction`: quiet words over the main action on a phone, " +
                "before it on a wide bar (zoonk-design's other-action.md)"

        val ISSUE: Issue =
            Issue.create(
                id = "LoudOtherAction",
                briefDescription = "An outlined or plain button beside the main action in an onboarding bar",
                explanation =
                    "Onboarding, the shared plan and the placement and focus tests draw a bar's other action one way on " +
                        "every screen and platform: quiet words (`QuietAction`) on their own line over the main action on " +
                        "a phone, never an outlined button beside it. A different button there makes the screens drift. " +
                        "An outlined button in the page, not the bar, carries `@Suppress(\"LoudOtherAction\")`.",
                category = Category.CORRECTNESS,
                priority = 6,
                severity = Severity.ERROR,
                implementation = Implementation(LoudOtherActionDetector::class.java, Scope.JAVA_FILE_SCOPE),
            )
    }
}
