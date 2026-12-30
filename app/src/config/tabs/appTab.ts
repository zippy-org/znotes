/// #if !BROWSER
import {ipcRenderer} from "electron";
import * as path from "path";
/// #endif
import type {SettingTabBuilder} from "../setting/builder";
import {Constants} from "../../constants";
import {fetchPost} from "../../util/fetch";
/// #if !MOBILE
import {exportLayout} from "../../layout/util";
/// #endif
import {exitZNotes} from "../../dialog/processSystem";
import {showMessage} from "../../dialog/message";
import {isMac, saveExportFile} from "../../protyle/util/compatibility";
/// #if MOBILE
import {confirmDialog} from "../../dialog/confirmDialog";
import {Dialog} from "../../dialog";
import {isInMobileApp} from "../../protyle/util/compatibility";
import {pathPosix} from "../../util/pathName";
import {escapeAttr, escapeHtml} from "../../util/escape";
/// #endif
/// #if !BROWSER
import {afterExport} from "../../protyle/export/util";
/// #endif
import {genConfigItemMainHtml, genConfigItemName} from "../render/fragments";
import {sendAppSetting} from "./appRuntime";

/// #if MOBILE
const registerAppWorkspaceGroup = (tab: SettingTabBuilder) => {
    if (!isInMobileApp() || window.znotes.config.readonly) {
        return;
    }
    const group = tab.group("workspace", window.znotes.languages.workspaceList);

    group.slot({
        key: "workspaceList",
        keywords: [
            window.znotes.languages.openBy,
            window.znotes.languages.new,
            window.znotes.languages.removeWorkspacePhysically,
        ],
        html: () => `<div class="b3-label config-item">
    <button id="openWorkspace" class="b3-button b3-button--outline fn__block">${window.znotes.languages.openBy}...</button>
    <div class="fn__hr--small"></div>
    <ul id="workspaceDir" class="b3-list b3-list--background"></ul>
    <div class="fn__hr--small"></div>
    <button id="creatWorkspace" class="b3-button fn__block">${window.znotes.languages.new}</button>
</div>`,
        afterMount: mountAppWorkspaceSlot,
    });
};

const renderWorkspaceList = (workspaceDirElement: Element) => {
    fetchPost("/api/system/getWorkspaces", {}, (response) => {
        let html = "";
        response.data.forEach((item: IWorkspace) => {
            html += `<li data-path="${escapeAttr(item.path)}" class="b3-list-item b3-list-item--narrow${window.znotes.config.system.workspaceDir === item.path ? " b3-list-item--focus" : ""}">
    <span class="b3-list-item__text">${escapeHtml(pathPosix().basename(item.path))}</span>
    <span data-type="remove" class="b3-list-item__action">
        <svg><use xlink:href="#iconMin"></use></svg>
    </span>
</li>`;
        });
        workspaceDirElement.innerHTML = html;
    });
};

