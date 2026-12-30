import type {SettingTabBuilder} from "../setting/builder";
import {fetchPost, fetchSyncPost} from "../../util/fetch";
import {Dialog} from "../../dialog";
import {confirmDialog} from "../../dialog/confirmDialog";
import {Constants} from "../../constants";
import {isBrowser, isMobile} from "../../util/functions";
import {showMessage} from "../../dialog/message";
/// #if !BROWSER
import {shell} from "electron";
/// #endif
import {isInMobileApp, saveExportFile, writeText} from "../../protyle/util/compatibility";
import {openByMobile} from "../../editor/openLink";
import {genConfigItemMainHtml} from "../render/fragments";
import {renderPublishAuthAccounts, savePublish, sendAccessSetting, updatePublishConfig} from "./accessRuntime";
import {sendAppSetting} from "./appRuntime";
import {isPasskeySupported, registerPasskey} from "../../util/passkey";
import {escapeAttr, escapeHtml} from "../../util/escape";
import zxcvbn = require("zxcvbn");

const getPasswordStrength = (password: string) => {
    const score = zxcvbn(password).score;
    if (score <= 1) {
        return "weak";
    }
    if (score === 2) {
        return "medium";
    }
    return "strong";
};

const updatePasswordStrength = (element: HTMLElement, password: string) => {
    if (!password) {
        element.classList.add("fn__none");
        return;
    }
    const strength = getPasswordStrength(password);
    element.classList.remove("fn__none");
    element.setAttribute("data-strength", strength);
    element.textContent = window.znotes.languages[`passwordStrength${strength[0].toUpperCase()}${strength.slice(1)}`];
};

const confirmWeakPassword = (password: string, confirm: () => void) => {
    if (getPasswordStrength(password) !== "weak") {
        confirm();
        return;
    }
    confirmDialog("⚠️ " + window.znotes.languages.weakPasswordConfirmTitle, window.znotes.languages.weakPasswordConfirmTip, confirm);
};

const registerAccessAuthGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("authentication", window.znotes.languages.authentication);
    const onWeb = isBrowser() && !isInMobileApp();

    if (!window.znotes.config.readonly && !onWeb) {
        group.button({
            id: "authCode",
            title: window.znotes.languages.about5,
            desc: window.znotes.languages.about6,
            label: window.znotes.languages.config,
            icon: "iconLock",
            afterMount: mountAuthCodeButton,
        });
    }
    if (window.znotes.config.accessAuthCode && !window.znotes.config.readonly) {
        group.button({
            id: "passkeys",
            title: window.znotes.languages.passkeys,
            desc: window.znotes.languages.passkeysTip,
            label: window.znotes.languages.passkeyManage,
            icon: "iconLock",
            afterMount: mountPasskeysButton,
        });
    }
    if (window.znotes.config.accessAuthCode && !onWeb) {
        group.switch("system.lockScreenMode", {
            title: window.znotes.languages.about7,
            desc: window.znotes.languages.about8,
            save: (value) => sendAppSetting("system.lockScreenMode", value),
        });
    }
};

const registerConnectionsMCPGroup = (tab: SettingTabBuilder) => {
    if (window.znotes.config.readonly) {
        return;
    }
    const group = tab.group("mcp", "MCP");
    group.button({
        id: "mcpConnector",
        title: window.znotes.languages.mcpConnector,
        desc: `${window.znotes.languages.mcpConnectorTip}<div class="fn__hr--small"></div><code class="fn__code">${escapeHtml(getMCPURL())}</code>`,
        label: window.znotes.languages.copy,
        icon: "iconCopy",
        afterMount: (root: HTMLElement) => {
            root.querySelector("#mcpConnector")?.addEventListener("click", () => {
                writeText(getMCPURL());
                showMessage(window.znotes.languages.copied);
            });
        },
    });
    group.button({
        id: "oauthApps",
        title: window.znotes.languages.oauthApps,
        desc: window.znotes.languages.oauthAppsTip,
        label: window.znotes.languages.manage,
        icon: "iconPlugin",
        afterMount: mountOAuthAppsButton,
    });
};

const registerConnectionsAPIGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("api", "API");
    group.text("api.token", {
        title: window.znotes.languages.about13,
        desc: window.znotes.languages.about14.replace("${token}", window.znotes.config.api.token),
        save: (value) => sendAccessSetting("api.token", value),
        afterMount: bindApiTokenInput,
    });
};

