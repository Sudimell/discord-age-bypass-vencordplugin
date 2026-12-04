/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Sudimell and contributors
 * SPDX-License-Identifier: MIT
 */

import { get, set } from "@api/DataStore";
import { Paragraph } from "@components/Paragraph";
import { Modal, openModal, showToast } from "@webpack/common";

const KEY = "AgeVerificationBypass_patchedNotice";

export async function showPatchedNotice() {
    if (await get(KEY)) return;

    await new Promise<void>(resolve => {
        openModal(props => (
            <Modal
                {...props}
                title="the method got patched"
                actions={[{
                    text: "got it",
                    variant: "primary",
                    async onClick() {
                        try {
                            await set(KEY, true);
                        } catch {
                            showToast({ text: "couldnt save the notice, it may show again" });
                        }
                        props.onClose();
                        resolve();
                    }
                }]}
            >
                <div className="avb-consent">
                    <Paragraph>
                        the bypass method got patched and no longer works. this plugin doesnt bypass anything right now.
                        im gonna try to find a new method with helloyanis. the plugin will keep checking for updates.
                    </Paragraph>
                </div>
            </Modal>
        ), { onCloseRequest: () => { } });
    });
}
