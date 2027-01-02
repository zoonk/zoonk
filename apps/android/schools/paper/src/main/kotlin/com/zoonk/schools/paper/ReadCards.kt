package com.zoonk.schools.paper

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2

/** The letter on each edge of a card, clockwise from the top. The one that's up is the answer. */
enum class CardAnswer { A, B, C, D }

class SeenCard(
    val number: Int,
    /** Null while the card is on its way from one side to the next. */
    val answer: CardAnswer?,
    /** Clockwise around the mark in the picture, from the top left as it's held. */
    val corners: List<Point>,
    /** From 0 to 1: how far this reading is from any other card or side. */
    val sureness: Double,
)

private val CARD_BOOK by lazy { PatternBook(CARD_PATTERNS) }

/** 35 degrees, so the ten around a corner answer nothing. */
private const val MAX_TILT = 35 / 90.0

/** Every card in one camera frame. The frame's top must be the room's top. */
fun readCards(frame: GrayImage): List<SeenCard> =
    findMarks(CARD_BOOK, frame).map { mark ->
        val turns = turnOf(mark.corners)
        val nearest = Math.round(turns).toInt()
        val up = (nearest + 4) % 4
        SeenCard(
            number = mark.index + 1,
            answer = CardAnswer.entries[(4 - up) % 4].takeIf { abs(turns - nearest) <= MAX_TILT },
            corners = List(4) { mark.corners[(it + 4 - up) % 4] },
            sureness = mark.sureness,
        )
    }

/** How far the card is turned clockwise from A, in quarter turns from -2 to 2. */
private fun turnOf(corners: List<Point>): Double {
    val (topLeft, topRight, bottomRight, bottomLeft) = corners
    val x = topLeft.x + topRight.x - bottomLeft.x - bottomRight.x
    val y = topLeft.y + topRight.y - bottomLeft.y - bottomRight.y
    return atan2(x, -y) / (PI / 2)
}

class Sighting(
    val answer: CardAnswer,
    val atMillis: Long,
)

class TrackedCard(
    val number: Int,
    /** Null until it's steady. It stays through a turn or a hidden card, until another is steady. */
    val answer: CardAnswer?,
    val sightings: List<Sighting>,
)

private const val WINDOW_MS = 1500
private const val STEADY_SIGHTINGS = 3

/**
 * Adds one frame to what's known. An answer counts after three frames agree and none in the last second and a half says otherwise, so a
 * card on its way past B never answers B.
 */
fun trackCards(
    tracked: List<TrackedCard>,
    cards: List<SeenCard>,
    atMillis: Long,
): List<TrackedCard> =
    (tracked.map { it.number } + cards.map { it.number }).distinct().map { number ->
        val before = tracked.firstOrNull { it.number == number }
        // Two cards with one number and different answers say nothing.
        val seen =
            cards
                .filter { it.number == number }
                .map { it.answer }
                .distinct()
                .singleOrNull()
        val recent = before?.sightings.orEmpty().filter { atMillis - it.atMillis <= WINDOW_MS }
        val sightings = recent + listOfNotNull(seen?.let { Sighting(it, atMillis) })
        val steady =
            sightings
                .map { it.answer }
                .takeIf { it.size >= STEADY_SIGHTINGS }
                ?.distinct()
                ?.singleOrNull()
        TrackedCard(number, steady ?: before?.answer, sightings)
    }