const mountAppWorkspaceSlot = (root: HTMLElement) => {
    const workspaceDirElement = root.querySelector("#workspaceDir");
    if (!workspaceDirElement) {
        return;
    }
    renderWorkspaceList(workspaceDirElement);
    root.addEventListener("click", (event) => {
        let target = event.target as HTMLElement;
        while (target && target !== root) {
            if (target.id === "openWorkspace") {
                fetchPost("/api/system/getMobileWorkspaces", {}, (response) => {
                    let selectHTML = "";
                    response.data.forEach((item: string, index: number) => {
                        selectHTML += `<option value="${escapeAttr(item)}"${index === 0 ? " selected" : ""}>${escapeHtml(pathPosix().basename(item))}</option>`;
                    });
                    const openWorkspaceDialog = new Dialog({
                        title: window.znotes.languages.openBy,
                        content: `<div class="b3-dialog__content">
    <select class="b3-text-field fn__block">${selectHTML}</select>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.cancel}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.znotes.languages.confirm}</button>
</div>`,
                        width: "92vw",
                    });
                    openWorkspaceDialog.element.setAttribute("data-key", Constants.ZNOTES_OPEN_WORKSPACE);
                    const btnsElement = openWorkspaceDialog.element.querySelectorAll(".b3-button");
                    btnsElement[0].addEventListener("click", () => {
                        openWorkspaceDialog.destroy();
                    });
                    btnsElement[1].addEventListener("click", () => {
                        const openPath = (openWorkspaceDialog.element.querySelector("select") as HTMLSelectElement).value;
                        if (openPath === window.znotes.config.system.workspaceDir) {
                            openWorkspaceDialog.destroy();
                            return;
                        }
                        confirmDialog(window.znotes.languages.confirm, `${pathPosix().basename(window.znotes.config.system.workspaceDir)} -> ${pathPosix().basename(openPath)}?`, () => {
                            fetchPost("/api/system/setWorkspaceDir", {path: openPath}, () => {
                                void exitZNotes(false);
                            });
                        });
                    });
                });
                event.preventDefault();
                event.stopPropagation();
                break;
            } else if (target.id === "creatWorkspace") {
                const createWorkspaceDialog = new Dialog({
                    title: window.znotes.languages.new,
                    content: `<div class="b3-dialog__content">
    <input class="b3-text-field fn__block">
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.cancel}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.znotes.languages.confirm}</button>
</div>`,
                    width: "92vw",
                });
                createWorkspaceDialog.element.setAttribute("data-key", Constants.DIALOG_CREATEWORKSPACE);
                const inputElement = createWorkspaceDialog.element.querySelector("input") as HTMLInputElement;
                inputElement.focus();
                const btnsElement = createWorkspaceDialog.element.querySelectorAll(".b3-button");
                btnsElement[0].addEventListener("click", () => {
                    createWorkspaceDialog.destroy();
                });
                btnsElement[1].addEventListener("click", () => {
                    fetchPost("/api/system/createWorkspaceDir", {
                        path: pathPosix().join(pathPosix().dirname(window.znotes.config.system.workspaceDir), inputElement.value),
                    }, () => {
                        renderWorkspaceList(workspaceDirElement);
                        createWorkspaceDialog.destroy();
                    });
                });
                event.preventDefault();
                event.stopPropagation();
                break;
            } else if (target.getAttribute("data-type") === "remove") {
                const removePath = target.parentElement?.getAttribute("data-path");
                if (!removePath) {
                    break;
                }
                fetchPost("/api/system/removeWorkspaceDir", {path: removePath}, () => {
                    renderWorkspaceList(workspaceDirElement);
                    confirmDialog(window.znotes.languages.deleteOpConfirm, window.znotes.languages.removeWorkspacePhysically.replace("${x}", removePath), () => {
                        fetchPost("/api/system/removeWorkspaceDirPhysically", {path: removePath});
                    }, undefined, true);
                });
                event.preventDefault();
                event.stopPropagation();
                break;
            } else if (target.classList.contains("b3-list-item") && !target.classList.contains("b3-list-item--focus")) {
                const workspacePath = target.getAttribute("data-path");
                if (!workspacePath) {
                    break;
                }
                confirmDialog(window.znotes.languages.confirm, `${pathPosix().basename(window.znotes.config.system.workspaceDir)} -> ${pathPosix().basename(workspacePath)}?`, () => {
                    fetchPost("/api/system/setWorkspaceDir", {path: workspacePath}, () => {
                        void exitZNotes(false);
                    });
                });
                event.preventDefault();
                event.stopPropagation();
                break;
            }
            target = target.parentElement;
        }
    });
};
/// #endif

const genImportUploadButtonHtml = (inputId: string, label: string): string =>
    `<button class="b3-button b3-button--outline fn__flex-center fn__size200" style="position: relative">
    <input id="${inputId}" class="b3-form__upload" type="file">
    <svg><use xlink:href="#iconDownload"></use></svg>
    ${label}
</button>`;

const registerAppGeneralGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("general", window.znotes.languages.configGroupGeneral);

    /// #if !BROWSER
    if (!window.znotes.config.system.isMicrosoftStore && window.znotes.config.system.container === "std" && window.znotes.config.system.os !== "linux") {
        group.select("system.autoLaunch2", {
            title: window.znotes.languages.autoLaunch,
            desc: window.znotes.languages.autoLaunchTip,
            options: [
                {value: 0, label: window.znotes.languages.autoLaunchMode0},
                {value: 1, label: window.znotes.languages.autoLaunchMode1},
                ...(!isMac() ? [{value: 2, label: window.znotes.languages.autoLaunchMode2}] : []),
            ],
            save: (value) => sendAppSetting("system.autoLaunch2", value),
        });
    }
    /// #endif
    group.slot({
        key: "networkProxy",
        keywords: [
            window.znotes.languages.networkProxy,
            window.znotes.languages.about17,
            window.znotes.languages.directConnection,
            "SOCKS5",
            "HTTPS",
            "HTTP",
            "user:pass@IP",
            "Port",
            window.znotes.languages.confirm,
        ],
        html: genNetworkProxyHtml,
        afterMount: mountNetworkProxy,
    });
};

