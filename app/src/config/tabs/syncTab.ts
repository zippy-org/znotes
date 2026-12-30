import type {SettingTabBuilder} from "../setting/builder";
import {Constants} from "../../constants";
import {fetchPost} from "../../util/fetch";
import {confirmDialog} from "../../dialog/confirmDialog";
import {showMessage} from "../../dialog/message";
import {processSync} from "../../dialog/processSystem";
import {writeText} from "../../protyle/util/compatibility";
import {bindSyncCloudListEvent, renderSyncCloudList, setKey} from "../../sync/syncGuide";
import {Dialog} from "../../dialog";
import {genConfigItemMainHtml, genConfigItemName} from "../render/fragments";
import {getSyncProviderConfigKeywords} from "./syncUi";
import {patchSyncConfig} from "./syncRuntime";
import {openHistory} from "../../history/history";

const registerSyncGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("sync", window.znotes.languages.configGroupSync);

    group.select("sync.provider", {
        title: window.znotes.languages.syncProvider,
        desc: window.znotes.languages.syncProviderTip,
        options: [
            {value: 2, label: "S3"},
            {value: 3, label: "WebDAV"},
            ...(["std", "docker"].includes(window.znotes.config.system.container) ? [{value: 4, label: window.znotes.languages.localFileSystem}] : []),
        ],
        save: (value) => patchSyncConfig("sync.provider", value),
    });
    group.slot({
        key: "syncProviderConfig",
        keywords: getSyncProviderConfigKeywords(),
        html: () => '<div id="syncProviderConfig" class="b3-label config-item"></div>',
    });
    group.slot({
        key: "cloudSpace",
        keywords: [window.znotes.languages.cloudStorage, window.znotes.languages.trafficStat, window.znotes.languages.backup],
        html: () => '<div id="cloudSpace" class="b3-label config-item"></div>',
    });
    group.switch("sync.enabled", {
        title: window.znotes.languages.openSyncTip1,
        desc: window.znotes.languages.openSyncTip2,
        save: (value) => patchSyncConfig("sync.enabled", value),
    });
    group.switch("sync.generateConflictDoc", {
        title: window.znotes.languages.generateConflictDoc,
        desc: window.znotes.languages.generateConflictDocTip,
        save: (value) => patchSyncConfig("sync.generateConflictDoc", value),
    });
    group.select("sync.mode", {
        title: window.znotes.languages.syncMode,
        desc: window.znotes.languages.syncModeTip,
        options: [
            {value: 1, label: window.znotes.languages.syncMode1},
            {value: 2, label: window.znotes.languages.syncMode2},
            {value: 3, label: window.znotes.languages.syncMode3},
        ],
        save: (value) => patchSyncConfig("sync.mode", value),
    });
    group.number("sync.interval", {
        title: window.znotes.languages.syncInterval,
        desc: window.znotes.languages.syncIntervalTip,
        min: 30,
        max: 43200,
        unit: window.znotes.languages.second,
        save: (value) => patchSyncConfig("sync.interval", value),
    });
    group.switch("sync.perception", {
        title: window.znotes.languages.syncPerception,
        desc: window.znotes.languages.syncPerceptionTip,
        save: (value) => patchSyncConfig("sync.perception", value),
    });
    group.slot({
        key: "syncCloudDir",
        keywords: [window.znotes.languages.cloudSyncDir, window.znotes.languages.cloudSyncDirTip, window.znotes.languages.config],
        html: () => `<div class="b3-label config-item" id="syncCloudDirBlock">
    <div class="fn__flex config-wrap">
        ${genConfigItemMainHtml(window.znotes.languages.cloudSyncDir, window.znotes.languages.cloudSyncDirTip)}
        <div class="fn__space"></div>
        <button class="b3-button b3-button--outline fn__flex-center fn__size200" data-action="config">
            <svg><use xlink:href="#iconSettings"></use></svg>${window.znotes.languages.config}
        </button>
    </div>
    <div id="syncCloudList" class="fn__none"></div>
</div>`,
        afterMount: mountSyncCloudDir,
    });
    group.slot({
        key: "syncCloudBackup",
        keywords: [
            window.znotes.languages.cloudBackup,
            window.znotes.languages.cloudBackupTip,
            window.znotes.languages.dataSnapshot,
        ],
        html: () => `<div class="b3-label config-item" id="syncCloudBackupBlock">
    <div class="fn__flex config-wrap">
        ${genConfigItemMainHtml(window.znotes.languages.cloudBackup, window.znotes.languages.cloudBackupTip)}
        <div class="fn__space"></div>
        <button class="b3-button b3-button--outline fn__flex-center fn__size200" id="openCloudBackup">
            <svg><use xlink:href="#iconHistory"></use></svg>${window.znotes.languages.dataSnapshot}
        </button>
    </div>
</div>`,
        afterMount: (root) => {
            root.querySelector("#openCloudBackup")?.addEventListener("click", () => {
                openHistory(window.znotes.ws.app, "repo");
            });
        },
    });
};

