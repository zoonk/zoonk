# As zoonk-api.pro: each request's and answer's serializer is found from its type at run time, which R8 can't follow.
-keep,allowobfuscation @kotlinx.serialization.Serializable class com.zoonk.schools.api.models.**