const genNetworkProxyHtml = (): string => {
    const proxy = window.znotes.config.system.networkProxy;
    return `<div class="b3-label config-item">
    ${genConfigItemName(window.znotes.languages.networkProxy)}
    <div class="b3-label__text">
        ${window.znotes.languages.about17}
    </div>
    <div class="b3-label__text fn__flex config-wrap" style="overflow: visible !important;">
        <select id="networkProxyScheme" class="b3-select">
            <option value="" ${proxy.scheme === "" ? "selected" : ""}>${window.znotes.languages.directConnection}</option>
            <option value="socks5" ${proxy.scheme === "socks5" ? "selected" : ""}>SOCKS5</option>
            <option value="https" ${proxy.scheme === "https" ? "selected" : ""}>HTTPS</option>
            <option value="http" ${proxy.scheme === "http" ? "selected" : ""}>HTTP</option>
        </select>
        <span class="fn__space"></span>
        <input id="networkProxyHost" placeholder="user:pass@IP" class="b3-text-field fn__block" value="${Lute.EscapeHTMLStr(proxy.host)}"/>
        <span class="fn__space"></span>
        <input id="networkProxyPort" placeholder="Port" class="b3-text-field fn__block" value="${Lute.EscapeHTMLStr(proxy.port)}" type="number"/>
        <span class="fn__space"></span>
        <button id="networkProxyConfirm" class="b3-button fn__size200 b3-button--outline">${window.znotes.languages.confirm}</button>
    </div>
</div>`;
};

const mountNetworkProxy = (root: HTMLElement) => {
    root.querySelector("#networkProxyConfirm")?.addEventListener("click", () => {
        const scheme = (root.querySelector("#networkProxyScheme") as HTMLSelectElement)?.value as Config.TSystemNetworkProxyScheme;
        const host = (root.querySelector("#networkProxyHost") as HTMLInputElement)?.value;
        const port = (root.querySelector("#networkProxyPort") as HTMLInputElement)?.value;
        fetchPost("/api/system/setNetworkProxy", {scheme, host, port}, async () => {
            Object.assign(window.znotes.config.system.networkProxy, {scheme, host, port});
            /// #if !BROWSER
            ipcRenderer.invoke(Constants.ZNOTES_GET, {
                cmd: "setProxy",
                proxyURL: `${window.znotes.config.system.networkProxy.scheme}://${window.znotes.config.system.networkProxy.host}:${window.znotes.config.system.networkProxy.port}`,
            }).then(() => {
                exportLayout({
                    errorExit: false,
                    cb() {
                        window.location.reload();
                    },
                });
            });
            /// #endif
        });
    });
};

export const registerAppDataGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("data", window.znotes.languages.configGroupData);

    group.button({
        id: "exportData",
        title: `${window.znotes.languages.export} Data`,
        desc: window.znotes.languages.exportDataTip,
        label: window.znotes.languages.export,
        icon: "iconUpload",
        afterMount: mountExportData,
    });
    group.slot({
        key: "importData",
        keywords: [window.znotes.languages.import, window.znotes.languages.importDataTip],
        html: () => `<div class="fn__flex b3-label config-item config-wrap">
    ${genConfigItemMainHtml(`${window.znotes.languages.import} Data`, window.znotes.languages.importDataTip)}
    <span class="fn__space"></span>
    ${genImportUploadButtonHtml("importData", window.znotes.languages.import)}
</div>`,
        afterMount: (root) => {
            root.querySelector("#importData")?.addEventListener("change", (event: Event) => {
                const target = event.target as HTMLInputElement;
                const formData = new FormData();
                formData.append("file", target.files[0]);
                fetchPost("/api/import/importData", formData);
            });
        },
    });
    group.button({
        id: "exportConf",
        title: window.znotes.languages.exportConf,
        desc: window.znotes.languages.exportConfTip,
        label: window.znotes.languages.export,
        icon: "iconUpload",
        afterMount: (root) => {
            root.querySelector("#exportConf")?.addEventListener("click", () => {
                fetchPost("/api/system/exportConf", {}, (response) => {
                    void saveExportFile(response.data.zip);
                });
            });
        },
    });
    group.slot({
        key: "importConf",
        keywords: [window.znotes.languages.importConf, window.znotes.languages.importConfTip],
        html: () => `<div class="fn__flex b3-label config-item config-wrap">
    ${genConfigItemMainHtml(window.znotes.languages.importConf, window.znotes.languages.importConfTip)}
    <span class="fn__space"></span>
    ${genImportUploadButtonHtml("importConf", window.znotes.languages.import)}
</div>`,
        afterMount: (root) => {
            root.querySelector("#importConf")?.addEventListener("change", (event: Event) => {
                const target = event.target as HTMLInputElement;
                const formData = new FormData();
                formData.append("file", target.files[0]);
                fetchPost("/api/system/importConf", formData, (response) => {
                    if (response.code !== 0) {
                        showMessage(response.msg);
                        return;
                    }
                    showMessage(window.znotes.languages.imported);
                    /// #if MOBILE
                    void exitZNotes();
                    /// #else
                    void exportLayout({
                        errorExit: true,
                        cb: exitZNotes,
                    });
                    /// #endif
                });
            });
        },
    });
};

