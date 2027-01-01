package com.zoonk.android.ui.richtext

/**
 * A CommonMark fenced code block (main's `@zoonk/utils/code-fence`), written with backticks or
 * tildes and closed by a line of the same character at least as long. A backtick fence's info
 * string can't hold a backtick, so "```x```" stays inline code. `end` is the line after the closing
 * fence; a fence that never closes runs to the text's end.
 */
data class CodeFence(
    val code: String,
    val language: String?,
    val start: Int,
    val end: Int,
    val closed: Boolean,
    /** The lines that matter, from 1, written `{4,7-9}` after the language. */
    val marked: List<IntRange> = emptyList(),
    /** The file the code is in, written `title="src/app.ts"` after the language. */
    val title: String? = null,
)

private val OPENING_FENCE = Regex("( {0,3})(`{3,}(?=[^`]*$)|~{3,})(.*)")
private val CLOSING_FENCE = Regex(" {0,3}(`{3,}|~{3,}) *")
private val LANGUAGE = Regex("^[^\\s\\{=]+(?=[\\s\\{]|$)")
private val TITLE = Regex("\\b(?:filename|title)=(?:\"([^\"]*)\"|'([^']*)')")
private val MARKED_LINES = Regex("\\{([0-9\\s,-]+)\\}")
private val LINE_RANGE = Regex("([0-9]{1,5})(?:-([0-9]{1,5}))?")

internal fun readLanguage(info: String): String? = LANGUAGE.find(info.trim())?.value?.lowercase()

private fun readTitle(info: String): String? =
    TITLE
        .find(info)
        ?.let { it.groups[1] ?: it.groups[2] }
        ?.value
        ?.trim()
        ?.ifEmpty { null }

private fun readMarkedLines(info: String): List<IntRange> =
    MARKED_LINES.find(info)?.groupValues?.get(1)?.split(",").orEmpty().mapNotNull { written ->
        LINE_RANGE.matchEntire(written.trim())?.let { range ->
            val (from, to) = range.destructured
            from.toInt()..to.ifEmpty { from }.toInt()
        }
    }

fun readCodeFence(
    lines: List<String>,
    index: Int,
): CodeFence? {
    val opening = OPENING_FENCE.matchEntire(lines.getOrNull(index) ?: return null) ?: return null
    val indent = opening.groupValues[1].length
    val fence = opening.groupValues[2]
    // A fence is one character repeated, so a closing one as long or longer starts with the opening one.
    val close =
        (index + 1 until lines.size).firstOrNull { at ->
            CLOSING_FENCE
                .matchEntire(lines[at])
                ?.groupValues
                ?.get(1)
                ?.startsWith(fence) == true
        }

    return CodeFence(
        code =
            lines.subList(index + 1, close ?: lines.size).joinToString("\n") { line ->
                line.drop(minOf(indent, line.takeWhile { it == ' ' }.length))
            },
        language = readLanguage(opening.groupValues[3]),
        start = index,
        end = close?.plus(1) ?: lines.size,
        closed = close != null,
        marked = readMarkedLines(opening.groupValues[3]),
        title = readTitle(opening.groupValues[3]),
    )
}

private val LINE_END = Regex("\\r?\\n")

/** Code's lines on one line, each without its indentation, as main's one-line code reads it. */
fun oneLineCode(code: String): String =
    code
        .split("\n")
        .map { it.trim() }
        .filter { it.isNotEmpty() }
        .joinToString(" ")

fun readWholeCodeFence(text: String): CodeFence? {
    val lines = text.trim().split(LINE_END)
    return readCodeFence(lines, 0)?.takeIf { it.closed && it.end == lines.size }
}

fun findCodeFences(lines: List<String>): List<CodeFence> {
    val found = mutableListOf<CodeFence>()
    var index = 0

    while (index < lines.size) {
        val fence = readCodeFence(lines, index)
        if (fence == null) {
            index++
        } else {
            found += fence
            index = fence.end
        }
    }

    return found
}

/** Every line a fence covers, its fences included: the players show them as code and parse nothing in them. */
fun findCodeFenceLines(lines: List<String>): Set<Int> = findCodeFences(lines).flatMapTo(mutableSetOf()) { it.start until it.end }
