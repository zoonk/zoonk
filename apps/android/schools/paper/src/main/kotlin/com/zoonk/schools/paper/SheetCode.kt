package com.zoonk.schools.paper

/** What a printed sheet says about itself. None of it names a student. */
data class SheetCode(
    val test: Long,
    val student: Int,
    val version: Int,
    val page: Int,
    val paper: Paper,
)

private const val DATA = 11
private const val CHECKED = DATA + 2
private const val REPAIR = 8
private const val LENGTH = CHECKED + REPAIR
private const val MAX_REPAIRS = REPAIR / 2

/** The code's cells row by row, true for ink. Up to 4 of its 21 bytes can be hidden or stained. */
internal fun decodeSheetCode(cells: BooleanArray): SheetCode? {
    val received =
        IntArray(LENGTH) { byte ->
            var value = 0
            for (at in byte * 8 until byte * 8 + 8) value = value * 2 + if (cells[at] != isFlipped(at)) 1 else 0
            value
        }
    val whole = repair(received) ?: return null
    val check = checksum(whole)
    if (check != whole[DATA] * 256 + whole[DATA + 1]) return null
    val last = whole[10]
    return SheetCode(
        test = whole.numberIn(0 until 6),
        student = whole.numberIn(6 until 9).toInt(),
        version = whole[9],
        page = last shr 1,
        paper = if (last % 2 == 1) Paper.Letter else Paper.A4,
    )
}

/** Breaks up runs of zeros, so the code never has a large empty or solid part. */
private fun isFlipped(at: Int) = (at % CODE_COLUMNS + at / CODE_COLUMNS) % 2 == 0

private fun IntArray.numberIn(bytes: IntRange) = bytes.fold(0L) { value, at -> value * 256 + this[at] }

/** CRC-16/CCITT over the data. */
private fun checksum(whole: IntArray): Int {
    var sum = 0xffff
    for (at in 0 until DATA) {
        sum = sum xor (whole[at] shl 8)
        repeat(8) { sum = ((sum shl 1) xor (if (sum and 0x8000 == 0) 0 else 0x1021)) and 0xffff }
    }
    return sum
}

/** Reed-Solomon over bytes, with the field QR codes use. */
private object Field {
    val exponents = IntArray(512)
    val logarithms = IntArray(256)

    init {
        var value = 1
        for (i in 0 until 255) {
            exponents[i] = value
            exponents[i + 255] = value
            logarithms[value] = i
            value = if (value and 128 != 0) (value shl 1) xor 285 else value shl 1
        }
    }

    fun multiply(
        a: Int,
        b: Int,
    ) = if (a == 0 || b == 0) 0 else exponents[logarithms[a] + logarithms[b]]

    fun inverse(a: Int) = exponents[255 - logarithms[a]]

    /** Highest power first. */
    fun evaluate(
        polynomial: List<Int>,
        x: Int,
    ) = polynomial.fold(0) { value, term -> multiply(value, x) xor term }
}

/** Tries every way the bytes could be wrong in up to 4 places (Peterson, Gorenstein, Zierler). */
private fun repair(received: IntArray): IntArray? {
    val syndromes = List(REPAIR) { Field.evaluate(received.asList(), Field.exponents[it]) }
    if (syndromes.all { it == 0 }) return received
    for (count in MAX_REPAIRS downTo 1) {
        val locator = solve(List(count) { row -> syndromes.subList(row, row + count + 1) })
        if (locator != null) return repairAt(locator, received, syndromes)
    }
    return null
}

private fun repairAt(
    locator: List<Int>,
    received: IntArray,
    syndromes: List<Int>,
): IntArray? {
    // The locator's roots are the powers of the wrong places, counted from the last byte.
    val polynomial = listOf(1) + locator.reversed()
    val places = (0 until LENGTH).filter { Field.evaluate(polynomial, Field.exponents[it]) == 0 }
    if (places.size != locator.size) return null
    val sizes =
        solve(places.indices.map { row -> places.map { Field.exponents[it * row % 255] } + syndromes[row] }) ?: return null
    val whole = received.copyOf()
    places.forEachIndexed { i, power -> whole[LENGTH - 1 - power] = whole[LENGTH - 1 - power] xor sizes[i] }
    return whole.takeIf { (0 until REPAIR).all { i -> Field.evaluate(whole.asList(), Field.exponents[i]) == 0 } }
}

private fun solve(rows: List<List<Int>>): List<Int>? {
    val table = rows.toMutableList()
    for (column in table.indices) {
        val pivot = (column until table.size).firstOrNull { table[it][column] != 0 } ?: return null
        val scale = Field.inverse(table[pivot][column])
        val pivotRow = table[pivot].map { Field.multiply(it, scale) }
        table[pivot] = table[column]
        table[column] = pivotRow
        for (i in table.indices) {
            val factor = table[i][column]
            if (i != column && factor != 0) table[i] = table[i].mapIndexed { at, value -> value xor Field.multiply(pivotRow[at], factor) }
        }
    }
    return table.map { it.last() }
}
