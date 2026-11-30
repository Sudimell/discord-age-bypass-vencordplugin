/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Sudimell and contributors
 * SPDX-License-Identifier: MIT
 */

import { execFile } from "child_process";
import { app, IpcMainInvokeEvent } from "electron";
import { cp, mkdir, mkdtemp, readFile, readdir, rename, stat } from "fs/promises";
import { homedir, tmpdir } from "os";
import { dirname, join, resolve } from "path";
import { promisify } from "util";

const exec = promisify(execFile);
let busy = false;
let readyToRestart = false;
let progress = { step: 0, text: "waiting" };

export async function updateProgress(_: IpcMainInvokeEvent) {
    return progress;
}

export async function restartAfterUpdate(_: IpcMainInvokeEvent) {
    if (!readyToRestart || busy) throw new Error("update not completed");
    readyToRestart = false;
    app.relaunch();
    app.exit(0);
}

async function exists(path: string) {
    try { await stat(path); return true; } catch { return false; }
}

async function isCheckout(path: string) {
    return await exists(join(path, "pnpm-lock.yaml"))
        && await exists(join(path, "src", "userplugins", "ageVerificationBypass", "index.ts"));
}

async function findSource(configured: string) {
    const config = join(process.env.APPDATA!, "Vencord", "ageVerificationBypass-source.txt");
    let saved = "";
    try { saved = (await readFile(config, "utf8")).trim(); } catch { }
    for (const candidate of [configured, saved]) {
        if (candidate && await isCheckout(resolve(candidate))) return resolve(candidate);
    }

    const matches = new Set<string>();
    for (const root of [homedir(), join(homedir(), "Documents"), "C:\\"]) {
        let entries;
        try { entries = await readdir(root, { withFileTypes: true }); } catch { continue; }
        for (const entry of entries) {
            if (!entry.isDirectory() || !/vencord/i.test(entry.name)) continue;
            const candidate = join(root, entry.name);
            if (await isCheckout(candidate)) matches.add(candidate);
        }
    }
    if (matches.size === 1) return [...matches][0];
    if (matches.size > 1) throw new Error("multiple vencord checkouts found. set the source path in plugin settings");
    throw new Error("vencord source not found. set the source path in plugin settings");
}

// The source and installed builds are backed up, never deleted.
export async function installUpdate(_: IpcMainInvokeEvent, source: string, tag: string) {
    if (busy) throw new Error("update already running");
    if (process.platform !== "win32") throw new Error("updater currently supports windows only");
    if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error("invalid release version");
    if (!process.env.APPDATA) throw new Error("APPDATA is missing");

    busy = true;
    readyToRestart = false;
    progress = { step: 1, text: "finding vencord source" };
    let target = "";
    let sourceBackup = "";
    let live = "";
    let liveBackup = "";
    let sourceMoved = false;
    let liveMoved = false;
    try {
        source = await findSource(source);
        target = join(source, "src", "userplugins", "ageVerificationBypass");
        live = join(process.env.APPDATA, "Vencord", "dist");
        if (!await exists(join(source, "pnpm-lock.yaml")) || !await exists(dirname(target)))
            throw new Error("not a vencord source checkout");
        if (!await exists(target) || !await exists(join(live, "patcher.js")))
            throw new Error("plugin source or installed vencord is missing");

        const work = await mkdtemp(join(tmpdir(), "avb-update-"));
        const archive = join(work, "release.zip");
        const unpacked = join(work, "unpacked");
        const url = `https://github.com/Sudimell/discord-age-bypass-vencordplugin/releases/download/${tag}/discord-age-bypass-vencordplugin.zip`;
        progress = { step: 2, text: "downloading and unpacking update" };
        await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
            "Invoke-WebRequest -Uri $env:AVB_URL -OutFile $env:AVB_ARCHIVE; Expand-Archive -LiteralPath $env:AVB_ARCHIVE -DestinationPath $env:AVB_UNPACKED"],
        { env: { ...process.env, AVB_URL: url, AVB_ARCHIVE: archive, AVB_UNPACKED: unpacked }, timeout: 120_000 });
        const incoming = join(unpacked, "discord-age-bypass-vencordplugin", "plugin", "ageVerificationBypass");
        if (!await exists(join(incoming, "index.ts"))) throw new Error("release has no plugin source");

        progress = { step: 3, text: "backing up plugin source" };
        const suffix = `${Date.now()}-${process.pid}`;
        sourceBackup = join(source, `ageVerificationBypass.avb-backup-${suffix}`);
        await rename(target, sourceBackup);
        sourceMoved = true;
        await cp(incoming, target, { recursive: true, errorOnExist: true });

        progress = { step: 4, text: "checking and building vencord" };
        await exec("cmd.exe", ["/d", "/s", "/c", "pnpm test:ts && pnpm build --disable-updater"],
            { cwd: source, timeout: 600_000, maxBuffer: 8 * 1024 * 1024 });
        const built = join(source, "dist");
        if (!await exists(join(built, "patcher.js"))) throw new Error("build output missing");

        progress = { step: 5, text: "backing up and installing build" };
        const staged = `${live}.avb-new-${suffix}`;
        await mkdir(staged);
        await cp(built, staged, { recursive: true });
        liveBackup = `${live}.avb-backup-${suffix}`;
        await rename(live, liveBackup);
        liveMoved = true;
        await rename(staged, live);
        liveMoved = false;
        sourceMoved = false;
        progress = { step: 6, text: "done. restarting discord" };
        readyToRestart = true;
        return "update installed";
    } catch (error) {
        progress = { step: 0, text: "update failed, restoring backups" };
        const failures: string[] = [];
        if (liveMoved) {
            try { await rename(liveBackup, live); } catch { failures.push(`restore ${liveBackup} to ${live}`); }
        }
        if (sourceMoved) {
            try {
                if (await exists(target)) await rename(target, join(source, `ageVerificationBypass.avb-failed-${Date.now()}`));
                await rename(sourceBackup, target);
            } catch { failures.push(`restore ${sourceBackup} to ${target}`); }
        }
        throw new Error(`${error instanceof Error ? error.message : String(error)}${failures.length ? `. manual recovery: ${failures.join("; ")}` : ""}`);
    } finally {
        busy = false;
    }
}