const mountSyncCloudDir = (root: HTMLElement) => {
    const cloudListElement = root.querySelector("#syncCloudList");
    if (cloudListElement) {
        bindSyncCloudListEvent(cloudListElement);
        root.querySelector('#syncCloudDirBlock [data-action="config"]')?.addEventListener("click", () => {
            const hidden = cloudListElement.classList.toggle("fn__none");
            if (!hidden) {
                renderSyncCloudList(cloudListElement, true);
            }
        });
    }
};

const registerRepoGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("repo", window.znotes.languages.configGroupLocalDataRepo);

    group.slot({
        key: "repoKey",
        keywords: [
            window.znotes.languages.dataRepoKey,
            window.znotes.languages.dataRepoKeyTip1,
            window.znotes.languages.dataRepoKeyTip2,
            window.znotes.languages.importKey,
            window.znotes.languages.genKey,
            window.znotes.languages.genKeyByPW,
            window.znotes.languages.copyKey,
            window.znotes.languages.resetRepo,
        ],
        html: () => `<div class="fn__flex b3-label config-item config-wrap">
    <div class="fn__flex-1 fn__flex-center">
        ${genConfigItemName(window.znotes.languages.dataRepoKey)}
        <div class="fn__hr--small"></div>
        <div class="b3-label__text">
            ${window.znotes.languages.dataRepoKeyTip1}
            <div class="fn__hr--small"></div>
            <span class="ft__error">${window.znotes.languages.dataRepoKeyTip2}</span>
        </div>
    </div>
    <div class="fn__space"></div>
    <div class="fn__size200 fn__flex-center fn__none" id="repoKeyActionsEmpty">
        <button class="b3-button b3-button--outline fn__block" id="importKey"><svg><use xlink:href="#iconDownload"></use></svg>${window.znotes.languages.importKey}</button>
        <div class="fn__hr"></div>
        <button class="b3-button b3-button--outline fn__block" id="initKey"><svg><use xlink:href="#iconLock"></use></svg>${window.znotes.languages.genKey}</button>
        <div class="fn__hr"></div>
        <button class="b3-button b3-button--outline fn__block" id="initKeyByPW"><svg><use xlink:href="#iconHand"></use></svg>${window.znotes.languages.genKeyByPW}</button>
    </div>
    <div class="fn__size200 fn__flex-center fn__none" id="repoKeyActionsSet">
        <button class="b3-button b3-button--outline fn__block" id="copyKey"><svg><use xlink:href="#iconCopy"></use></svg>${window.znotes.languages.copyKey}</button>
        <div class="fn__hr"></div>
        <button class="b3-button b3-button--outline fn__block" id="resetRepo"><svg><use xlink:href="#iconUndo"></use></svg>${window.znotes.languages.resetRepo}</button>
    </div>
</div>`,
        afterMount: mountRepoKey,
    });
    group.stack({
        key: "repoPurge",
        keywords: [
            window.znotes.languages.dataRepoPurge,
            window.znotes.languages.dataRepoPurgeTip,
            window.znotes.languages.dataRepoAutoPurgeIndexRetentionDays,
            window.znotes.languages.dataRepoAutoPurgeRetentionIndexesDaily,
        ],
        afterMount: (root) => {
            root.querySelector("#purgeRepo")?.addEventListener("click", () => {
                confirmDialog("♻️ " + window.znotes.languages.dataRepoPurge, window.znotes.languages.dataRepoPurgeConfirm, () => {
                    fetchPost("/api/repo/purgeRepo");
                });
            });
        },
    }, (stack) => {
        stack.title(window.znotes.languages.dataRepoPurge);
        stack.desc(window.znotes.languages.dataRepoPurgeTip);
        stack.button({
            id: "purgeRepo",
            label: window.znotes.languages.purge,
            icon: "iconTrashcan",
        });
        stack.number("repo.indexRetentionDays", {
            desc: window.znotes.languages.dataRepoAutoPurgeIndexRetentionDays,
            min: 1,
        });
        stack.number("repo.retentionIndexesDaily", {
            desc: window.znotes.languages.dataRepoAutoPurgeRetentionIndexesDaily,
            min: 1,
        });
    });
};

