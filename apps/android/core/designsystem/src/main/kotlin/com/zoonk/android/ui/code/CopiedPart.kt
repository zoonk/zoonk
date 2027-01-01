package com.zoonk.android.ui.code

/** Marked lines of a file with a button that copies only those. */
data class CopiedPart(
    val code: String,
    val from: Int,
)

private val OPENED_BY = mapOf(')' to '(', ']' to '[', '}' to '{')

/** Half of what a bracket opens breaks the file it's pasted in. */
private fun closesItself(tokens: List<CodeToken>): Boolean {
    val open = ArrayDeque<Char>()
    tokens.filter { it.kind != CodeTokenKind.Comment && it.kind != CodeTokenKind.String }.forEach { token ->
        token.text.forEach { mark ->
            if (mark in OPENED_BY.values) open.addLast(mark)
            if (mark in OPENED_BY && open.removeLastOrNull() != OPENED_BY[mark]) return false
        }
    }
    return open.isEmpty()
}

/**
 * The [marked] lines that are worth a button of their own (main's `listCopiedParts`). With everything marked, the file's own
 * button copies the same.
 */
internal fun listCopiedParts(
    lines: List<List<CodeToken>>,
    marked: List<IntRange>,
): List<CopiedPart> =
    marked
        .map { it to lines.drop(it.first - 1).take(it.count()) }
        .filter { (range, part) -> range.count() < lines.size && part.isNotEmpty() && closesItself(part.flatten()) }
        .map { (range, part) -> CopiedPart(part.joinToString("\n", transform = ::codeLineText), range.first) }
