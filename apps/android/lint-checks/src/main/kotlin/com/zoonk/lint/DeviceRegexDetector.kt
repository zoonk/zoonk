package com.zoonk.lint

import com.android.tools.lint.client.api.UElementHandler
import com.android.tools.lint.detector.api.Category
import com.android.tools.lint.detector.api.Detector
import com.android.tools.lint.detector.api.Implementation
import com.android.tools.lint.detector.api.Issue
import com.android.tools.lint.detector.api.JavaContext
import com.android.tools.lint.detector.api.Scope
import com.android.tools.lint.detector.api.Severity
import com.android.tools.lint.detector.api.SourceCodeScanner
import com.intellij.psi.util.PsiTreeUtil
import org.jetbrains.kotlin.psi.KtStringTemplateExpression
import org.jetbrains.uast.UElement
import org.jetbrains.uast.UFile

class DeviceRegexDetector :
    Detector(),
    SourceCodeScanner {
    override fun getApplicableUastTypes(): List<Class<out UElement>> = listOf(UFile::class.java)

    override fun createUastHandler(context: JavaContext): UElementHandler =
        object : UElementHandler() {
            // Every string, not only a `Regex(…)` argument: a pattern is often built from constants.
            override fun visitFile(node: UFile) {
                PsiTreeUtil
                    .collectElementsOfType(node.sourcePsi, KtStringTemplateExpression::class.java)
                    .filter { JVM_ONLY.containsMatchIn(it.text) }
                    .forEach {
                        context.report(
                            ISSUE,
                            it,
                            context.getLocation(it),
                            "Android's regex engine can reject this pattern and close the app: write `\\p{script=Han}` for a " +
                                "script and `SPACE_CHARS` for spaces",
                        )
                    }
            }
        }

    companion object {
        /** `\p{Is…}`, negated or with its backslash escaped, and the `U` flag. */
        private val JVM_ONLY = Regex("""\\[pP]\{Is|\(\?[a-z]*U""")

        val ISSUE: Issue =
            Issue.create(
                id = "DeviceRegex",
                briefDescription = "Regex the JVM accepts and a device rejects",
                explanation =
                    "Android 8 and 9 throw `PatternSyntaxException` on Java's `\\p{IsHan}` and `\\p{IsWhite_Space}`, and " +
                        "every version throws on `(?U)`. Unit tests run on the JVM, which accepts them, so the app " +
                        "closes only on a learner's phone. `\\p{script=Han}` works on both.",
                category = Category.CORRECTNESS,
                priority = 8,
                severity = Severity.ERROR,
                implementation = Implementation(DeviceRegexDetector::class.java, Scope.JAVA_FILE_SCOPE),
            )
    }
}