const mountAuthCodeButton = (root: HTMLElement) => {
    root.querySelector("#authCode")?.addEventListener("click", () => {
        const dialog = new Dialog({
            title: window.znotes.languages.about5,
            content: `<div class="b3-dialog__content">
    <input class="b3-text-field fn__block" placeholder="${window.znotes.languages.about5}" value="${window.znotes.config.accessAuthCode}">
    <div class="b3-label__text">${window.znotes.languages.about6}</div>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.cancel}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.znotes.languages.confirm}</button>
</div>`,
            width: isMobile() ? "92vw" : "520px",
        });
        const inputElement = dialog.element.querySelector("input") as HTMLInputElement;
        const btnsElement = dialog.element.querySelectorAll(".b3-button");
        dialog.element.setAttribute("data-key", Constants.DIALOG_ACCESSAUTHCODE);
        dialog.bindInput(inputElement, () => {
            (btnsElement[1] as HTMLButtonElement).click();
        });
        inputElement.select();
        btnsElement[0].addEventListener("click", () => {
            dialog.destroy();
        });
        btnsElement[1].addEventListener("click", () => {
            fetchPost("/api/system/setAccessAuthCode", {accessAuthCode: inputElement.value});
        });
    });
};

const renderPasskeys = async (listElement: HTMLElement) => {
    const response = await fetchSyncPost("/api/system/passkey/list", {});
    const passkeys: { id: string, name: string, rpId: string, lastUsed: number }[] = response.data?.passkeys || [];
    if (passkeys.length === 0) {
        listElement.innerHTML = `<div class="b3-label__text">${window.znotes.languages.passkeyEmpty}</div>`;
        return;
    }
    listElement.innerHTML = passkeys.map((passkey) => {
        const lastUsed = window.znotes.languages.passkeyLastUsed.replace("${x}", new Date(passkey.lastUsed).toLocaleString());
        return `<div class="b3-list-item b3-list-item--narrow b3-list-item--hide-action" data-id="${escapeAttr(passkey.id)}" data-name="${escapeAttr(escapeHtml(passkey.name))}">
    <span class="b3-list-item__text">${escapeHtml(passkey.name)} <span class="ft__on-surface ft__smaller">${escapeHtml(passkey.rpId)} · ${lastUsed}</span></span>
    <span data-type="removePasskey" class="b3-list-item__action b3-list-item__action--warning b3-tooltips b3-tooltips__w" aria-label="${window.znotes.languages.delete}">
        <svg><use xlink:href="#iconTrashcan"></use></svg>
    </span>
</div>`;
    }).join("");
};

// 浏览器中使用当前访问地址；桌面端连接云端服务时同样指向云端服务
const getMCPURL = () => {
    return `${window.location.origin}/mcp`;
};

const renderOAuthApps = async (listElement: HTMLElement) => {
    const response = await fetchSyncPost("/api/system/oauth/listGrants", {});
    const grants: { id: string, name: string, lastUsed: number }[] = response.data?.grants || [];
    if (grants.length === 0) {
        listElement.innerHTML = `<div class="b3-label__text">${window.znotes.languages.oauthAppsEmpty}</div>`;
        return;
    }
    listElement.innerHTML = grants.map((grant) => {
        const lastUsed = window.znotes.languages.passkeyLastUsed.replace("${x}", new Date(grant.lastUsed).toLocaleString());
        return `<div class="b3-list-item b3-list-item--narrow b3-list-item--hide-action" data-id="${escapeAttr(grant.id)}" data-name="${escapeAttr(escapeHtml(grant.name))}">
    <span class="b3-list-item__text">${escapeHtml(grant.name)} <span class="ft__on-surface ft__smaller">${lastUsed}</span></span>
    <span data-type="revokeOAuthApp" class="b3-list-item__action b3-list-item__action--warning b3-tooltips b3-tooltips__w" aria-label="${window.znotes.languages.oauthRevoke}">
        <svg><use xlink:href="#iconTrashcan"></use></svg>
    </span>
</div>`;
    }).join("");
};

