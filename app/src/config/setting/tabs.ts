import {editorConfigApi} from "../tabs/editorRuntime";
import {fileConfigApi} from "../tabs/fileRuntime";
import {flashcardConfigApi} from "../tabs/flashcardRuntime";
import {aiConfigApi} from "../tabs/aiRuntime";
import {secretsConfigApi} from "../tabs/secretsVariablesRuntime";
import {exportConfigApi} from "../tabs/exportRuntime";
import {searchConfigApi} from "../tabs/searchRuntime";
import {appearanceConfigApi} from "../tabs/appearanceRuntime";
import {mountSyncTabExtras, patchSyncConfig} from "../tabs/syncRuntime";
import {mountAccessTab} from "../tabs/accessRuntime";
import {collectAssetsTabSearchStrings, mountAssetsTab} from "../assets";
/// #if !MOBILE
import {collectBazaarTabSearchStrings, mountBazaarTab} from "../bazaar";
import {collectKeymapTabSearchStrings, mountKeymapTab} from "../tabs/keymapUi";
/// #endif
import {isHuawei, isInHarmony} from "../../protyle/util/compatibility";
/// #if MOBILE
import {isDisabledFeature} from "../../protyle/util/compatibility";
/// #endif
import {SettingBuilder, type SettingSection, type SettingTab} from "./builder";
import {registerEditorTab} from "../tabs/editorTab";
import {registerFileTab} from "../tabs/fileTab";
import {registerFlashcardTab} from "../tabs/flashcardTab";
import {registerAiTab} from "../tabs/aiTab";
import {registerSecretsVariablesTab} from "../tabs/secretsVariablesTab";
import {registerExportTab} from "../tabs/exportTab";
import {registerSearchTab} from "../tabs/searchTab";
import {registerAppearanceTab} from "../tabs/appearanceTab";
import {registerSyncTab} from "../tabs/syncTab";
import {registerAccessTab, registerConnectionsTab, registerPublishTab} from "../tabs/accessTab";
import {registerAppTab} from "../tabs/appTab";
import {registerAboutTab} from "../tabs/aboutTab";

