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
import com.intellij.psi.PsiElement
import com.intellij.psi.util.PsiTreeUtil
import org.jetbrains.kotlin.lexer.KtTokens
import org.jetbrains.kotlin.psi.KtBinaryExpression
import org.jetbrains.kotlin.psi.KtCallExpression
import org.jetbrains.kotlin.psi.KtClassOrObject
import org.jetbrains.kotlin.psi.KtFile
import org.jetbrains.kotlin.psi.KtFunction
import org.jetbrains.kotlin.psi.KtNameReferenceExpression
import org.jetbrains.kotlin.psi.KtNamedDeclaration
import org.jetbrains.kotlin.psi.KtNamedFunction
import org.jetbrains.kotlin.psi.KtProperty
import org.jetbrains.kotlin.psi.KtPropertyAccessor
import org.jetbrains.kotlin.psi.KtQualifiedExpression
import org.jetbrains.kotlin.psi.KtThisExpression
import org.jetbrains.uast.UElement
import org.jetbrains.uast.UFile

/** A property kept with `SavedStateHandle.saved` may only seed state while its class is built; a screen that reads it later never redraws. */
class UnwatchedSavedStateDetector :
    Detector(),
    SourceCodeScanner {
    override fun getApplicableUastTypes(): List<Class<out UElement>> = listOf(UFile::class.java)

    override fun createUastHandler(context: JavaContext): UElementHandler =
        object : UElementHandler() {
            override fun visitFile(node: UFile) {
                val file = node.sourcePsi as? KtFile ?: return
                if (file.importDirectives.none { it.importedFqName?.asString() == SAVED }) return
                PsiTreeUtil
                    .findChildrenOfType(file, KtProperty::class.java)
                    .filter { it.isSaved() && it.isReadAfterConstruction() }
                    .forEach { context.report(ISSUE, it, context.getNameLocation(it), MESSAGE) }
            }
        }

    private fun KtProperty.isSaved(): Boolean {
        val expression = delegate?.expression ?: return false
        val call = (expression as? KtQualifiedExpression)?.selectorExpression ?: expression
        return (call as? KtCallExpression)?.calleeExpression?.text == "saved"
    }

    private fun KtProperty.isReadAfterConstruction(): Boolean {
        val owner = PsiTreeUtil.getParentOfType(this, KtClassOrObject::class.java) ?: return false
        if (!hasModifier(KtTokens.PRIVATE_KEYWORD)) return true
        return PsiTreeUtil
            .findChildrenOfType(owner, KtNameReferenceExpression::class.java)
            .any { it.text == name && it.reads(owner) }
    }

    /** Whether this name reads [owner]'s property once [owner] is built, rather than writing it or naming something else. */
    private fun KtNameReferenceExpression.reads(owner: KtClassOrObject): Boolean {
        val parent = parent
        if (parent is KtCallExpression && parent.calleeExpression == this) return false
        val qualified = parent as? KtQualifiedExpression
        val isSelector = qualified?.selectorExpression == this
        if (isSelector && qualified.receiverExpression !is KtThisExpression) return false
        val whole: PsiElement = if (isSelector) qualified else this
        val assignment = whole.parent as? KtBinaryExpression
        if (assignment != null && assignment.operationToken == KtTokens.EQ && assignment.left == whole) return false

        val around = generateSequence<PsiElement>(this) { it.parent }.takeWhile { it != owner }.toList()
        val later = around.any { it is KtNamedFunction || it is KtPropertyAccessor }
        return later && (isSelector || around.none { it is KtFunction && it.declares(text) })
    }

    private fun KtFunction.declares(name: String): Boolean =
        PsiTreeUtil.findChildrenOfType(this, KtNamedDeclaration::class.java).any { it != this && it.name == name }

    companion object {
        private const val SAVED = "androidx.lifecycle.serialization.saved"
        private const val MESSAGE =
            "A screen reading this never redraws when it changes, since `saved` isn't Compose state: use " +
                "`by handle.saveable { mutableStateOf(…) }`, or keep it private and read it only to seed state"

        val ISSUE: Issue =
            Issue.create(
                id = "UnwatchedSavedState",
                briefDescription = "Saved state a screen reads but can't watch",
                explanation =
                    "`SavedStateHandle.saved` keeps a value through a reclaimed process, but Compose doesn't watch " +
                        "it: a screen that reads it, even through a getter, keeps showing the old value, so a sheet " +
                        "it opens never appears. A picture drawn from the value can't show the fault. Use `saveable` " +
                        "with `mutableStateOf`, or seed a `mutableStateOf` from a private `saved` property.",
                category = Category.CORRECTNESS,
                priority = 8,
                severity = Severity.ERROR,
                implementation = Implementation(UnwatchedSavedStateDetector::class.java, Scope.JAVA_FILE_SCOPE),
            )
    }
}
