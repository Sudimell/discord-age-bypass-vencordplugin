/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Sudimell and contributors
 * SPDX-License-Identifier: MIT
 */

import { Settings } from "@api/Settings";
import { ErrorBoundary } from "@components/index";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { PluginNative } from "@utils/types";
import { RenderModalProps } from "@vencord/discord-types";
import { Modal, openModal, useEffect, useState } from "@webpack/common";

const NAME = "AgeVerificationBypass";
const REPO = "Sudimell/discord-age-bypass-vencordplugin";
const Native = VencordNative.pluginHelpers.AgeVerificationBypass as PluginNative<typeof import("./native")>;

/** bump when the plugin changes */
export const VERSION = "1.0.2";

const rule = { borderTop: "1px solid var(--background-modifier-accent)", margin: "16px 0" };

function parts(version: string) {
    return version.replace(/^v/i, "").split(".").map(n => parseInt(n, 10) || 0);
}

function isNewer(remote: string, local: string) {
    const a = parts(remote);
    const b = parts(local);
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        const x = a[i] ?? 0;
        const y = b[i] ?? 0;
        if (x !== y) return x > y;
    }
    return false;
}

function Update(props: RenderModalProps & { tag: string; }) {
    const [mute, setMute] = useState(false);
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState("");
    const [step, setStep] = useState(0);

    useEffect(() => {
        if (!busy) return;
        let active = true;
        const refresh = () => {
            void Native.updateProgress().then(progress => {
                if (active && progress.step > 0) {
                    setStep(progress.step);
                    setStatus(progress.text);
                }
            }).catch(() => { });
        };
        const timer = setInterval(refresh, 500);
        return () => { active = false; clearInterval(timer); };
    }, [busy]);

    function close() {
        if (mute) Settings.plugins[NAME].checkUpdates = false;
        props.onClose();
    }

    return (
        <Modal
            {...props}
            title="update available"
            actions={[
                {
                    text: "nah im good",
                    variant: "secondary",
                    disabled: busy,
                    onClick: close
                },
                {
                    text: busy ? "updating..." : "update",
                    variant: "primary",
                    disabled: busy,
                    async onClick() {
                        if (mute) Settings.plugins[NAME].checkUpdates = false;
                        setBusy(true);
                        setStep(1);
                        setStatus("starting update");
                        try {
                            await Native.installUpdate(Settings.plugins[NAME].vencordSource, props.tag);
                            setStep(6);
                            setStatus("done. restarting discord");
                            await Native.restartAfterUpdate();
                        } catch (error) {
                            setStatus(`update failed: ${String(error)}`);
                        } finally {
                            setBusy(false);
                        }
                    }
                }
            ]}
        >
            <div className="avb-consent">
                <Paragraph className={Margins.bottom8}>
                    a new version is out: <b>{props.tag}</b>. you have <b>v{VERSION}</b>.
                </Paragraph>

                <Paragraph className={Margins.bottom8}>
                    updates build locally and keep backups. discord restarts after. if the source isnt found, set its path in plugin settings.
                </Paragraph>
                {step > 0 && <progress value={step} max={6} style={{ width: "100%" }} />}
                {status && <Paragraph className={Margins.bottom8}>{status}</Paragraph>}

                <div style={rule} />

                <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                    <input type="checkbox" checked={mute} onChange={event => setMute(event.currentTarget.checked)} />
                    <Paragraph>dont remind me again</Paragraph>
                </label>
            </div>
        </Modal>
    );
}

export async function checkForUpdate() {
    if (!Settings.plugins[NAME]?.checkUpdates) return;

    try {
        const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`);
        if (!res.ok) return;

        const data = await res.json();
        const tag = String(data.tag_name || "");
        if (!tag || !isNewer(tag, VERSION)) return;

        openModal(props => (
            <ErrorBoundary noop>
                <Update {...props} tag={tag} />
            </ErrorBoundary>
        ), { onCloseRequest: () => { } });
    } catch { }
}