const setting = new SettingBuilder();
// 顺序即侧栏顺序：分区内按使用频率从高到低排列
const settingTabs = {
    appearance: setting.tab({
        id: "appearance",
        section: "personal",
        icon: "iconTheme",
        title: () => window.znotes.languages.configTabPreferences,
        desc: () => window.znotes.languages.configDescPreferences,
        defaultSave: appearanceConfigApi.patch,
    }, registerAppearanceTab),
    /// #if !MOBILE
    keymap: setting.panel({
        id: "keymap",
        section: "personal",
        icon: "iconKeymap",
        title: () => window.znotes.languages.configTabShortcuts,
        desc: () => window.znotes.languages.configDescShortcuts,
        searchStrings: collectKeymapTabSearchStrings,
        mount: mountKeymapTab,
    }),
    /// #endif
    editor: setting.tab({
        id: "editor",
        section: "workspace",
        icon: "iconEdit",
        title: () => window.znotes.languages.editor,
        desc: () => window.znotes.languages.configDescEditor,
        defaultSave: editorConfigApi.patch,
    }, registerEditorTab),
    file: setting.tab({
        id: "file",
        section: "workspace",
        icon: "iconFiles",
        title: () => window.znotes.languages.fileTree,
        desc: () => window.znotes.languages.configDescDocuments,
        defaultSave: fileConfigApi.patch,
    }, registerFileTab),
    search: setting.tab({
        id: "search",
        section: "workspace",
        icon: "iconSearch",
        title: () => window.znotes.languages.search,
        desc: () => window.znotes.languages.configDescSearch,
        defaultSave: searchConfigApi.patch,
    }, registerSearchTab),
    export: setting.tab({
        id: "export",
        section: "workspace",
        icon: "iconUpload",
        title: () => window.znotes.languages.configTabImportExport,
        desc: () => window.znotes.languages.configDescImportExport,
        defaultSave: exportConfigApi.patch,
    }, registerExportTab),
    assets: setting.panel({
        id: "assets",
        section: "workspace",
        icon: "iconImage",
        title: () => window.znotes.languages.assets,
        desc: () => window.znotes.languages.configDescAssets,
        searchStrings: collectAssetsTabSearchStrings,
        mount: mountAssetsTab,
    }),
    ai: setting.tab({
        id: "ai",
        section: "features",
        icon: "iconSparkles",
        title: () => window.znotes.languages.ai,
        desc: () => window.znotes.languages.configDescAi,
        defaultSave: aiConfigApi.patch,
        /// #if MOBILE
        hidden: () => isHuawei() || isDisabledFeature("ai"),
        /// #endif
    }, registerAiTab),
    flashcard: setting.tab({
        id: "flashcard",
        section: "features",
        icon: "iconRiffCard",
        title: () => window.znotes.languages.riffCard,
        desc: () => window.znotes.languages.configDescFlashcard,
        defaultSave: flashcardConfigApi.patch,
    }, registerFlashcardTab),
    /// #if !MOBILE
    bazaar: setting.panel({
        id: "bazaar",
        section: "features",
        icon: "iconBazaar",
        title: () => window.znotes.languages.bazaar,
        desc: () => window.znotes.languages.configDescBazaar,
        hidden: () => !!(isHuawei() || isInHarmony()),
        searchStrings: collectBazaarTabSearchStrings,
        mount: mountBazaarTab,
    }),
    /// #endif
    publish: setting.tab({
        id: "publish",
        section: "features",
        icon: "iconGlobe",
        title: () => window.znotes.languages.configTabPublish,
        desc: () => window.znotes.languages.configDescPublish,
        afterMount: mountAccessTab,
    }, registerPublishTab),
    connections: setting.tab({
        id: "connections",
        section: "features",
        icon: "iconPlugin",
        title: () => window.znotes.languages.configTabConnections,
        desc: () => window.znotes.languages.configDescConnections,
        afterMount: mountAccessTab,
    }, registerConnectionsTab),
    secretsVariables: setting.tab({
        id: "secretsVariables",
        section: "features",
        icon: "iconSquareAsterisk",
        title: () => window.znotes.languages.secretsVariables,
        desc: () => window.znotes.languages.configDescSecrets,
        defaultSave: secretsConfigApi.patch,
    }, registerSecretsVariablesTab),
    sync: setting.tab({
        id: "sync",
        section: "admin",
        icon: "iconCloud",
        title: () => window.znotes.languages.configGroupSync,
        desc: () => window.znotes.languages.configDescSync,
        defaultSave: patchSyncConfig,
        afterMount: mountSyncTabExtras,
    }, registerSyncTab),
    access: setting.tab({
        id: "access",
        section: "admin",
        icon: "iconLock",
        title: () => window.znotes.languages.configTabSecurity,
        desc: () => window.znotes.languages.configDescSecurity,
        afterMount: mountAccessTab,
    }, registerAccessTab),
    app: setting.tab({
        id: "app",
        section: "admin",
        icon: "iconLayoutGrid",
        title: () => window.znotes.languages.application,
        desc: () => window.znotes.languages.configDescApplication,
    }, registerAppTab),
    about: setting.tab({
        id: "about",
        section: "admin",
        icon: "iconInfo",
        title: () => window.znotes.languages.about,
        desc: () => window.znotes.languages.configDescAbout,
    }, registerAboutTab),
};

export type TSettingTab = keyof typeof settingTabs;

export const getSettingTab = (id: TSettingTab): SettingTab => settingTabs[id];

export interface ISettingTabShell<TId extends string = string> {
    id: TId;
    icon: string;
    title: string;
    desc: string;
    section: SettingSection;
    hidden?: boolean;
}

export const SETTING_SECTIONS: SettingSection[] = ["personal", "workspace", "features", "admin"];

export const getSettingSectionTitle = (section: SettingSection): string => ({
    personal: window.znotes.languages.configSectionPersonal,
    workspace: window.znotes.languages.configSectionWorkspace,
    features: window.znotes.languages.configSectionFeatures,
    admin: window.znotes.languages.configSectionAdmin,
}[section]);

let settingTabShellCache: ISettingTabShell<TSettingTab>[] | undefined;

export const getSettingTabDefs = (): ISettingTabShell<TSettingTab>[] => {
    if (settingTabShellCache) {
        return settingTabShellCache;
    }
    settingTabShellCache = (Object.entries(settingTabs) as [TSettingTab, SettingTab][]).map(([id, tab]) => ({
        id,
        icon: tab.icon,
        title: tab.title(),
        desc: tab.desc(),
        section: tab.section,
        hidden: tab.hidden?.(),
    }));
    return settingTabShellCache;
};

/** 移动端侧栏中设置标签页菜单项的 DOM `id` */
export const settingTabToMenuId = (tabId: string): string =>
    "menuConfig" + tabId[0].toUpperCase() + tabId.slice(1);
