package com.zoonk.schools.ui

private const val MOST_NAMED = 3

/** "4B, 7A, 8C +2": the first few, and how many more there are. */
fun nameSome(names: List<String>): String {
    val more = names.size - MOST_NAMED
    return names.take(MOST_NAMED).joinToString() + if (more > 0) " +$more" else ""
}
