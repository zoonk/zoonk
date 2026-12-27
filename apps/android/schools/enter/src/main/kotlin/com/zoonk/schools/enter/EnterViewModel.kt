package com.zoonk.schools.enter

import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.SavedStateHandleSaveableApi
import androidx.lifecycle.viewmodel.compose.saveable
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.schools.api.models.FindClassOutput
import com.zoonk.schools.api.models.FindClassOutputNumbersInner
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.data.FamilyProof
import com.zoonk.schools.data.NewSession
import com.zoonk.schools.data.SchoolSessionState
import com.zoonk.schools.data.SchoolSessions
import com.zoonk.schools.data.StudentAnswer
import com.zoonk.schools.data.StudentEmail
import com.zoonk.schools.data.WaysIn
import com.zoonk.schools.data.isTooManyTries
import com.zoonk.schools.data.nameInRefusal
import com.zoonk.schools.data.reason
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * The way in for the three: a grown-up, a student and a family. One request at a time, and leaving a step drops what it asked, so
 * a late answer never moves somebody who went back.
 */
@OptIn(SavedStateHandleSaveableApi::class)
class EnterViewModel(
    private val waysIn: WaysIn,
    private val sessions: SchoolSessions,
    start: EnterStep?,
    handle: SavedStateHandle,
) : ViewModel() {
    private val known get() = sessions.state.value.classCodes

    var step: EnterStep by handle.saveable(stateSaver = EnterStep.Saver) { mutableStateOf(start ?: firstStep) }
        private set

    val email = handle.saveable(key = "email", saver = TextFieldState.Saver) { TextFieldState() }

    /** The phone or email a family's school has. */
    val address = handle.saveable(key = "address", saver = TextFieldState.Saver) { TextFieldState() }

    /** What an older student's school has for them. Never a grown-up's box, whose email is another account's. */
    val studentEmail = handle.saveable(key = "studentEmail", saver = TextFieldState.Saver) { TextFieldState() }

    /** Until the school's side says a phone can get a code, a family is asked for their email alone. */
    var takesPhones by handle.saveable { mutableStateOf(false) }
        private set

    /** The boxes of whichever code this step asks for, emptied with each try. */
    val code = TextFieldState()

    /** A child's pictures so far, in memory only, where turning the tablet halfway doesn't lose them. */
    private val tapped = mutableStateListOf<String>()
    val tappedCount get() = tapped.size

    var problem by mutableStateOf<EnterProblem?>(null)
        private set
    var isBusy by mutableStateOf(false)
        private set

    /** The classes that share this device, the one shown first. Null while they load. */
    var classes by mutableStateOf<List<FindClassOutput>?>(null)
        private set
    var classesFailed by mutableStateOf(false)
        private set

    /** What a child tapped or typed, or the card they showed, held in memory while they say whose device it is. */
    private var given: ((isShared: Boolean?) -> Unit)? = null

    /** The same for a right code that opens more than one school. */
    private var picking: ((schoolId: String) -> Unit)? = null
    private var asking: Job? = null

    /** Everybody a student's session would end on this phone, by name. */
    val peopleHere: List<String>
        get() =
            (sessions.state.value as? SchoolSessionState.SignedIn)
                ?.here
                ?.people
                ?.map { it.who.name.orEmpty() }
                .orEmpty()

    /** The grown-up whose session a family's link met on this phone. */
    val adultHere: String?
        get() =
            (sessions.state.value as? SchoolSessionState.SignedIn)
                ?.person
                ?.who
                ?.takeIf { it.kind == WhoAmIOutput.Kind.ADULT }
                ?.name

    /** A family's code is right, and somebody is signed in here with an account of their own. */
    var accountHere by mutableStateOf<AccountHere?>(null)
        private set

    init {
        if (step.needsClasses) loadClasses()
        sendCard()
        readFamilyDoor()
    }

    /** Read on the way there, so the question doesn't change under somebody who is answering it. */
    private fun readFamilyDoor() {
        viewModelScope.launch {
            try {
                takesPhones = waysIn.takesPhones()
            } catch (_: ApiException) {
                // An email always works.
            }
        }
    }

    private val EnterStep.needsClasses
        get() = this is EnterStep.Number || this is EnterStep.Pictures || this is EnterStep.CardCode

    /** A device a class shares opens on its numbers, never on a grown-up's email. */
    private val firstStep: EnterStep get() = if (known.isEmpty()) EnterStep.Email else EnterStep.Number

    fun go(next: EnterStep) {
        // A child who went back may have handed the tablet on: what they asked for signs nobody in.
        asking?.cancel()
        asking = null
        isBusy = false
        problem = null
        accountHere = null
        code.clearText()
        tapped.clear()
        if (next !is EnterStep.Device) given = null
        if (next !is EnterStep.PickSchool) picking = null
        step = next
        if (next.needsClasses && classes == null) loadClasses()
        sendCard()
    }

    /** Null on a first step, where the system's back leaves the app. */
    val backTo: EnterStep?
        get() =
            when (val now = step) {
                EnterStep.Email -> if (known.isEmpty()) null else EnterStep.Number
                is EnterStep.EmailCode -> EnterStep.Email
                EnterStep.ClassCode -> if (known.isEmpty() && classes.isNullOrEmpty()) EnterStep.Email else EnterStep.Number
                EnterStep.Number -> if (known.isEmpty()) EnterStep.ClassCode else null
                is EnterStep.Pictures, is EnterStep.CardCode -> EnterStep.Number
                EnterStep.Camera, is EnterStep.Card -> studentStart
                EnterStep.StudentAddress -> EnterStep.ClassCode
                is EnterStep.StudentCode, is EnterStep.PickSchool -> EnterStep.StudentAddress
                EnterStep.Device -> studentStart
                is EnterStep.AskTeacher -> if (now.schoolLeft) EnterStep.ClassCode else studentStart
                EnterStep.FamilyAddress -> EnterStep.Email
                is EnterStep.Family -> now.before
            }

    private val EnterStep.Family.before: EnterStep
        get() =
            when {
                proof is FamilyProof.Address -> EnterStep.FamilyAddress
                sentTo == null -> EnterStep.Email
                else -> EnterStep.Family(proof)
            }

    val studentStart: EnterStep get() = if (known.isEmpty() && classes.isNullOrEmpty()) EnterStep.ClassCode else EnterStep.Number

    /** The words under a code go as soon as the next one is begun. */
    fun typed() {
        if (code.text.isNotEmpty()) problem = null
    }

    // A grown-up.

    fun sendEmailCode() {
        val address =
            email.text
                .toString()
                .trim()
                .lowercase()
        if (!isEmailLike(address)) {
            problem = EnterProblem.InvalidEmail
            return
        }
        ask {
            waysIn.emailCode(address)
            go(EnterStep.EmailCode(address))
        }
    }

    fun sendEmailCodeAgain() {
        val now = step as? EnterStep.EmailCode ?: return
        ask { waysIn.emailCode(now.email) }
    }

    fun checkEmailCode(typed: String) {
        val now = step as? EnterStep.EmailCode ?: return
        code.clearText()
        enter { waysIn.account(now.email, typed) }
    }

    // A student.

    fun loadClasses() {
        classesFailed = false
        viewModelScope.launch {
            var left = 0
            val found =
                known.mapNotNull { one ->
                    try {
                        waysIn.findClass(one)
                    } catch (e: ApiException) {
                        // A code the school changed opens nothing, and the class on the board has the new one.
                        if (e.reason == SCHOOL_LEFT) left++
                        if (e.error != ApiError.NotFound && e.reason != SCHOOL_LEFT) classesFailed = true
                        null
                    }
                }
            if (found.isNotEmpty()) classesFailed = false
            if (classesFailed) return@launch
            classes = found
            if (found.isEmpty() && step.needsClasses) go(if (left > 0) EnterStep.AskTeacher(schoolLeft = true) else EnterStep.ClassCode)
        }
    }

    fun findClass(typed: String) {
        code.clearText()
        ask(onRefused = { if (it.reason == SCHOOL_LEFT) go(EnterStep.AskTeacher(schoolLeft = true)).let { true } else false }) {
            val found = waysIn.findClass(typed)
            classes = listOf(found) + classes.orEmpty().filter { it.code != found.code }
            go(EnterStep.Number)
        }
    }

    fun pickClass(one: FindClassOutput) {
        classes = listOf(one) + classes.orEmpty().filter { it.code != one.code }
    }

    fun pickNumber(picked: FindClassOutputNumbersInner) {
        go(
            if (picked.way ==
                FindClassOutputNumbersInner.Way.PICTURES
            ) {
                EnterStep.Pictures(picked.number)
            } else {
                EnterStep.CardCode(picked.number)
            },
        )
    }

    fun tapPicture(name: String) {
        if (isBusy) return
        problem = null
        tapped += name
        if (tapped.size == PICTURES_TO_TAP) {
            val all = tapped.joinToString(" ")
            tapped.clear()
            give(all)
        }
    }

    /** [what] is the pictures by name, in the order they were tapped, or the code on a card. */
    fun give(what: String) {
        val number =
            when (val now = step) {
                is EnterStep.Pictures -> now.number
                is EnterStep.CardCode -> now.number
                else -> return
            }
        val group = classes?.firstOrNull() ?: return
        code.clearText()
        send { isShared -> waysIn.number(group.code, number, what, isShared ?: true.takeIf { group.code in known }) }
    }

    /** [Camera][EnterStep.Camera] read a square. Anything else than a card of ours keeps it looking. */
    fun read(square: String) {
        val card = SchoolLink.parse(square) as? SchoolLink.Card ?: return
        go(EnterStep.Card(card.link))
    }

    /**
     * A card is all a child needs, so it's sent as soon as it's read. Whoever is signed in here leaves first, and they say so
     * ([endEveryone]): any page can open a card's address, and none may change whose phone this is.
     */
    private fun sendCard() {
        val link = (step as? EnterStep.Card)?.link ?: return
        if (peopleHere.isNotEmpty()) return
        send { isShared -> waysIn.card(link, isShared) }
    }

    fun sayDevice(isShared: Boolean) {
        given?.invoke(isShared)
    }

    private fun send(try_: suspend (isShared: Boolean?) -> NewSession) {
        val attempt = { isShared: Boolean? ->
            enter(
                onRefused = { refusal ->
                    when {
                        refusal.reason == "askDevice" -> {
                            step = EnterStep.Device
                            true
                        }

                        refusal.reason == "stopped" || refusal.error == ApiError.NotFound -> {
                            go(EnterStep.AskTeacher(schoolLeft = false))
                            true
                        }

                        refusal.reason == SCHOOL_LEFT -> {
                            go(EnterStep.AskTeacher(schoolLeft = true))
                            true
                        }

                        else -> {
                            false
                        }
                    }
                },
            ) { try_(isShared) }
        }
        given = attempt
        attempt(null)
    }

    /** The answer is the same for an email no school has, so the next step says "if". */
    fun sendStudentCode() {
        val typed = studentEmail.text.toString().trim()
        if (typed.isEmpty()) return
        ask {
            val email = StudentEmail(typed)
            waysIn.studentCode(email)
            go(EnterStep.StudentCode(email))
        }
    }

    fun sendStudentCodeAgain() {
        val now = step as? EnterStep.StudentCode ?: return
        ask { waysIn.studentCode(now.email) }
    }

    fun checkStudentCode(typed: String) {
        val now = step as? EnterStep.StudentCode ?: return
        code.clearText()
        // A tablet classes share doesn't ask whose it is.
        passStudent(now.email, typed, isShared = true.takeIf { known.isNotEmpty() }, schoolId = null)
    }

    /** The app was reclaimed since the code was right, so it's asked for again. */
    fun pickSchool(id: String) {
        picking?.invoke(id) ?: go(EnterStep.StudentAddress)
    }

    /** Each question a right code leads to sends that same code again with its answer. */
    private fun passStudent(
        email: StudentEmail,
        typed: String,
        isShared: Boolean?,
        schoolId: String?,
    ) {
        ask(
            onRefused = {
                val isAsked = it.reason == "askDevice"
                if (isAsked) {
                    given = { shared -> passStudent(email, typed, shared, schoolId) }
                    step = EnterStep.Device
                } else if (step !is EnterStep.StudentCode && it.problem() == EnterProblem.Gone) {
                    go(EnterStep.StudentCode(email))
                }
                isAsked
            },
        ) {
            when (val answer = waysIn.student(email, typed, isShared, schoolId)) {
                is StudentAnswer.In -> {
                    sessions.open(answer.session)
                    onEntered()
                }

                is StudentAnswer.PickSchool -> {
                    picking = { picked -> passStudent(email, typed, isShared, picked) }
                    step = EnterStep.PickSchool(email, answer.schools)
                }
            }
        }
    }

    // A family.

    /** The answer is the same for an address no school has, so the next step says "if". */
    fun sendCodeToAddress() {
        val typed = address.text.toString().trim()
        if (typed.isEmpty()) return
        ask {
            val proof = FamilyProof.Address(typed)
            waysIn.familyCode(proof)
            go(EnterStep.Family(proof, sentTo = typed))
        }
    }

    fun sendFamilyCode() {
        val now = step as? EnterStep.Family ?: return
        ask { step = now.copy(sentTo = waysIn.familyCode(now.proof) ?: now.sentTo) }
    }

    fun checkFamilyCode(typed: String) {
        code.clearText()
        passFamily(typed, joins = false)
    }

    /** The account signed in here is theirs, so the children go to it. */
    fun joinAccount() {
        passFamily(accountHere?.code ?: return, joins = true)
    }

    /** Somebody else's account, or one the school has as another person: it leaves, and the family gets a session of its own. */
    fun openWithoutAccount() {
        val typed = accountHere?.code ?: return
        sessions.signOut()
        passFamily(typed, joins = false)
    }

    private fun passFamily(
        typed: String,
        joins: Boolean,
    ) {
        val now = step as? EnterStep.Family ?: return
        val account = sessions.current.takeIf { adultHere != null }
        ask(
            onRefused = {
                val isOther = it.reason == "otherPerson"
                accountHere =
                    if (isOther || it.reason == "adultSignedIn") {
                        AccountHere(typed, it.nameInRefusal ?: adultHere.orEmpty(), isOther)
                    } else {
                        null
                    }
                accountHere != null
            },
        ) {
            val started = waysIn.family(now.proof, typed, account, joins)
            if (started == null) sessions.reread() else sessions.open(started)
            onEntered()
        }
    }

    /** Whoever is here leaves so a student can come in. */
    fun endEveryone() {
        sessions.endEveryone()
        sendCard()
    }

    /** Whether the way in is over, which the app acts on once ([taken]). */
    var isIn by mutableStateOf(false)
        private set

    fun taken() {
        isIn = false
    }

    private fun onEntered() {
        isIn = true
    }

    private fun enter(
        onRefused: (ApiException) -> Boolean = { false },
        start: suspend () -> NewSession,
    ) = ask(onRefused) {
        sessions.open(start())
        onEntered()
    }

    /** [onRefused] says whether it took a refusal somewhere, which this then doesn't show. */
    private fun ask(
        onRefused: (ApiException) -> Boolean = { false },
        request: suspend () -> Unit,
    ) {
        if (isBusy) return
        isBusy = true
        problem = null
        asking =
            viewModelScope.launch {
                try {
                    request()
                } catch (e: ApiException) {
                    // Someone who went back meanwhile reads nothing about it.
                    ensureActive()
                    if (!onRefused(e)) problem = e.problem()
                }
                if (isActive) isBusy = false
            }
    }

    private fun ApiException.problem(): EnterProblem =
        when {
            isTooManyTries -> EnterProblem.TooMany
            reason == "wrong" -> EnterProblem.Wrong
            reason == "gone" -> EnterProblem.Gone
            reason == "unreadable" -> EnterProblem.Unreadable
            reason == "cantReach" -> EnterProblem.CantReach
            code == "DISPOSABLE_EMAIL_NOT_ALLOWED" -> EnterProblem.DisposableEmail
            code == "VALIDATION_ERROR" && step is EnterStep.Email -> EnterProblem.InvalidEmail
            code == "EMAIL_SIGN_IN_CODE_INVALID" -> EnterProblem.Wrong
            code == "EMAIL_SIGN_IN_CODE_EXPIRED" || code == "EMAIL_SIGN_IN_CODE_LOCKED" -> EnterProblem.Gone
            status == TOO_MANY_REQUESTS -> EnterProblem.SlowDown
            error == ApiError.NotFound -> if (step is EnterStep.Family) EnterProblem.LinkGone else EnterProblem.Wrong
            else -> EnterProblem.Failed
        }

    private companion object {
        const val SCHOOL_LEFT = "schoolLeft"
        const val TOO_MANY_REQUESTS = 429
    }
}

/** A light check: the server has the last word. */
private fun isEmailLike(email: String): Boolean {
    val parts = email.split("@")
    return parts.size == 2 && parts[0].isNotEmpty() && '.' in parts[1] && email.none(Char::isWhitespace)
}
