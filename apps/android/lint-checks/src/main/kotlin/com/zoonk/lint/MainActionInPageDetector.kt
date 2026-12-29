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
import org.jetbrains.uast.UElement
import org.jetbrains.uast.ULambdaExpression
import org.jetbrains.uast.UMethod
import org.jetbrains.uast.UVariable

/** A screen's main action, the filled `Button`, is pinned in its bottom bar, never laid out among the page's content. */
class MainActionInPageDetector :
    Detector(),
    SourceCodeScanner {
    override fun getApplicableMethodNames(): List<String> = listOf("Button")

    override fun visitMethodCall(
        context: JavaContext,
        node: UCallExpression,
        method: PsiMethod,
    ) {
        if (method.containingClass?.qualifiedName?.substringBeforeLast('.') != DESIGN_SYSTEM) return
        // A helper that a bar places sizes its action for it.
        if (node.valueArguments.any { BAR_ACTION in it.asSourceString() }) return

        val around = callsAround(context, node)
        if (around.any { it.holdsActions() } || around.none { it.name in LAYOUTS }) return
        context.report(ISSUE, node, context.getNameLocation(node), MESSAGE)
    }

    private class Around(
        val name: String,
        /** The parameter that takes the lambda the button is in. */
        val slot: String?,
    ) {
        fun holdsActions() = name in HOLDERS || HOLDER_SUFFIXES.any(name::endsWith) || slot in SLOTS
    }

    /** The calls whose lambdas the button sits in, out to the function or the value they're in: past it, a caller places it. */
    private fun callsAround(
        context: JavaContext,
        node: UCallExpression,
    ): List<Around> {
        val around = mutableListOf<Around>()
        var child: UElement = node
        var parent = node.uastParent
        while (parent != null && parent !is UMethod && parent !is UVariable) {
            if (parent is UCallExpression && child is ULambdaExpression) {
                val call = parent
                val slot =
                    call.resolve()?.let { called ->
                        context.evaluator
                            .computeArgumentMapping(call, called)
                            .entries
                            .firstOrNull { it.key.sourcePsi == child.sourcePsi }
                            ?.value
                            ?.name
                    }
                around += Around(call.methodName.orEmpty(), slot)
            }
            if (parent is ULambdaExpression || parent is UCallExpression) child = parent
            parent = parent.uastParent
        }
        return around
    }

    companion object {
        private const val DESIGN_SYSTEM = "com.zoonk.android.ui.components"
        private const val BAR_ACTION = "barAction("

        private val LAYOUTS = setOf("Box", "Column", "FlowRow", "LazyColumn", "Row", "item")

        /** A bar, what opens over a page, and what holds its own answer: a card, a field's box, a suggestion. */
        private val HOLDERS = setOf("BottomBar", "GateMessage", "GoalBox", "MaterialGoalBox")
        private val HOLDER_SUFFIXES = listOf("Actions", "ActionBar", "Card", "Composer", "Dialog", "Sheet")
        private val SLOTS = setOf("action", "actions", "bar", "bottomBar", "confirmButton", "footer", "lastActions")

        private const val MESSAGE =
            "A screen's main action goes in its bottom bar (`TaskActions` in the scaffold's `bottomBar`), with the other action " +
                "before it as `QuietAction` (zoonk-design's craft.md, R2)"

        val ISSUE: Issue =
            Issue.create(
                id = "MainActionInPage",
                briefDescription = "A screen's main action among the page's content",
                explanation =
                    "A screen's one main action is pinned at the bottom on every screen and platform, so it's where the thumb " +
                        "is and never scrolls away. A filled button that belongs to a part of the page, such as a field's " +
                        "own Save or a card's answer, carries `@Suppress(\"MainActionInPage\")` with why.",
                category = Category.CORRECTNESS,
                priority = 6,
                severity = Severity.ERROR,
                implementation = Implementation(MainActionInPageDetector::class.java, Scope.JAVA_FILE_SCOPE),
            )
    }
}
