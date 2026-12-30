import type {SettingTabBuilder} from "../setting/builder";

const registerSearchQueryGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("query", window.znotes.languages.configGroupSearchScope);

    group.switchQuery({
        key: "blockType",
        title: window.znotes.languages.searchBlockType,
        footer: `[1] ${window.znotes.languages.containerBlockTip1}`,
        items: [
            {kind: "switch", id: "search.mathBlock", label: window.znotes.languages.math, icon: "iconMath"},
            {kind: "switch", id: "search.table", label: window.znotes.languages.table, icon: "iconTable"},
            {kind: "switch", id: "search.paragraph", label: window.znotes.languages.paragraph, icon: "iconParagraph"},
            {kind: "switch", id: "search.heading", label: window.znotes.languages.headings, icon: "iconHeadings"},
            {kind: "switch", id: "search.codeBlock", label: window.znotes.languages.code, icon: "iconCode"},
            {kind: "switch", id: "search.htmlBlock", label: "HTML", icon: "iconHTML5"},
            {kind: "switch", id: "search.databaseBlock", label: window.znotes.languages.database, icon: "iconDatabase"},
            {kind: "switch", id: "search.embedBlock", label: window.znotes.languages.embedBlock, icon: "iconSQL"},
            {kind: "switch", id: "search.videoBlock", label: window.znotes.languages.video, icon: "iconVideo"},
            {kind: "switch", id: "search.audioBlock", label: window.znotes.languages.audio, icon: "iconRecord"},
            {kind: "switch", id: "search.iframeBlock", label: "IFrame", icon: "iconGlobe"},
            {kind: "switch", id: "search.widgetBlock", label: window.znotes.languages.widget, icon: "iconBoth"},
            {kind: "switch", id: "search.blockquote", label: `${window.znotes.languages.quote} <sup>[1]</sup>`, icon: "iconQuote"},
            {kind: "switch", id: "search.callout", label: `${window.znotes.languages.callout} <sup>[1]</sup>`, icon: "iconCallout"},
            {kind: "switch", id: "search.superBlock", label: `${window.znotes.languages.superBlock} <sup>[1]</sup>`, icon: "iconSuper"},
            {kind: "switch", id: "search.list", label: `${window.znotes.languages.list1} <sup>[1]</sup>`, icon: "iconList"},
            {kind: "switch", id: "search.listItem", label: `${window.znotes.languages.listItem} <sup>[1]</sup>`, icon: "iconListItem"},
            {kind: "switch", id: "search.document", label: window.znotes.languages.doc, icon: "iconFile"},
        ],
    });
    group.switchQuery({
        key: "blockAttr",
        title: window.znotes.languages.searchBlockAttr,
        items: [
            {kind: "switch", id: "search.name", label: window.znotes.languages.name, icon: "iconN"},
            {kind: "switch", id: "search.alias", label: window.znotes.languages.alias, icon: "iconA"},
            {kind: "switch", id: "search.memo", label: window.znotes.languages.memo, icon: "iconM"},
            {kind: "switch", id: "search.ial", label: window.znotes.languages.allAttrs},
        ],
    });
    group.switchQuery({
        key: "backmention",
        title: window.znotes.languages.searchBackmention,
        items: [
            {kind: "switch", id: "search.backlinkMentionName", label: window.znotes.languages.name},
            {kind: "switch", id: "search.backlinkMentionAlias", label: window.znotes.languages.alias},
            {kind: "switch", id: "search.backlinkMentionAnchor", label: window.znotes.languages.anchor},
            {kind: "switch", id: "search.backlinkMentionDoc", label: window.znotes.languages.docName},
            {kind: "number", id: "search.backlinkMentionKeywordsLimit", label: window.znotes.languages.keywordsLimit, min: 1, max: 10240},
        ],
    });
    group.switchQuery({
        key: "virtualRef",
        title: window.znotes.languages.searchVirtualRef,
        items: [
            {kind: "switch", id: "search.virtualRefName", label: window.znotes.languages.name},
            {kind: "switch", id: "search.virtualRefAlias", label: window.znotes.languages.alias},
            {kind: "switch", id: "search.virtualRefAnchor", label: window.znotes.languages.anchor},
            {kind: "switch", id: "search.virtualRefDoc", label: window.znotes.languages.docName},
        ],
    });
    group.switchQuery({
        key: "index",
        title: window.znotes.languages.searchIndex,
        items: [
            {kind: "switch", id: "search.indexAssetPath", label: window.znotes.languages.indexAssetPath},
        ],
    });
};

const registerSearchLimitsGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("limits", window.znotes.languages.configGroupSearchResults);

    group.number("search.limit", {
        title: window.znotes.languages.searchLimit,
        desc: `${window.znotes.languages.searchLimit1}<br>${window.znotes.languages.searchLimit2}`,
        min: 32,
        max: 10240,
    });
    group.switch("search.caseSensitive", {
        title: window.znotes.languages.searchCaseSensitive,
        desc: window.znotes.languages.searchCaseSensitive1,
    });
    group.switch("search.hanSensitive", {
        title: window.znotes.languages.searchHanSensitive,
        desc: window.znotes.languages.searchHanSensitive1,
    });
};

export const registerSearchTab = (tab: SettingTabBuilder) => {
    registerSearchQueryGroup(tab);
    registerSearchLimitsGroup(tab);
};
