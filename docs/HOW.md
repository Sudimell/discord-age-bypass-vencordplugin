# how it works

> historical notes: the method described below was patched and is no longer included in the plugin. the current plugin only shows a notice and checks for updates.

upstream had two files: one rewrote ws packets, one rewrote headers. in vencord both are patches

**1. find where user data lands**

pulled discord's js chunks, grepped `nsfwAllowed` / `nsfw_allowed` / `ageVerificationStatus`

found the `User` constructor. ready and user_update both build a `User` from raw snake_case there, map to camel, store it

**2. enum**

same chunk has the order:

`1 unverified, 2 verified teen, 3 verified adult, 4 inferred adult, 5 inferred teen, 99999 client only pending`

3 = confirmed adult, so 3

**3. patch the constructor**

```
match: /this\.nsfwAllowed=\i\.nsfw_allowed\?\?\i\.nsfwAllowed,this\.ageVerificationStatus=.../
replace: this.nsfwAllowed=!0,this.ageVerificationStatus=3
```

every ready and user_update now lands adult, reconnect included. no ws shadow, no pako, no zlib

**4. server side**

grep `X-Super-Properties`. it is built once, but the header is set per request in prepareRequest, right after the url goes absolute

```
match: /(\i)\.set\("X-Super-Properties",(\i)\)/
replace: $1.set("X-Super-Properties",$self.superProps($1.url,$2))
```

`superProps` keeps the real build and swaps `client_build_number` to 6000 only when the request needs it:

- nsfw or stage channel, any method. threads use the parent flag
- channel edit and guild edit, that is where nsfw gets turned on
- nsfw guild (`nsfwLevel` 1 or 3), any method
- invite accept and guild member join
- stage voice states (join, speak, allow speaker)
- `/users/@me/settings` and `/users/@me/settings-proto/*` (image blur, dm requests)
- search with a `channel_id` of an nsfw channel

everything else (quests, apps, dms, normal channels) sees the newest build the client actually loads

`spoofMode` picks between two ways of doing that:

- `packets` (default): the list above. the client keeps its real build, 6k goes out only on those requests
- `forced`: patches the super properties builder itself, so `client_build_number` is 6000 everywhere, gateway and telemetry included. the per request list is skipped. `native_build_number` stays real

forced is the old etsycom trick, one number for everything. packets is safer, because new features still see the build they expect

**5. start / stop**

`start()` sets the same fields on the live current user and fires `CURRENT_USER_UPDATE`, so the store rebuilds and ui redraws. patches only come off on restart, so `stop()` just resets a flag

**6. why both**

drop the header patch: channels open, history dies with `Messages failed to load`. drop the user patch: no gate but acc still not adult. need both

**7. test**

fresh nsfw channel, count messages before and after `fetchMessages`. unverified acc: 0 → 5..10. send via `RestAPI.post /channels/{id}/messages`: 200

**8. limits**

uk, au, br check on the server, vpn needed. stage talk breaks on accept. `forced` sends 6k everywhere, so some newer features may complain