const mountOAuthAppsButton = (root: HTMLElement) => {
    root.querySelector("#oauthApps")?.addEventListener("click", () => {
        const dialog = new Dialog({
            title: window.znotes.languages.oauthApps,
            content: `<div class="b3-dialog__content">
    <div class="b3-label__text">${window.znotes.languages.oauthAppsTip}</div>
    <div class="fn__hr"></div>
    <div class="b3-list b3-list--background" data-type="oauthAppList"></div>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.close}</button>
</div>`,
            width: isMobile() ? "92vw" : "520px",
        });
        const listElement = dialog.element.querySelector('[data-type="oauthAppList"]') as HTMLElement;
        renderOAuthApps(listElement);
        dialog.element.querySelector(".b3-button--cancel").addEventListener("click", () => {
            dialog.destroy();
        });
        listElement.addEventListener("click", (event) => {
            const revokeElement = (event.target as HTMLElement).closest('[data-type="revokeOAuthApp"]');
            if (!revokeElement) {
                return;
            }
            const itemElement = revokeElement.closest("[data-id]") as HTMLElement;
            confirmDialog("⚠️ " + window.znotes.languages.oauthApps,
                window.znotes.languages.oauthRevokeConfirm.replace("${x}", escapeHtml(itemElement.dataset.name || "")), async () => {
                    await fetchSyncPost("/api/system/oauth/revokeGrant", {id: itemElement.dataset.id});
                    renderOAuthApps(listElement);
                });
        });
    });
};

const mountPasskeysButton = (root: HTMLElement) => {
    root.querySelector("#passkeys")?.addEventListener("click", () => {
        const dialog = new Dialog({
            title: window.znotes.languages.passkeys,
            content: `<div class="b3-dialog__content">
    <div class="b3-label__text">${window.znotes.languages.passkeysTip}</div>
    <div class="fn__hr"></div>
    <div class="b3-list b3-list--background" data-type="passkeyList"></div>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.close}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.znotes.languages.passkeyAdd}</button>
</div>`,
            width: isMobile() ? "92vw" : "520px",
        });
        const listElement = dialog.element.querySelector('[data-type="passkeyList"]') as HTMLElement;
        const btnsElement = dialog.element.querySelectorAll(".b3-button");
        renderPasskeys(listElement);
        btnsElement[0].addEventListener("click", () => {
            dialog.destroy();
        });
        btnsElement[1].addEventListener("click", async () => {
            if (!isPasskeySupported()) {
                showMessage(window.znotes.languages.passkeyUnsupported);
                return;
            }
            try {
                await registerPasskey();
                showMessage(window.znotes.languages.passkeyAdded);
                renderPasskeys(listElement);
            } catch (e) {
                if ("NotAllowedError" !== e.name && "AbortError" !== e.name) {
                    showMessage(e.message, 6000, "error");
                }
            }
        });
        listElement.addEventListener("click", (event) => {
            const removeElement = (event.target as HTMLElement).closest('[data-type="removePasskey"]');
            if (!removeElement) {
                return;
            }
            const itemElement = removeElement.closest("[data-id]") as HTMLElement;
            confirmDialog("⚠️ " + window.znotes.languages.passkeys,
                window.znotes.languages.passkeyRemoveConfirm.replace("${x}", escapeHtml(itemElement.dataset.name || "")), async () => {
                    await fetchSyncPost("/api/system/passkey/remove", {id: itemElement.dataset.id});
                    renderPasskeys(listElement);
                });
        });
    });
};

const bindApiTokenInput = (root: HTMLElement) => {
    const tokenElement = root.querySelector<HTMLInputElement>(`#${CSS.escape("api.token")}`);
    let tokenFocused = false;
    tokenElement?.addEventListener("focus", () => {
        tokenFocused = true;
    });
    tokenElement?.addEventListener("blur", () => {
        tokenFocused = false;
    });
    tokenElement?.addEventListener("mousedown", (event) => {
        if (!tokenFocused) {
            event.preventDefault();
            tokenElement.select();
        }
    });
};

