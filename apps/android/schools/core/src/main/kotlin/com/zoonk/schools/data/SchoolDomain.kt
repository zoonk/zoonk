package com.zoonk.schools.data

import com.zoonk.android.data.CacheDomain

/** What a change at a school touches, so what was read of it before is asked for again. */
enum class SchoolDomain : CacheDomain {
    Attendance,
    Classes,
    Day,

    /** A family's children and what's kept about them. */
    Family,

    /** Talks, what's in each and what waits for an answer. */
    Messages,

    /** What a student was given and did: their day, their subjects and what's in them. */
    OwnWork,
    Students,
    Work,
}
