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

class InlineContentAlternateTextDetector :
    Detector(),
    SourceCodeScanner {
    override fun getApplicableMethodNames(): List<String> = listOf("appendInlineContent")

    override fun visitMethodCall(
        context: JavaContext,
        node: UCallExpression,
        method: PsiMethod,
    ) {
        if (!method.containingClass
                ?.qualifiedName
                .orEmpty()
                .startsWith("androidx.compose.foundation.text.")
        ) {
            return
        }
        val named =
            context.evaluator
                .computeArgumentMapping(node, method)
                .values
                .map { it.name }
        if ("alternateText" in named) return

        context.report(
            ISSUE,
            node,
            context.getNameLocation(node),
            "Pass `alternateText`: the words TalkBack reads for this mark, or `\" \"` when the text around it already says them",
        )
    }

    companion object {
        val ISSUE: Issue =
            Issue.create(
                id = "InlineContentAlternateText",
                briefDescription = "Inline mark read aloud as an unknown character",
                explanation =
                    "`appendInlineContent` puts `alternateText` in the text TalkBack reads, and its default is the " +
                        "replacement character `\\uFFFD`, so a row reads \"Fix 3 mistakes \\uFFFD\". Give the mark its " +
                        "words, or a space when its meaning is already said elsewhere (a state description).",
                category = Category.A11Y,
                priority = 6,
                severity = Severity.ERROR,
                implementation = Implementation(InlineContentAlternateTextDetector::class.java, Scope.JAVA_FILE_SCOPE),
            )
    }
}