const registerAccessServerGroup = (tab: SettingTabBuilder) => {
    const hideOnWeb = isBrowser() && !isInMobileApp();
    if (hideOnWeb) {
        return;
    }
    const group = tab.group("server", window.znotes.languages.configGroupServer);

    group.switch("system.networkServe", {
        title: window.znotes.languages.about11,
        desc: window.znotes.languages.about12,
        save: (value) => sendAppSetting("system.networkServe", value),
    });
    if (window.znotes.config.system.networkServe) {
        group.switch("system.networkServeTLS", {
            title: window.znotes.languages.networkServeTLS,
            desc: `${window.znotes.languages.networkServeTLSTip}<div class="fn__hr--small"></div>${window.znotes.languages.networkServeTLSTip2}`,
            save: (value) => sendAppSetting("system.networkServeTLS", value),
        });
    }
    if (window.znotes.config.system.networkServe && window.znotes.config.system.networkServeTLS) {
        group.button({
            id: "exportCACert",
            title: window.znotes.languages.exportCACert,
            desc: window.znotes.languages.exportCACertTip,
            label: window.znotes.languages.export,
            icon: "iconUpload",
            afterMount: (root) => {
                root.querySelector("#exportCACert")?.addEventListener("click", () => {
                    fetchPost("/api/system/exportTLSCACert", {}, (response) => {
                        void saveExportFile(response.data.path);
                    });
                });
            },
        });
        group.button({
            id: "exportCABundle",
            title: window.znotes.languages.exportCABundle,
            desc: window.znotes.languages.exportCABundleTip,
            label: window.znotes.languages.export,
            icon: "iconUpload",
            afterMount: (root) => {
                root.querySelector("#exportCABundle")?.addEventListener("click", () => {
                    fetchPost("/api/system/exportTLSCABundle", {}, (response) => {
                        void saveExportFile(response.data.path);
                    });
                });
            },
        });
        group.button({
            id: "importCABundle",
            title: window.znotes.languages.importCABundle,
            desc: window.znotes.languages.importCABundleTip,
            label: window.znotes.languages.import,
            icon: "iconDownload",
            afterMount: (root) => {
                root.querySelector("#importCABundle")?.addEventListener("click", () => {
                    const input = document.createElement("input");
                    input.type = "file";
                    input.accept = ".zip";
                    input.onchange = () => {
                        if (input.files && input.files[0]) {
                            const formData = new FormData();
                            formData.append("file", input.files[0]);
                            fetch("/api/system/importTLSCABundle", {
                                method: "POST",
                                body: formData,
                            }).then(res => res.json()).then((response) => {
                                if (response.code === 0) {
                                    showMessage(window.znotes.languages.importCABundleSuccess);
                                } else {
                                    showMessage(response.msg, 6000, "error");
                                }
                            });
                        }
                    };
                    input.click();
                });
            },
        });
    }
    group.stack({
        key: "localServer",
        keywords: [
            window.znotes.languages.about2,
            window.znotes.languages.about3,
            window.znotes.languages.about4,
            window.znotes.languages.about18,
        ],
        afterMount: (root) => {
            root.querySelector("#openLocalServer")?.addEventListener("click", () => {
                const url = `http://127.0.0.1:${location.port}`;
                /// #if !BROWSER
                void shell.openExternal(url);
                /// #else
                openByMobile(url);
                /// #endif
            });
        },
    }, (stack) => {
        stack.title(window.znotes.languages.about2);
        stack.button({
            id: "openLocalServer",
            label: window.znotes.languages.about4,
            icon: "iconLink",
        });
        stack.desc(window.znotes.languages.about3.replace("${port}", location.port));
        stack.desc((() => {
            const parts: string[] = [];
            for (const serverAddr of window.znotes.config.serverAddrs) {
                if (!serverAddr.trim()) {
                    break;
                }
                parts.push(`<code class="fn__code">${serverAddr}</code>`);
            }
            return parts.join(" ");
        })());
        stack.desc(window.znotes.languages.about18);
    });
};

const registerAccessPublishGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("publish", window.znotes.languages.configGroupPublish);

    group.switch("publish.enable", {
        title: window.znotes.languages.publishService,
        desc: window.znotes.languages.publishServiceTip,
        save: (value) => sendAccessSetting("publish.enable", value),
    });
    group.number("publish.port", {
        title: window.znotes.languages.publishServicePort,
        desc: window.znotes.languages.publishServicePortTip,
        min: 0,
        max: 65535,
        save: (value) => sendAccessSetting("publish.port", value),
    });
    group.slot({
        key: "publishAddresses",
        keywords: [
            window.znotes.languages.publishServiceAddresses,
            window.znotes.languages.publishServiceAddressesTip,
            window.znotes.languages.publishServiceNotStarted,
        ],
        html: () => `<div class="b3-label config-item">
    <div class="fn__flex config-wrap">
        ${genConfigItemMainHtml(window.znotes.languages.publishServiceAddresses, window.znotes.languages.publishServiceAddressesTip)}
        <div class="fn__space"></div>
    </div>
    <div id="publishAddresses" class="b3-label__text"></div>
</div>`,
        afterMount: () => {
            fetchPost("/api/setting/getPublish", {}, (response: IWebSocketData) => {
                updatePublishConfig(true, response);
            });
        },
    });
    group.switch("publish.auth.enable", {
        title: window.znotes.languages.publishServiceAuth,
        desc: window.znotes.languages.publishServiceAuthTip,
        save: (value) => sendAccessSetting("publish.auth.enable", value),
    });
    group.button({
        id: "publishAuthAccountAdd",
        title: window.znotes.languages.publishServiceAuthAccounts,
        desc: window.znotes.languages.publishServiceAuthAccountsTip,
        label: window.znotes.languages.publishServiceAuthAccountAdd,
        icon: "iconAdd",
        afterMount: (root) => {
            root.querySelector("#publishAuthAccountAdd")?.addEventListener("click", () => {
                window.znotes.config.publish.auth.accounts.push({
                    username: "",
                    password: "",
                    memo: "",
                });
                renderPublishAuthAccounts();
            });
        },
    });
    group.slot({
        key: "publishAuthAccounts",
        keywords: [
            window.znotes.languages.userName,
            window.znotes.languages.password,
            window.znotes.languages.memo,
            window.znotes.languages.delete,
        ],
        html: () => '<div class="b3-label config-item"><div class="fn__flex-1" id="publishAuthAccounts" style="overflow: visible;"></div></div>',
        afterMount: mountPublishAuthAccounts,
    });
};

const mountPublishAuthAccounts = (root: HTMLElement) => {
    const publishAuthAccounts = root.querySelector("#publishAuthAccounts");
    publishAuthAccounts?.addEventListener("change", (event) => {
        const input = event.target as HTMLInputElement;
        if (input.tagName !== "INPUT" || !input.dataset.name) {
            return;
        }
        const li = input.closest("li");
        if (li) {
            const index = parseInt(li.dataset.index);
            const name = input.dataset.name as keyof Config.IPublishAuthAccount;
            if (name in window.znotes.config.publish.auth.accounts[index]) {
                window.znotes.config.publish.auth.accounts[index][name] = input.value;
                savePublish(false);
            }
        }
    });
    publishAuthAccounts?.addEventListener("click", (event) => {
        const target = event.target as Element;
        const li = target.closest('[data-action="remove"]')?.closest("li");
        if (li) {
            const index = parseInt(li.dataset.index);
            window.znotes.config.publish.auth.accounts.splice(index, 1);
            savePublish(true);
            return;
        }
        const togglePassword = target.closest('.b3-form__icona-icon[data-action="togglePassword"]');
        if (togglePassword) {
            const isEye = togglePassword.firstElementChild.getAttribute("xlink:href") === "#iconEye";
            togglePassword.firstElementChild.setAttribute("xlink:href", isEye ? "#iconEyeoff" : "#iconEye");
            togglePassword.previousElementSibling.setAttribute("type", isEye ? "text" : "password");
        }
    });
};

export const registerAccessTab = (tab: SettingTabBuilder) => {
    registerAccessAuthGroup(tab);
    registerEncryptedNotebookGroup(tab);
};

export const registerPublishTab = (tab: SettingTabBuilder) => {
    registerAccessPublishGroup(tab);
    registerAccessServerGroup(tab);
};

export const registerConnectionsTab = (tab: SettingTabBuilder) => {
    registerConnectionsMCPGroup(tab);
    registerConnectionsAPIGroup(tab);
};

