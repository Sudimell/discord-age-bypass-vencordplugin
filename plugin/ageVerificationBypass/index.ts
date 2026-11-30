/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Sudimell and contributors
 * SPDX-License-Identifier: MIT
 *
 * repo: https://github.com/sudimell/discord-age-bypass-vencordplugin
 *
 * forked from age-verification-bypass by helloyanis (mit), the extension part
 * old build trick by etsycom: spoofing an old version stops the api blocking messages
 */

import { definePluginSettings, Settings } from "@api/Settings";
import { User } from "@vencord/discord-types";
import definePlugin, { OptionType } from "@utils/types";
import { FluxDispatcher, UserStore } from "@webpack/common";

import { maybeShowConsent, ResetIntro } from "./consent";
import managedStyle from "./consent.css?managed";

const NAME = "AgeVerificationBypass";

/** adult */
const ADULT = 3;

/** the build the server needs to see so it stops blocking */
const OLD_BUILD = "6000";

/** endpoints that still check the client version. everything else answers as newest */
const NEEDS_OLD = ["/channels/", "/guilds/", "/users/@me", "/read-states/"];

/** strips the origin, the header is built after the url is absolute */
function pathOf(url: string) {
    if (!url.startsWith("http")) return url;
    try {
        return new URL(url).pathname.replace(/^\/api\/v\d+/, "");
    } catch {
        return url;
    }
}

const settings = definePluginSettings({
    spoofClientBuild: {
        type: OptionType.BOOLEAN,
        description: "bypass part 1: old client build on message endpoints. turning it off breaks history and sending in nsfw channels",
        default: true,
        restartNeeded: true
    },
    spoofAgeStatus: {
        type: OptionType.BOOLEAN,
        description: "bypass part 2: adult status. turning it off brings the age wall back",
        default: true,
        restartNeeded: true
    },
    resetIntro: {
        type: OptionType.COMPONENT,
        description: "bring the first launch window back",
        component: ResetIntro
    }
});

let spoofed = false;

function applySpoof(user: User) {
    user.nsfwAllowed = true;
    user.ageVerificationStatus = ADULT;

    // store rebuild so ui redraws
    FluxDispatcher.dispatch({ type: "CURRENT_USER_UPDATE", user: { ...user } });
}

function decode(b64: string) {
    const raw = atob(b64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return new TextDecoder().decode(bytes);
}

function encode(text: string) {
    const bytes = new TextEncoder().encode(text);
    let raw = "";
    for (const b of bytes) raw += String.fromCharCode(b);
    return btoa(raw);
}

export default definePlugin({
    name: "AgeVerificationBypass",
    description: "hides the age wall in discord. spoofs you as adult and sends an old client build where the api still checks it",
    authors: [
        { name: "helloyanis", id: 336458121180610560n },
        { name: "Sudimell", id: 601447059115081759n }
    ],
    settings,
    managedStyle,

    patches: [
        {
            // header per request instead of once at boot, so quests and the rest see the new build
            find: "\"X-Super-Properties\"",
            all: true,
            predicate: () => settings.store.spoofClientBuild,
            replacement: {
                match: /(\i)\.set\("X-Super-Properties",(\i)\)/,
                replace: "$1.set(\"X-Super-Properties\",$self.superProps($1.url,$2))"
            }
        },
        {
            // user spoof. ready + user_update go thru here
            find: "this.nsfwAllowed=",
            predicate: () => settings.store.spoofAgeStatus,
            replacement: {
                match: /this\.nsfwAllowed=(\i)\.nsfw_allowed\?\?\1\.nsfwAllowed,this\.ageVerificationStatus=\1\.age_verification_status\?\?\1\.ageVerificationStatus,/,
                replace: "this.nsfwAllowed=$self.spoofing()?!0:($1.nsfw_allowed??$1.nsfwAllowed),this.ageVerificationStatus=$self.spoofing()?3:($1.age_verification_status??$1.ageVerificationStatus),"
            }
        }
    ],

    // picks the build number for one request, keeps the real one when possible
    superProps(url: string | undefined, encoded: string) {
        if (!settings.store.spoofClientBuild || !encoded) return encoded;
        if (!url) return encoded;

        const path = pathOf(url);
        if (!NEEDS_OLD.some(prefix => path.startsWith(prefix))) return encoded;

        try {
            const data = JSON.parse(decode(encoded));
            if (String(data.client_build_number) === OLD_BUILD) return encoded;
            data.client_build_number = Number(OLD_BUILD);
            return encode(JSON.stringify(data));
        } catch {
            return encoded;
        }
    },

    start() {
        void maybeShowConsent();

        if (!settings.store.spoofAgeStatus || spoofed) return;

        const user = UserStore.getCurrentUser();
        if (!user) return;

        spoofed = true;
        applySpoof(user);
    },

    // checked from inside the patched constructor, so disagree can turn it off live
    spoofing() {
        return Settings.plugins[NAME]?.enabled !== false;
    },

    stop() {
        // patches off on restart only, flag lets start rerun
        spoofed = false;
    }
});
