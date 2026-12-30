import {confirmDialog} from "../../dialog/confirmDialog";
import {genNotebookOption} from "../../menus/onGetnotebookconf";
import {fetchPost} from "../../util/fetch";
import {editorConfigApi} from "./editorRuntime";
import {fileConfigApi} from "./fileRuntime";
import type {SettingTabBuilder} from "../setting/builder";
import {controlNumber, controlSelect, controlString} from "../setting/control";
import {genConfigItemName} from "../render/fragments";
import {genButtonHtml, genNumberInputHtml} from "../render/render";

const isMobileKernelContainer = () =>
    ["android", "ios", "harmony"].includes(window.znotes.config.system.container);

const genNotebookSavePathHtml = (
    title: string,
    desc: string,
    selectId: string,
    pathId: string,
    optionsHtml: string,
) => `<div class="b3-label config-item config-item--save-path">
    ${genConfigItemName(title)}
    <div class="b3-label__text">${desc}</div>
    <div class="fn__hr--small"></div>
    <div class="fn__flex config-wrap">
        <select class="b3-select fn__size200" id="${selectId}">${optionsHtml}</select>
        <div class="fn__space"></div>
        <input class="b3-text-field fn__flex-1" id="${pathId}" value="">
    </div>
</div>`;

/// #if !MOBILE
const registerFileTabsGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("tabs", window.znotes.languages.configGroupTabs);

    group.switch("fileTree.alwaysSelectOpenedFile", {
        title: window.znotes.languages.selectOpen,
        desc: window.znotes.languages.fileTree2,
    });
    group.switch("fileTree.openFilesUseCurrentTab", {
        title: window.znotes.languages.fileTree7,
        desc: window.znotes.languages.fileTree8,
    });
    group.switch("fileTree.noSplitScreenWhenOpenTab", {
        title: window.znotes.languages.noSplitScreenWhenOpenTab,
        desc: window.znotes.languages.noSplitScreenWhenOpenTabTip,
    });
    group.number("fileTree.maxOpenTabCount", {
        title: window.znotes.languages.tabLimit,
        desc: window.znotes.languages.tabLimit1,
        min: 1,
        max: 32,
    });
    group.switch("fileTree.closeTabsOnStart", {
        title: window.znotes.languages.fileTree9,
        desc: window.znotes.languages.fileTree10,
    });
};
/// #endif

const registerFileNewDocumentGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("newDocument", window.znotes.languages.configGroupNewDocument);

    group.switch("fileTree.createDocAtTop", {
        title: window.znotes.languages.fileTree24,
        desc: window.znotes.languages.fileTree25,
    });

    const docCreateTitle = window.znotes.languages.fileTree12;
    const docCreateDesc = window.znotes.languages.fileTree13;
    group.composite({
        key: "docCreateSavePath",
        keywords: [docCreateTitle, docCreateDesc],
        html: () => genNotebookSavePathHtml(
            docCreateTitle,
            docCreateDesc,
            "fileTree.docCreateSaveBox",
            "fileTree.docCreateSavePath",
            genNotebookOption(window.znotes.config.fileTree.docCreateSaveBox),
        ),
        afterMount: (root) => {
            const el = root.querySelector<HTMLInputElement>(`#${CSS.escape("fileTree.docCreateSavePath")}`);
            if (el) {
                el.value = window.znotes.config.fileTree.docCreateSavePath;
            }
        },
        controls: [
            {
                control: controlSelect("fileTree.docCreateSaveBox", {options: []}),
                save: (v) => fileConfigApi.patch("docCreateSaveBox", v),
            },
            {
                control: controlString("fileTree.docCreateSavePath"),
                save: (v) => fileConfigApi.patch("docCreateSavePath", v),
            },
        ],
    });

    const refCreateTitle = window.znotes.languages.fileTree5;
    const refCreateDesc = window.znotes.languages.fileTree6;
    group.composite({
        key: "refCreateSavePath",
        keywords: [refCreateTitle, refCreateDesc],
        html: () => genNotebookSavePathHtml(
            refCreateTitle,
            refCreateDesc,
            "fileTree.refCreateSaveBox",
            "fileTree.refCreateSavePath",
            genNotebookOption(window.znotes.config.fileTree.refCreateSaveBox),
        ),
        afterMount: (root) => {
            const el = root.querySelector<HTMLInputElement>(`#${CSS.escape("fileTree.refCreateSavePath")}`);
            if (el) {
                el.value = window.znotes.config.fileTree.refCreateSavePath;
            }
        },
        controls: [
            {
                control: controlSelect("fileTree.refCreateSaveBox", {options: []}),
                save: (v) => fileConfigApi.patch("refCreateSaveBox", v),
            },
            {
                control: controlString("fileTree.refCreateSavePath"),
                save: (v) => fileConfigApi.patch("refCreateSavePath", v),
            },
        ],
    });

    if (isMobileKernelContainer()) {
        // 仅移动端内核支持使用闪念速记
        const shorthandTitle = window.znotes.languages.fileTree26;
        const shorthandDesc = window.znotes.languages.fileTree27;
        group.composite({
            key: "shorthandSavePath",
            keywords: [shorthandTitle, shorthandDesc],
            html: () => genNotebookSavePathHtml(
                shorthandTitle,
                shorthandDesc,
                "fileTree.shorthandSaveBox",
                "fileTree.shorthandSavePath",
                genNotebookOption(window.znotes.config.fileTree.shorthandSaveBox, undefined, true),
            ),
            afterMount: (root) => {
                const el = root.querySelector<HTMLInputElement>(`#${CSS.escape("fileTree.shorthandSavePath")}`);
                if (el) {
                    el.value = window.znotes.config.fileTree.shorthandSavePath;
                }
            },
            controls: [
                {
                    control: controlSelect("fileTree.shorthandSaveBox", {options: []}),
                    save: (v) => fileConfigApi.patch("shorthandSaveBox", v),
                },
                {
                    control: controlString("fileTree.shorthandSavePath"),
                    save: (v) => fileConfigApi.patch("shorthandSavePath", v),
                },
            ],
        });
    }
};

const registerFileManagementGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("fileManagement", window.znotes.languages.configGroupFileManagement);

    group.number("editor.generateHistoryInterval", {
        title: window.znotes.languages.generateHistory,
        desc: window.znotes.languages.generateHistoryInterval,
        min: 0,
        max: 120,
        save: (value) => editorConfigApi.patch("generateHistoryInterval", value),
    });

    const historyKeywords = [
        window.znotes.languages.historyRetentionDaysTip,
        window.znotes.languages.clearHistory,
        window.znotes.languages.confirmClearHistory,
        window.znotes.languages.purge,
        window.znotes.languages.historyRetentionDays,
    ];
    const historyRetentionDaysControl = controlNumber("editor.historyRetentionDays", {min: 1, max: 3650});
    group.composite({
        key: "historyRetention",
        keywords: historyKeywords,
        html: () => `<div class="b3-label config-item">
    <div class="fn__block">
        ${genConfigItemName(window.znotes.languages.historyRetentionDaysTip)}
    </div>
    <div class="fn__hr--small"></div>
    <div class="fn__flex config-wrap">
        <div class="fn__block">
            <div class="b3-label__text">${window.znotes.languages.clearHistory}</div>
        </div>
        <span class="fn__space"></span>
        ${genButtonHtml("clearHistory", window.znotes.languages.purge, "iconTrashcan")}
    </div>
    <div class="fn__hr--small"></div>
    <div class="fn__flex config-wrap">
        <div class="fn__block">
            <div class="b3-label__text">${window.znotes.languages.historyRetentionDays}</div>
        </div>
        <span class="fn__space"></span>
        ${genNumberInputHtml(historyRetentionDaysControl.id, historyRetentionDaysControl.readConfig() as number, historyRetentionDaysControl.min, historyRetentionDaysControl.max)}
    </div>
</div>`,
        afterMount: (root) => {
            root.querySelector("#clearHistory")?.addEventListener("click", () => {
                confirmDialog(
                    window.znotes.languages.clearHistory,
                    window.znotes.languages.confirmClearHistory,
                    () => {
                        fetchPost("/api/history/clearWorkspaceHistory", {});
                    },
                );
            });
        },
        controls: [{
            control: historyRetentionDaysControl,
            save: (v) => editorConfigApi.patch("historyRetentionDays", v),
        }],
    });

    group.number("fileTree.maxListCount", {
        title: window.znotes.languages.fileTree16,
        desc: window.znotes.languages.fileTree17,
        min: 1,
        max: 10240,
    });
    group.number("fileTree.largeFileWarningSize", {
        title: window.znotes.languages.fileTree22,
        desc: window.znotes.languages.fileTree23,
        min: 2,
        max: 10240,
        unit: "MB",
    });
    group.switch("fileTree.allowCreateDeeper", {
        title: window.znotes.languages.fileTree18,
        desc: window.znotes.languages.fileTree19,
    });
    group.switch("fileTree.useSingleLineSave", {
        title: window.znotes.languages.fileTree20,
        desc: window.znotes.languages.fileTree21,
    });
    group.switch("fileTree.removeDocWithoutConfirm", {
        title: window.znotes.languages.fileTree3,
        desc: window.znotes.languages.fileTree4,
    });
};

const registerFileOthersGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("others", window.znotes.languages.configGroupOthers);

    group.number("fileTree.recentDocsMaxListCount", {
        title: window.znotes.languages.recentDocsMaxListCount,
        desc: window.znotes.languages.recentDocsMaxListCountTip,
        min: 32,
        max: 256,
    });
};

export const registerFileTab = (tab: SettingTabBuilder) => {
    /// #if !MOBILE
    registerFileTabsGroup(tab);
    /// #endif
    registerFileNewDocumentGroup(tab);
    registerFileManagementGroup(tab);
    registerFileOthersGroup(tab);
};
