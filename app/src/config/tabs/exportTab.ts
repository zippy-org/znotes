/// #if !BROWSER
import {ipcRenderer} from "electron";
import {useShell} from "../../util/pathName";
/// #endif
import type {SettingTabBuilder} from "../setting/builder";
import {registerAppDataGroup} from "./appTab";
import {Constants} from "../../constants";
import {exportConfigApi} from "./exportRuntime";

const registerExportReferencesGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("references", window.znotes.languages.configGroupReferences);

    group.switch("export.includeSubDocs", {
        title: window.znotes.languages.includeSubDocs,
        desc: window.znotes.languages.includeSubDocsTip,
    });
    group.switch("export.includeRelatedDocs", {
        title: window.znotes.languages.includeRelatedDocs,
        desc: window.znotes.languages.includeRelatedDocsTip,
    });
    group.select("export.blockRefMode", {
        title: window.znotes.languages.ref,
        desc: window.znotes.languages.export11,
        options: [
            {value: 2, label: window.znotes.languages.export2},
            {value: 3, label: window.znotes.languages.export3},
            {value: 4, label: window.znotes.languages.export4},
        ],
    });
    group.select("export.blockEmbedMode", {
        title: window.znotes.languages.blockEmbed,
        desc: window.znotes.languages.export12,
        options: [
            {value: 0, label: window.znotes.languages.export0},
            {value: 1, label: window.znotes.languages.export1},
        ],
    });
};

const registerExportFormatGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("format", window.znotes.languages.configGroupFormat);

    group.switch("export.markdownYFM", {
        title: window.znotes.languages.export23,
        desc: window.znotes.languages.export24,
    });
    group.switch("export.addTitle", {
        title: window.znotes.languages.export17,
        desc: window.znotes.languages.export18,
    });
    group.switch("export.paragraphBeginningSpace", {
        title: window.znotes.languages.paragraphBeginningSpace,
        desc: window.znotes.languages.md4,
    });
    group.switch("export.removeAssetsID", {
        title: window.znotes.languages.removeAssetsID,
        desc: window.znotes.languages.removeAssetsIDTip,
    });
    group.switch("export.inlineMemo", {
        title: window.znotes.languages.export31,
        desc: window.znotes.languages.export32,
    });
    group.textPair({
        title: window.znotes.languages.export13,
        desc: window.znotes.languages.export14,
        leftId: "export.blockRefTextLeft",
        rightId: "export.blockRefTextRight",
    });
    group.textPair({
        title: window.znotes.languages.export15,
        desc: window.znotes.languages.export16,
        leftId: "export.tagOpenMarker",
        rightId: "export.tagCloseMarker",
    });
};

const registerExportPdfGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("pdf", window.znotes.languages.configGroupPDF);

    group.select("export.fileAnnotationRefMode", {
        title: window.znotes.languages.export5,
        desc: window.znotes.languages.export6,
        options: [
            {value: 0, label: window.znotes.languages.export7},
            {value: 1, label: window.znotes.languages.export8},
        ],
    });
    group.text("export.pdfFooter", {
        title: window.znotes.languages.export21,
        desc: window.znotes.languages.export22,
    });
    group.stack({
        key: "pdfWatermark",
        keywords: [
            window.znotes.languages.export27,
            window.znotes.languages.export28,
            window.znotes.languages.export29,
        ],
    }, (stack) => {
        stack.title(window.znotes.languages.export27);
        stack.desc(window.znotes.languages.export28);
        stack.textBlock("export.pdfWatermarkStr", {
            mode: "input-text",
        });
        stack.desc(`<a href="https://pdfcpu.io/core/watermark#description" target="_blank">${window.znotes.languages.export29}</a>`);
        stack.textBlock("export.pdfWatermarkDesc", {
            mode: "textarea",
        });
    });
};

const registerExportImagesGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("images", window.znotes.languages.configGroupImages);

    group.stack({
        key: "imageWatermark",
        keywords: [
            window.znotes.languages.export30,
            window.znotes.languages.export28,
            window.znotes.languages.export29,
            window.znotes.languages.export10,
        ],
    }, (stack) => {
        stack.title(window.znotes.languages.export30);
        stack.desc(window.znotes.languages.export28);
        stack.textBlock("export.imageWatermarkStr", {
            mode: "input-text",
        });
        stack.desc(`${window.znotes.languages.export29}<div class="fn__hr--small"></div>${window.znotes.languages.export10}`);
        stack.textBlock("export.imageWatermarkDesc", {
            mode: "textarea",
        });
    });
};

/// #if !BROWSER
const registerExportPandocGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("pandoc", window.znotes.languages.configGroupPandoc);

    group.stack({
        key: "pandocBin",
        keywords: [
            window.znotes.languages.export19,
            window.znotes.languages.export20,
            window.znotes.languages.reset,
            window.znotes.languages.config,
        ],
        afterMount: mountExportPandocStack,
    }, (stack) => {
        stack.title(`${window.znotes.languages.export19}<span class="fn__space"></span><a href="javascript:void(0)" id="pandocBinPathDisplay" style="word-break: break-all">${Lute.EscapeHTMLStr(window.znotes.config.export.pandocBin)}</a>`);
        stack.button({
            id: "pandocBinReset",
            label: window.znotes.languages.reset,
            icon: "iconUndo",
        });
        stack.desc(window.znotes.languages.export20);
        stack.button({
            id: "pandocBinChooser",
            label: window.znotes.languages.config,
            icon: "iconSettings",
        });
    });
    group.textBlock("export.pandocParams", {
        title: window.znotes.languages.export25,
        desc: window.znotes.languages.export26,
        mode: "textarea",
    });
};

const mountExportPandocStack = (root: HTMLElement) => {
    root.querySelector("#pandocBinReset")?.addEventListener("click", () => {
        exportConfigApi.patch("export.pandocBin", "");
    });
    root.querySelector("#pandocBinPathDisplay")?.addEventListener("click", () => {
        if (window.znotes.config.export.pandocBin) {
            useShell("showItemInFolder", window.znotes.config.export.pandocBin);
        }
    });
    root.querySelector("#pandocBinChooser")?.addEventListener("click", async () => {
        const localPath = await ipcRenderer.invoke(Constants.ZNOTES_GET, {
            cmd: "showOpenDialog",
            defaultPath: window.znotes.config.system.homeDir,
            properties: ["openFile", "showHiddenFiles"],
        });
        if (!localPath.filePaths.length) {
            return;
        }
        exportConfigApi.patch("export.pandocBin", localPath.filePaths[0]);
    });
};
/// #endif

export const registerExportTab = (tab: SettingTabBuilder) => {
    registerAppDataGroup(tab);
    registerExportReferencesGroup(tab);
    registerExportFormatGroup(tab);
    registerExportPdfGroup(tab);
    registerExportImagesGroup(tab);
    /// #if !BROWSER
    registerExportPandocGroup(tab);
    /// #endif
};
