/// #if MOBILE
import {popMenu} from "../mobile/menu";
/// #else
import {initSettingSearch, switchSettingTab} from "./search/dialog";
import {bindSettingSaveDelegation} from "./setting/save";
import {Dialog} from "../dialog";
import {Constants} from "../constants";
import {focusByRange} from "../protyle/util/selection";
import {bazaar, renderReadme} from "./bazaar";
import {fetchSyncPost} from "../util/fetch";
import {getFrontend} from "../util/functions";
import {showMessage} from "../dialog/message";
/// #endif
import {getSettingSectionTitle, getSettingTabDefs, SETTING_SECTIONS} from "./setting/tabs";
import {clearAccessTabElement} from "./tabs/accessRuntime";
import {clearSyncTabElement} from "./tabs/syncRuntime";
import type {TSettingTab} from "./setting/tabs";
import type {App} from "../index";

/// #if !MOBILE
const openSettingDialog = (app: App, initialTab: TSettingTab = "appearance") => {
    window.znotes.dialogs.find((item) => item.element.querySelector(".config__tab-container"))?.destroy();
    let range: Range;
    if (getSelection().rangeCount > 0) {
        range = getSelection().getRangeAt(0);
    }
    const tabDefs = getSettingTabDefs();
    const sidebarSections: string[] = [];
    for (const section of SETTING_SECTIONS) {
        const items = tabDefs.filter((def) => def.section === section).map((def) =>
            `<li data-name="${def.id}" class="b3-list-item${def.id === initialTab ? " b3-list-item--focus" : ""}${def.hidden ? " fn__none" : ""}"><svg class="b3-list-item__graphic"><use xlink:href="#${def.icon}"></use></svg><span class="b3-list-item__text">${def.title}</span></li>`);
        if (items.length > 0) {
            sidebarSections.push(`<div class="config__side-section" data-section="${section}">
    <div class="config__side-title">${getSettingSectionTitle(section)}</div>
    <ul>${items.join("")}</ul>
</div>`);
        }
    }
    const tabPanels = tabDefs.map((def) => `<div class="config__tab-container${def.id === initialTab ? "" : " fn__none"}" data-name="${def.id}">
    <div class="config__page">
        <div class="config__page-header">
            <div class="config__page-title">${def.title}</div>
            <div class="config__page-desc">${def.desc}</div>
        </div>
        <div class="config__tab-body"></div>
    </div>
</div>`);
    const dialog = new Dialog({
        content: `<div class="fn__flex-1 fn__flex config__panel">
    <div class="config__side">
        <div class="config__tab-head">
            <svg class="config__search-icon"><use xlink:href="#iconSearch"></use></svg>
            <input placeholder="${window.znotes.languages.configSearchPlaceholder}" class="b3-text-field fn__block">
        </div>
        <div class="config__tab-scroll">
            ${sidebarSections.join("")}
        </div>
    </div>
    <div class="config__tab-wrap">
        ${tabPanels.join("")}
    </div>
    <button class="config__close" aria-label="${window.znotes.languages.close}"><svg><use xlink:href="#iconClose"></use></svg></button>
</div>`,
        width: "min(1512px, calc(100vw - 286px))",
        height: "calc(100vh - 136px)",
        hideCloseIcon: true,
        containerClassName: "config__dialog",
        destroyCallback() {
            clearSyncTabElement();
            clearAccessTabElement();
            if (range) {
                focusByRange(range);
            }
        },
    });
    dialog.element.setAttribute("data-key", Constants.DIALOG_SETTING);

    const tabWrap = dialog.element.querySelector(".config__tab-wrap") as HTMLElement;
    bindSettingSaveDelegation(tabWrap);
    initSettingSearch(dialog.element, app);
    dialog.element.querySelector(".config__close").addEventListener("click", () => {
        dialog.destroy();
    });
    dialog.element.querySelectorAll(".config__side .b3-list-item").forEach(item => {
        // 兼容社区 JS 代码片段模拟点击，不做事件委托
        item.addEventListener("click", () => {
            const tabId = item.getAttribute("data-name") as TSettingTab;
            switchSettingTab(dialog.element, app, tabId);
        });
    });
    switchSettingTab(dialog.element, app, initialTab);
    return dialog;
};
/// #endif

export const openSetting = (app: App, tab?: TSettingTab) => {
    /// #if MOBILE
    popMenu();
    /// #else
    return openSettingDialog(app, tab);
    /// #endif
};

export const openBazaarReadme = async (app: App, bazaarType: TBazaarType, itemName: string, from: "bazaar" | "downloaded") => {
    /// #if !MOBILE
    if (!window.znotes.config.bazaar.trust) {
        openSettingDialog(app, "bazaar");
        return;
    }

    const isDownloaded = from === "downloaded";
    let getResourcesUrl: string;
    switch (bazaarType) {
        case "templates":
            getResourcesUrl = isDownloaded ? "/api/bazaar/getInstalledTemplate" : "/api/bazaar/getBazaarTemplate";
            break;
        case "icons":
            getResourcesUrl = isDownloaded ? "/api/bazaar/getInstalledIcon" : "/api/bazaar/getBazaarIcon";
            break;
        case "widgets":
            getResourcesUrl = isDownloaded ? "/api/bazaar/getInstalledWidget" : "/api/bazaar/getBazaarWidget";
            break;
        case "themes":
            getResourcesUrl = isDownloaded ? "/api/bazaar/getInstalledTheme" : "/api/bazaar/getBazaarTheme";
            break;
        case "plugins":
            getResourcesUrl = isDownloaded ? "/api/bazaar/getInstalledPlugin" : "/api/bazaar/getBazaarPlugin";
            break;
        default:
            return;
    }

    const response = await fetchSyncPost(getResourcesUrl, {
        frontend: getFrontend(),
        // 完整包名作 keyword 可缩小请求响应列表；最终仍按 name 精确匹配
        keyword: itemName,
    });
    if (response.code !== 0) return;

    const resource = (response.data.packages as IBazaarItem[]).find((item: IBazaarItem) => item.name === itemName);
    if (!resource) {
        showMessage(`Package not found: ${itemName}`);
        return;
    }

    openSettingDialog(app, "bazaar");
    bazaar.switchBazaarTab(app, bazaarType, from);
    renderReadme(bazaarType, from, resource);
    /// #endif
};
