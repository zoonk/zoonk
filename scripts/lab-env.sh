# Lab only: the values Vercel gives turbo's switches (none is a secret), and what turbo itself says about its caches.
env | grep -E '^TURBO_(CACHE|FORCE|REMOTE_ONLY|DOWNLOAD_LOCAL_ENABLED|RUN_SUMMARY)=' | sed 's/^/LAB value /' | sort