const mountExportData = (root: HTMLElement) => {
    root.querySelector("#exportData")?.addEventListener("click", async () => {
        /// #if BROWSER
        fetchPost("/api/export/exportData", {}, (response) => {
            saveExportFile(response.data.zip);
        });
        /// #else
        const result = await ipcRenderer.invoke(Constants.ZNOTES_GET, {
            cmd: "showOpenDialog",
            title: window.znotes.languages.export + " " + "Data",
            properties: ["createDirectory", "openDirectory"],
        });
        if (result.canceled || result.filePaths.length === 0) {
            return;
        }
        const msgId = showMessage(window.znotes.languages.exporting, -1);
        fetchPost("/api/export/exportDataInFolder", {
            folder: result.filePaths[0],
        }, (response) => {
            afterExport(path.join(result.filePaths[0], response.data.name), msgId);
        });
        /// #endif
    });
};

const registerAppMaintenanceGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("maintenance", window.znotes.languages.configGroupMaintenance);

    group.button({
        id: "reloadUI",
        title: window.znotes.languages.reloadUI,
        desc: window.znotes.languages.reloadUITip,
        label: window.znotes.languages.reloadUI,
        icon: "iconRefresh",
        afterMount: (root) => {
            root.querySelector("#reloadUI")?.addEventListener("click", () => {
                fetchPost("/api/ui/reloadUI", {});
            });
        },
    });
    group.button({
        id: "vacuumDataIndex",
        title: window.znotes.languages.vacuumDataIndex,
        desc: window.znotes.languages.vacuumDataIndexTip,
        label: window.znotes.languages.vacuumDataIndex,
        icon: "iconRefresh",
        afterMount: (root) => {
            root.querySelector("#vacuumDataIndex")?.addEventListener("click", () => {
                fetchPost("/api/system/vacuumDataIndex", {});
            });
        },
    });
    group.button({
        id: "rebuildDataIndex",
        title: window.znotes.languages.rebuildDataIndex,
        desc: window.znotes.languages.rebuildDataIndexTip,
        label: window.znotes.languages.rebuildDataIndex,
        icon: "iconRefresh",
        afterMount: (root) => {
            root.querySelector("#rebuildDataIndex")?.addEventListener("click", () => {
                fetchPost("/api/system/rebuildDataIndex", {});
            });
        },
    });
    group.button({
        id: "clearTempFiles",
        title: window.znotes.languages.clearTempFiles,
        desc: window.znotes.languages.clearTempFilesTip,
        label: window.znotes.languages.purge,
        icon: "iconTrashcan",
        afterMount: (root) => {
            root.querySelector("#clearTempFiles")?.addEventListener("click", () => {
                fetchPost("/api/system/clearTempFiles", {});
            });
        },
    });
    group.button({
        id: "exportLog",
        title: window.znotes.languages.systemLog,
        desc: window.znotes.languages.systemLogTip,
        label: window.znotes.languages.export,
        icon: "iconUpload",
        afterMount: (root) => {
            root.querySelector("#exportLog")?.addEventListener("click", () => {
                fetchPost("/api/system/exportLog", {}, (response) => {
                    void saveExportFile(response.data.zip);
                });
            });
        },
    });
};

export const registerAppTab = (tab: SettingTabBuilder) => {
    /// #if MOBILE
    registerAppWorkspaceGroup(tab);
    /// #endif
    registerAppGeneralGroup(tab);
    registerAppMaintenanceGroup(tab);
};
