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
import { ChannelStore, FluxDispatcher, GuildStore, UserStore } from "@webpack/common";

import { maybeShowConsent, ResetIntro } from "./consent";
import managedStyle from "./consent.css?managed";
import { checkForUpdate } from "./update";

const NAME = "AgeVerificationBypass";

/** adult */
const ADULT = 3;

/** the build the server needs to see so it stops blocking */
const OLD_BUILD = "6000";

/** strips the origin, the header is built after the url is absolute */
function pathOf(url: string) {
    if (!url.startsWith("http")) return url.split(/[?#]/)[0];
    try {
        return new URL(url).pathname.replace(/^\/api\/v\d+/, "");
    } catch {
        return url;
    }
}

/** guild nsfw levels: 1 explicit, 3 age restricted. 0 default, 2 safe */
function guildIsNsfw(guild: any) {
    return guild?.nsfwLevel === 1 || guild?.nsfwLevel === 3;
}

function channelIsNsfw(id: string) {
    try {
        const channel = ChannelStore.getChannel(id);
        if (!channel) return false;

        if (channel.nsfw) return true;

        // threads carry the flag on the parent
        if (channel.parent_id) {
            const parent = ChannelStore.getChannel(channel.parent_id);
            if (parent?.nsfw) return true;
        }

        // stage is age gated by itself
        if (typeof channel.isGuildStageVoice === "function" && channel.isGuildStageVoice()) return true;
    } catch { }

    return false;
}

// only the things discord actually asks age verification for
function needsOldBuild(path: string, method: string, url: string) {
    method = (method || "GET").toUpperCase();

    // privacy: image blur, dm requests, view nsfw guilds
    if (path.startsWith("/users/@me/settings")) return true;

    // accepting an invite, target server may be nsfw
    if (method !== "GET" && /^\/invites\/[^/]+$/.test(path)) return true;

    // stage: join, speak, allow speakers
    if (/^\/guilds\/\d+\/voice-states\//.test(path)) return true;

    // search in an nsfw channel
    if (path.endsWith("/messages/search")) {
        try {
            const channelId = new URL(url, "https://discord.com").searchParams.get("channel_id");
            if (channelId && channelIsNsfw(channelId)) return true;
        } catch { }
    }

    const chan = path.match(/^\/channels\/(\d+)/);
    if (chan) {
        if (channelIsNsfw(chan[1])) return true;

        // channel edit, this is where nsfw gets turned on
        if (method !== "GET" && /^\/channels\/\d+$/.test(path)) return true;

        return false;
    }

    const guild = path.match(/^\/guilds\/(\d+)/);
    if (guild) {
        let nsfw = false;
        try { nsfw = guildIsNsfw(GuildStore.getGuild(guild[1])); } catch { }
        if (nsfw) return true;

        // server edit, this is where nsfw gets turned on
        if (method !== "GET" && /^\/guilds\/\d+$/.test(path)) return true;

        // joining by guild id
        if (method !== "GET" && /^\/guilds\/\d+\/members\/@me$/.test(path)) return true;
    }

    return false;
}

const settings = definePluginSettings({
    spoofClientBuild: {
        type: OptionType.BOOLEAN,
        description: "bypass part 1: old client build. turning it off breaks history and sending in nsfw channels",
        default: true,
        restartNeeded: true
    },
    spoofMode: {
        type: OptionType.SELECT,
        description: "how the old build goes out. packets: latest client everywhere, 6k only on age gated requests. forced: whole client as 6k, can break quests and voice. restart to apply",
        options: [
            { label: "packets (latest client, 6k only on age gated stuff)", value: "packets", default: true },
            { label: "forced (whole client as 6k)", value: "forced" }
        ],
        restartNeeded: true
    },
    spoofAgeStatus: {
        type: OptionType.BOOLEAN,
        description: "bypass part 2: adult status. turning it off brings the age wall back",
        default: true,
        restartNeeded: true
    },
    checkUpdates: {
        type: OptionType.BOOLEAN,
        description: "check github for a new version on start and show a small window",
        default: true
    },
    vencordSource: {
        type: OptionType.STRING,
        description: "vencord source path, only needed if automatic detection fails",
        default: ""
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
        { name: "sudimell", id: 601447059115081759n },
        { name: "helloyanis", id: 336458121180610560n }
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
                replace: "$1.set(\"X-Super-Properties\",$self.superProps($1.url,$1.method,$2))"
            }
        },
        {
            // forced: whole client as 6k, gateway identify too
            find: "client_build_number",
            predicate: () => settings.store.spoofClientBuild && settings.store.spoofMode === "forced",
            replacement: {
                match: /isNaN\((\i)=parseInt\("\d+",10\)\)\|\|\((\i)\.client_build_number=\1\)/,
                replace: "isNaN($1=parseInt(\"6000\",10))||($2.client_build_number=$1)"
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
    superProps(url: string | undefined, method: string | undefined, encoded: string) {
        if (!settings.store.spoofClientBuild || !encoded) return encoded;
        if (!url) return encoded;

        // forced skips the path check and sends 6k everywhere
        const forced = settings.store.spoofMode === "forced";
        if (!forced && !needsOldBuild(pathOf(url), method || "GET", url)) return encoded;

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
        void maybeShowConsent().then(() => checkForUpdate());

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