const mountRepoKey = (root: HTMLElement) => {
    const emptyElement = root.querySelector("#repoKeyActionsEmpty");
    const setElement = root.querySelector("#repoKeyActionsSet");
    const toggleRepoKeyActions = () => {
        const hasKey = Boolean(window.znotes.config.repo.key);
        emptyElement?.classList.toggle("fn__none", hasKey);
        setElement?.classList.toggle("fn__none", !hasKey);
    };
    toggleRepoKeyActions();
    root.querySelector("#importKey")?.addEventListener("click", () => {
        const passwordDialog = new Dialog({
            title: "🔑 " + window.znotes.languages.key,
            content: `<div class="b3-dialog__content" style="display:flex">
    <textarea spellcheck="false" style="resize: none;flex:1" class="b3-text-field fn__block" placeholder="${window.znotes.languages.keyPlaceholder}"></textarea>
</div>
<div class="b3-dialog__action">
    <button class="b3-button b3-button--cancel">${window.znotes.languages.cancel}</button><div class="fn__space"></div>
    <button class="b3-button b3-button--text">${window.znotes.languages.confirm}</button>
</div>`,
            width: "520px",
            height: "260px",
        });
        passwordDialog.element.setAttribute("data-key", Constants.DIALOG_PASSWORD);
        const textAreaElement = passwordDialog.element.querySelector("textarea");
        textAreaElement.focus();
        const btnsElement = passwordDialog.element.querySelectorAll(".b3-button");
        btnsElement[0].addEventListener("click", () => {
            passwordDialog.destroy();
        });
        btnsElement[1].addEventListener("click", () => {
            fetchPost("/api/repo/importRepoKey", {key: textAreaElement.value}, (response) => {
                window.znotes.config.repo.key = response.data.key;
                toggleRepoKeyActions();
                passwordDialog.destroy();
            });
        });
    });
    root.querySelector("#initKey")?.addEventListener("click", () => {
        confirmDialog("🔑 " + window.znotes.languages.genKey, window.znotes.languages.initRepoKeyTip, () => {
            fetchPost("/api/repo/initRepoKey", {}, (response) => {
                window.znotes.config.repo.key = response.data.key;
                toggleRepoKeyActions();
            });
        });
    });
    root.querySelector("#initKeyByPW")?.addEventListener("click", () => {
        setKey(false, () => {
            toggleRepoKeyActions();
        });
    });
    root.querySelector("#copyKey")?.addEventListener("click", () => {
        writeText(window.znotes.config.repo.key);
        showMessage(window.znotes.languages.copied);
    });
    root.querySelector("#resetRepo")?.addEventListener("click", () => {
        confirmDialog("⚠️ " + window.znotes.languages.resetRepo, window.znotes.languages.resetRepoTip, () => {
            fetchPost("/api/repo/resetRepo", {}, () => {
                window.znotes.config.repo.key = "";
                window.znotes.config.sync.enabled = false;
                processSync();
                toggleRepoKeyActions();
            });
        });
    });
};

export const registerSyncTab = (tab: SettingTabBuilder) => {
    registerSyncGroup(tab);
    registerRepoGroup(tab);
};