const registerEncryptedNotebookGroup = (tab: SettingTabBuilder) => {
    if (window.znotes.config.readonly) {
        return;
    }
    const group = tab.group("encryptedNotebook", window.znotes.languages.encryptedNotebook);
    group.slot({
        key: "encryptedNotebookStatus",
        keywords: [
            window.znotes.languages.encryptedNotebook,
            window.znotes.languages.enableEncryptedNotebook,
            window.znotes.languages.masterPassword,
            window.znotes.languages.changeMasterPassword,
        ],
        html: () =>
            // 开关行：结构与标准 group.switch 一致（label + config-item + b3-switch fn__flex-center）
            `<label class="fn__flex b3-label config-item">
	    ${genConfigItemMainHtml(window.znotes.languages.enableEncryptedNotebook, window.znotes.languages.encryptedNotebookTip + "<br><span class=\"ft__error\">" + window.znotes.languages.encryptedNotebookRiskTip + "</span><br>" + window.znotes.languages.featurePreview)}
    <span class="fn__space"></span>
    <input class="b3-switch fn__flex-center" id="encryptedNotebookSwitch" type="checkbox">
</label>
<div class="b3-label config-item fn__none" id="encryptedNotebookMigrationAlert">
    <div class="ft__error">${window.znotes.languages.masterPasswordMigrationPending}</div>
</div>
<div class="b3-label config-item fn__none" id="encryptedNotebookActions">
    <div class="fn__flex fn__flex-center config-wrap">
        <div class="fn__flex-1"></div>
        <div class="fn__flex fn__flex-center" id="encryptedNotebookEnabledActions">
            <button class="b3-button b3-button--outline fn__flex-center fn__size200" id="changeMasterPasswordBtn">
                <svg class="svg"><use xlink:href="#iconLock"></use></svg>
                ${window.znotes.languages.changeMasterPassword}
            </button>
            <span class="fn__space"></span>
            <button class="b3-button b3-button--outline fn__flex-center fn__size200" id="exportCryptoBackupBtn">
                <svg class="svg"><use xlink:href="#iconDownload"></use></svg>
                ${window.znotes.languages.exportNotebookCryptoBackup}
            </button>
            <span class="fn__space"></span>
        </div>
        <button class="b3-button b3-button--outline fn__flex-center fn__size200" id="importCryptoBackupBtn">
            <svg class="svg"><use xlink:href="#iconUpload"></use></svg>
            ${window.znotes.languages.importNotebookCryptoBackup}
        </button>
    </div>
</div>`,
        afterMount: mountEncryptedNotebook,
    });
    group.number("notebookCrypto.autoLockMinutes", {
        title: window.znotes.languages.encryptedNotebookAutoLock,
        desc: window.znotes.languages.encryptedNotebookAutoLockDesc,
        min: 0,
        save: (value) => {
            fetchPost("/api/notebook/setNotebookCryptoAutoLock", {autoLockMinutes: value});
        },
    });
};

