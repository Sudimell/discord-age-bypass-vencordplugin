/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Sudimell and contributors
 * SPDX-License-Identifier: MIT
 */

import { definePluginSettings, Settings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";

import managedStyle from "./consent.css?managed";
import { showPatchedNotice } from "./notice";
import { checkForUpdate } from "./update";

const settings = definePluginSettings({
    checkUpdates: {
        type: OptionType.BOOLEAN,
        description: "check github for a new version on start",
        default: true
    },
    vencordSource: {
        type: OptionType.STRING,
        description: "vencord source path, only needed if automatic detection fails",
        default: ""
    }
});

export default definePlugin({
    name: "AgeVerificationBypass",
    description: "the bypass was patched. this plugin only shows a notice and checks for updates",
    authors: [
        { name: "sudimell", id: 601447059115081759n },
        { name: "helloyanis", id: 336458121180610560n }
    ],
    settings,
    managedStyle,

    start() {
        void showPatchedNotice().then(() => {
            if (Settings.plugins.AgeVerificationBypass?.enabled !== false) void checkForUpdate();
        });
    }
});
