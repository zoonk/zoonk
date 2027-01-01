package com.zoonk.android.ui.code

import com.zoonk.android.feature.activities.code.CodeLanguages

/** [isStart] for a line that starts a command, as opposed to going on with the one above or saying what it's for. */
data class CommandLine(
    val text: String,
    val isStart: Boolean,
)

private val SCRIPT_LINE =
    Regex("^#!|^\\s*(?:case|for|function|if|select|until|while)\\b|^\\s*[A-Za-z0-9_-]+\\s*\\(\\)\\s*(?:\\{|$)")
private val HEREDOC = Regex("(?<!<)<<-?\\s*[\"']?([A-Za-z0-9_]+)[\"']?")

private const val TERMINAL = "Bash"

private data class Open(
    val heredoc: String? = null,
    val quote: Char? = null,
) {
    val isOpen get() = heredoc != null || quote != null
}

/** The quote a line leaves open, starting inside [quote] or none. */
private fun findOpenQuote(
    line: String,
    quote: Char?,
): Char? {
    var open = quote
    var index = 0
    while (index < line.length) {
        val character = line[index]
        when {
            character == '\\' && open != '\'' -> index++
            open == null && (character == '"' || character == '\'') -> open = character
            character == open -> open = null
        }
        index++
    }
    return open
}

private fun readOpen(
    line: String,
    open: Open,
): Open {
    if (open.heredoc != null) return if (line.trim() == open.heredoc) Open() else open
    val quote = findOpenQuote(line, open.quote)
    return if (quote == null) Open(heredoc = HEREDOC.find(line)?.groupValues?.get(1)) else Open(quote = quote)
}

private fun readLines(code: String): List<CommandLine> {
    var open = Open()
    var goesOn = false

    return code.split("\n").map { text ->
        val isComment = text.trimStart().startsWith("#")
        val isStart = !goesOn && text.isNotBlank() && !isComment

        if (goesOn || !isComment) {
            open = readOpen(text, open)
            goesOn = open.isOpen || text.endsWith("\\")
        }

        CommandLine(text, isStart)
    }
}

/** What someone types in a terminal, line by line (main's `readCommands`). Null for a program, a shell's own included. */
fun readCommands(
    code: String,
    language: String?,
    title: String?,
    languages: CodeLanguages,
): List<CommandLine>? {
    val isTerminal = title == null && languages.find(language)?.name == TERMINAL
    return if (isTerminal && code.lines().none(SCRIPT_LINE::containsMatchIn)) readLines(code) else null
}