const mountEncryptedNotebook = (root: HTMLElement) => {
    const switchElement = root.querySelector("#encryptedNotebookSwitch") as HTMLInputElement;
    const actionsElement = root.querySelector("#encryptedNotebookActions");
    const enabledActionsElement = root.querySelector("#encryptedNotebookEnabledActions");
    const importCryptoBackupBtnElement = root.querySelector("#importCryptoBackupBtn");
    const migrationAlertElement = root.querySelector("#encryptedNotebookMigrationAlert");
    const refresh = () => {
        fetchPost("/api/notebook/getEncryptedNotebookStatus", {}, (response) => {
            const enabled = response.data.enabled;
            switchElement.checked = enabled;
            window.znotes.config.notebookCrypto.enabled = enabled;
            // 修改主密码/导出密钥仅在启用时可见；导入密钥仅在未启用时可见（详见设计 §4.1，
            // 已启用时导入会用导入备份的 MasterSalt/KEKVerifier 覆盖当前配置，孤立现有 WrappedDEK）
            enabledActionsElement.classList.toggle("fn__none", !enabled);
            importCryptoBackupBtnElement.classList.toggle("fn__none", enabled);
            actionsElement.classList.remove("fn__none");
            migrationAlertElement.classList.toggle("fn__none", !response.data.migrationPending);
        });
    };
    refresh();

    actionsElement.querySelector("#changeMasterPasswordBtn")?.addEventListener("click", () => {
        openChangeMasterPasswordDialog(refresh);
    });

    actionsElement.querySelector("#exportCryptoBackupBtn")?.addEventListener("click", () => {
        fetchPost("/api/notebook/exportNotebookCryptoBackup", {}, async (response) => {
            if (response.code === -1) {
                showMessage(response.msg, 6000, "error");
                return;
            }
            await saveExportFile(response.data.file);
            showMessage(window.znotes.languages.exportNotebookCryptoBackupTip);
        });
    });

    actionsElement.querySelector("#importCryptoBackupBtn")?.addEventListener("click", () => {
        // 用隐藏 file input 选备份文件，multipart 上传导入
        const fileInput = document.createElement("input");
        fileInput.type = "file";
        fileInput.accept = ".json,application/json";
        fileInput.onchange = () => {
            const file = fileInput.files?.[0];
            if (!file) {
                return;
            }
            // 导入前需输入主密码校验（备份文件不含密码，校验用导入备份对应的主密码）
            const passwordDialog = new Dialog({
                title: window.znotes.languages.masterPassword,
                content: `<div class="b3-dialog__content">
    <input type="password" placeholder="${window.znotes.languages.masterPassword}" class="b3-text-field fn__block">
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.cancel}</button>
    <div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.znotes.languages.confirm}</button>
</div>`,
                width: "520px",
            });
            const pwdInput = passwordDialog.element.querySelector(".b3-text-field") as HTMLInputElement;
            passwordDialog.element.querySelector(".b3-button--cancel")?.addEventListener("click", () => {
                passwordDialog.destroy();
            });
            passwordDialog.element.querySelector(".b3-button--text")?.addEventListener("click", () => {
                const password = pwdInput.value.trim();
                if (!password) {
                    showMessage(window.znotes.languages.masterPassword);
                    return;
                }
                const formData = new FormData();
                formData.append("file", file);
                formData.append("password", password);
                fetch("/api/notebook/importNotebookCryptoBackup", {
                    method: "POST",
                    body: formData,
                }).then((res) => res.json()).then((response: IWebSocketData) => {
                    if (response.code === -1) {
                        showMessage(response.msg, 6000, "error");
                        return;
                    }
                    showMessage(window.znotes.languages.importNotebookCryptoBackupTip);
                    passwordDialog.destroy();
                    refresh();
                });
            });
            pwdInput.focus();
        };
        fileInput.click();
    });

    switchElement.addEventListener("change", () => {
        if (switchElement.checked) {
            // 切到 ON：弹设密码框
            // onSuccess/onCancel 都用 refresh：开关状态以后端 enabled 真相为准，
            // 避免成功后 destroy 的 setTimeout 回调把开关错误地翻回 OFF（曾因 onCancel 直接置 false 而覆盖成功态）
            openEnableEncryptedDialog(refresh, refresh);
        } else {
            // 切到 OFF：没有加密笔记本时允许关闭
            fetchPost("/api/notebook/getEncryptedNotebookStatus", {}, (response) => {
                if (response.data.count > 0) {
                    showMessage(window.znotes.languages.encryptedNotebookDisableTip.replace("${x}", response.data.count), 4000);
                    switchElement.checked = true;
                } else if (response.data.hasHistoryDependency) {
                    // 已删除加密笔记本的历史仍依赖当前密钥备份，禁用会让其永久锁死（详见设计 §19）
                    showMessage(window.znotes.languages["_kernel"]["323"], 6000, "error");
                    switchElement.checked = true;
                } else {
                    // 用 sync 调用以便后端因任何原因拒绝时回滚开关，避免 UI 与后端状态不一致
                    fetchSyncPost("/api/notebook/disableEncryptedNotebooks", {}).then((res: IWebSocketData) => {
                        if (res.code === -1) {
                            switchElement.checked = true; // processMessage 已弹出错误，这里只回滚开关
                            return;
                        }
                        showMessage(window.znotes.languages.encryptedNotebookDisabled);
                        refresh();
                    });
                }
            });
        }
    });
};

