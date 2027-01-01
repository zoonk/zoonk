package com.zoonk.schools.ui

private val separator = Regex("""[\s\p{Pd}/,()|:]+""")
private val wholeName = Regex("""\p{N}{1,2}\p{Lu}|\p{Lu}\p{N}{1,3}""")
private val ending = Regex("""\p{N}{1,2}\p{Ll}""")
private val lowerCase = Regex("""\p{Ll}+""")
private val hour = Regex("block|hour|period", RegexOption.IGNORE_CASE)
private val digit = Regex("""\p{N}""")
private val number = Regex("""\p{N}+""")

private fun String.lengthInLetters() = codePointCount(0, length)

private fun String.cut(count: Int) = take(offsetByCodePoints(0, count.coerceAtMost(lengthInLetters())))

private fun String.shortened() = if (digit.containsMatchIn(this)) this else cut(1).uppercase()

fun classMark(name: String): String {
    val joined = name.filterNot { it.isWhitespace() }
    if (joined.lengthInLetters() <= 4) return joined
    val words = name.split(separator).filter { it.isNotEmpty() }
    words.firstOrNull { wholeName.matches(it) }?.let { return it }
    words.lastOrNull()?.takeIf { ending.matches(it) }?.let { return it }
    val period = words.indexOfFirst { hour.matches(it) }
    if (period >= 0 && number.matches(words.getOrNull(period + 1).orEmpty())) {
        return words[period].shortened() + words[period + 1]
    }
    val telling = words.filterNot { lowerCase.matches(it) }.ifEmpty { words }
    val first = telling.firstOrNull() ?: return ""
    if (telling.size == 1 && !digit.containsMatchIn(first)) {
        return first.shortened() + first.cut(2).removePrefix(first.cut(1))
    }
    val parts = telling.map { it.shortened() }
    val ranked =
        parts.indices.sortedBy {
            when {
                digit.containsMatchIn(parts[it]) -> 0
                it == parts.lastIndex -> 1
                it == 0 -> 2
                else -> 3
            }
        }
    var room = 4
    val kept =
        ranked.filter {
            val length = parts[it].lengthInLetters()
            (length <= room).also { fits -> if (fits) room -= length }
        }
    return kept.sorted().joinToString("") { parts[it] }.ifEmpty { parts.first().cut(4) }
}
