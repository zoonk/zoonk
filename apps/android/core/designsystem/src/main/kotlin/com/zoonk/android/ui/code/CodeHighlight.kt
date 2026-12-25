package com.zoonk.android.ui.code

data class CodeToken(
    val kind: CodeTokenKind,
    val text: String,
    /** The part of the line the learner fills, which [CodeLineText] draws in its [CodeGapLook]. */
    val inGap: Boolean = false,
)

fun codeLineText(tokens: List<CodeToken>): String = tokens.joinToString("") { it.text }

/** A name after a dot is a property (`console.log`, `user.type`), never a keyword. */
private fun wordKind(
    code: String,
    index: Int,
    end: Int,
    language: CodeScanner,
): CodeTokenKind {
    if (code.getOrNull(index - 1) == '.') return CodeTokenKind.Plain
    val word = code.substring(index, end)
    val name = if (language.ignoreCase) word.lowercase() else word

    return when {
        name in language.keywords -> CodeTokenKind.Keyword
        name in language.builtins -> CodeTokenKind.Builtin
        else -> CodeTokenKind.Plain
    }
}

private fun RuleKind.tokenKind(): CodeTokenKind =
    when (this) {
        RuleKind.Comment -> CodeTokenKind.Comment
        RuleKind.Keyword -> CodeTokenKind.Keyword
        RuleKind.Number -> CodeTokenKind.Number
        RuleKind.String -> CodeTokenKind.String
        RuleKind.Word -> CodeTokenKind.Plain
    }

private class Run(
    val kind: CodeTokenKind,
    val start: Int,
    var end: Int,
)

/** Where the token at [index] ends, and its kind. */
private fun tokenAt(
    code: String,
    index: Int,
    language: CodeScanner,
): Pair<CodeTokenKind, Int> {
    Scan.space(code, index)?.let { return CodeTokenKind.Plain to it }

    for (rule in language.rules) {
        val end = rule.match(code, index)?.takeIf { it > index } ?: continue
        val kind = if (rule.kind == RuleKind.Word) wordKind(code, index, end, language) else rule.kind.tokenKind()
        return kind to end
    }

    return CodeTokenKind.Plain to index + 1
}

/** Adjacent tokens of one kind merge, so a line has as few runs as its colors need. */
private fun tokenize(
    code: String,
    language: CodeScanner,
): List<Run> {
    val runs = mutableListOf<Run>()
    var index = 0

    while (index < code.length) {
        val (kind, end) = tokenAt(code, index, language)
        val last = runs.lastOrNull()
        if (last?.kind == kind) last.end = end else runs += Run(kind, index, end)
        index = end
    }

    return runs
}

/**
 * The program's lines, each as its colored runs, with every character kept as written (main's
 * `highlightCode`). It scans tokens without parsing the language, which is enough for the short
 * programs lessons show; a comment or string that spans lines colors each of them. A listing takes
 * its [scanner] from [rememberCodeScanner].
 */
fun highlightCode(
    code: String,
    scanner: CodeScanner,
): List<List<CodeToken>> {
    val lines = mutableListOf(mutableListOf<CodeToken>())

    tokenize(code, scanner).forEach { run ->
        var start = run.start
        for (index in run.start until run.end) {
            if (code[index] != '\n') continue
            if (index > start) lines.last() += CodeToken(run.kind, code.substring(start, index))
            lines += mutableListOf<CodeToken>()
            start = index + 1
        }
        if (run.end > start) lines.last() += CodeToken(run.kind, code.substring(start, run.end))
    }

    return lines
}