const openEnableEncryptedDialog = (onSuccess: () => void, onCancel: () => void) => {
    const dialog = new Dialog({
        title: "🔐 " + window.znotes.languages.setMasterPassword,
        content: `<div class="b3-dialog__content">
    <input type="password" placeholder="${window.znotes.languages.masterPassword}" class="b3-text-field fn__block">
    <div class="password-strength fn__none"></div>
    <div class="fn__hr"></div>
    <input type="password" placeholder="${window.znotes.languages.confirmMasterPassword}" class="b3-text-field fn__block">
    <div class="fn__hr--b"></div>
    <label class="b3-label__text"><input type="checkbox" id="encRiskConfirm"> ${window.znotes.languages.encryptedNotebookRiskTip}</label>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.cancel}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text" disabled>${window.znotes.languages.confirm}</button>
</div>`,
        width: isMobile() ? "92vw" : "520px",
        destroyCallback: onCancel,
    });
    const btnsElement = dialog.element.querySelectorAll(".b3-button");
    const inputs = dialog.element.querySelectorAll("input");
    const confirmBtn = btnsElement[1] as HTMLButtonElement;
    const riskCheckbox = dialog.element.querySelector("#encRiskConfirm") as HTMLInputElement;
    const passwordStrength = dialog.element.querySelector(".password-strength") as HTMLElement;
    (inputs[0] as HTMLInputElement).focus();
    inputs[0].addEventListener("input", () => updatePasswordStrength(passwordStrength, inputs[0].value));
    riskCheckbox.addEventListener("change", () => {
        confirmBtn.disabled = !riskCheckbox.checked;
    });
    btnsElement[0].addEventListener("click", () => {
        dialog.destroy();
    });
    confirmBtn.addEventListener("click", () => {
        const pwd1 = (inputs[0] as HTMLInputElement).value;
        const pwd2 = (inputs[1] as HTMLInputElement).value;
        if (!pwd1) {
            showMessage(window.znotes.languages.masterPassword);
            return;
        }
        if (pwd1 !== pwd2) {
            showMessage(window.znotes.languages.passwordNoMatch);
            return;
        }
        confirmWeakPassword(pwd1, async () => {
            const response = await fetchSyncPost("/api/notebook/enableEncryptedNotebooks", {password: pwd1});
            if (response.code === 0) {
                showMessage(window.znotes.languages.encryptedNotebookEnabled);
                dialog.destroy();
                onSuccess();
            }
        });
    });
};

const openChangeMasterPasswordDialog = (onChanged?: () => void) => {
    const dialog = new Dialog({
        title: "🔐 " + window.znotes.languages.changeMasterPassword,
        content: `<div class="b3-dialog__content">
    <input type="password" placeholder="${window.znotes.languages.oldMasterPassword}" class="b3-text-field fn__block">
    <div class="fn__hr"></div>
    <input type="password" placeholder="${window.znotes.languages.newMasterPassword}" class="b3-text-field fn__block">
    <div class="password-strength fn__none"></div>
    <div class="fn__hr"></div>
    <input type="password" placeholder="${window.znotes.languages.confirmMasterPassword}" class="b3-text-field fn__block">
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.cancel}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.znotes.languages.confirm}</button>
</div>`,
        width: isMobile() ? "92vw" : "520px",
    });
    const btnsElement = dialog.element.querySelectorAll(".b3-button");
    const inputs = dialog.element.querySelectorAll("input");
    const passwordStrength = dialog.element.querySelector(".password-strength") as HTMLElement;
    inputs[1].addEventListener("input", () => updatePasswordStrength(passwordStrength, inputs[1].value));
    btnsElement[0].addEventListener("click", () => {
        dialog.destroy();
    });
    btnsElement[1].addEventListener("click", () => {
        const oldPwd = (inputs[0] as HTMLInputElement).value;
        const newPwd = (inputs[1] as HTMLInputElement).value;
        const confirmPwd = (inputs[2] as HTMLInputElement).value;
        if (!oldPwd || !newPwd) {
            return;
        }
        if (newPwd !== confirmPwd) {
            showMessage(window.znotes.languages.passwordNoMatch);
            return;
        }
        confirmWeakPassword(newPwd, async () => {
            const response = await fetchSyncPost("/api/notebook/changeMasterPassword", {
                oldPassword: oldPwd,
                newPassword: newPwd
            });
            if (response.code === 0) {
                showMessage(window.znotes.languages.changeMasterPasswordSuccessTip);
                dialog.destroy();
            } else {
                showMessage(response.msg, 6000, "error");
                onChanged?.();
            }
        });
    });
};
