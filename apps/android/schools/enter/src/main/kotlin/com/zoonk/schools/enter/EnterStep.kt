package com.zoonk.schools.enter

import androidx.compose.runtime.saveable.Saver
import com.zoonk.schools.data.FamilyProof
import com.zoonk.schools.data.StudentEmail
import com.zoonk.schools.data.StudentsSchool
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** Where somebody is on their way in. It survives a reclaimed process, and nothing they typed or tapped is in it. */
@Serializable
sealed interface EnterStep {
    /** A grown-up's email, and the ways that aren't a grown-up's. */
    @Serializable
    data object Email : EnterStep

    @Serializable
    data class EmailCode(
        val email: String,
    ) : EnterStep

    @Serializable
    data object ClassCode : EnterStep

    /** The class as numbers. */
    @Serializable
    data object Number : EnterStep

    @Serializable
    data class Pictures(
        val number: Long,
    ) : EnterStep

    @Serializable
    data class CardCode(
        val number: Long,
    ) : EnterStep

    /** The camera, until a card is in front of it. */
    @Serializable
    data object Camera : EnterStep

    /** A card's square was read, by this camera or the phone's own. */
    @Serializable
    data class Card(
        val link: String,
    ) : EnterStep

    /** An older student's own email, which their school wrote for them. */
    @Serializable
    data object StudentAddress : EnterStep

    @Serializable
    data class StudentCode(
        val email: StudentEmail,
    ) : EnterStep

    /** Their code was right at more than one. */
    @Serializable
    data class PickSchool(
        val email: StudentEmail,
        val schools: List<StudentsSchool>,
    ) : EnterStep

    /** What was right on a device nobody said whose it is. */
    @Serializable
    data object Device : EnterStep

    @Serializable
    data class AskTeacher(
        val schoolLeft: Boolean,
    ) : EnterStep

    /** The phone or email a family's school has, when no message is at hand. */
    @Serializable
    data object FamilyAddress : EnterStep

    /** A family's code. [sentTo] is null until one was asked for. */
    @Serializable
    data class Family(
        val proof: FamilyProof,
        val sentTo: String? = null,
    ) : EnterStep

    companion object {
        val Saver: Saver<EnterStep, String> =
            Saver(save = { Json.encodeToString(serializer(), it) }, restore = { Json.decodeFromString(serializer(), it) })
    }
}

/** What opened the app from outside: the part of the address after its `#`, which no server ever saw. */
@Serializable
sealed interface SchoolLink {
    val link: String

    @Serializable
    data class Card(
        override val link: String,
    ) : SchoolLink

    @Serializable
    data class Family(
        override val link: String,
    ) : SchoolLink

    companion object {
        private val address = Regex("^https?://[^/?#]+(?:/[a-z]{2})?/(card|m)/?(?:\\?[^#]*)?#(.+)$")

        /** Null for any other address, a card's square printed by somebody else included. */
        fun parse(url: String): SchoolLink? {
            val (page, link) = address.matchEntire(url)?.destructured ?: return null
            return if (page == "card") Card(link) else Family(link)
        }
    }
}

/** Who is signed in on a phone where a family typed the right [code], which then goes again with their answer. */
class AccountHere(
    val code: String,
    val name: String,
    /** The school already has this account as somebody else, so it can't have these children too. */
    val isOther: Boolean,
)

/** Why someone isn't in yet, said where they are. */
enum class EnterProblem { Wrong, Gone, TooMany, LinkGone, Unreadable, CantReach, Failed, InvalidEmail, DisposableEmail, SlowDown }
