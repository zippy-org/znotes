import {Constants} from "../../constants";
import {isBrowser, isMobile} from "../../util/functions";
import {updateHotkeyTip} from "../../protyle/util/compatibility";
import {editorConfigApi} from "./editorRuntime";
import type {SettingTabBuilder} from "../setting/builder";
/// #if !BROWSER
import {ipcRenderer} from "electron";
/// #endif

/** 编辑器 Tab：各组注册实现（由 setting/tabs.ts 调用） */
const registerEditorBehaviorGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("behavior", window.znotes.languages.configGroupBehavior);
    const readOnlyKeymap = window.znotes.config.keymap.general.editReadonly.custom;
    group.switch("editor.readOnly", {
        title: isMobile()
            ? window.znotes.languages.editReadonly
            : `${window.znotes.languages.editReadonly} <code class="fn__code${readOnlyKeymap ? "" : " fn__none"}">${updateHotkeyTip(readOnlyKeymap)}</code>`,
        desc: window.znotes.languages.editReadonlyTip,
    });
    group.switch("editor.spellcheck", {
        title: window.znotes.languages.spellcheck,
        desc: isBrowser() ? window.znotes.languages.spellcheckTip : window.znotes.languages.spellcheckTip2,
        /// #if !BROWSER
        afterMount: bindSpellcheckLanguagesVisibility,
        /// #endif
    });
    /// #if !BROWSER
    group.slot({
        key: "spellcheckLanguages",
        keywords: [
            window.znotes.languages.spellcheck,
            window.znotes.languages.spellcheckTip2,
        ],
        html: () => '<div class="fn__flex b3-label config-item fn__none"><div class="b3-chips" id="editor.spellcheckLanguages"></div></div>',
        afterMount: bindSpellcheckLanguagesChips,
    });
    /// #endif
    group.range("editor.codeTabSpaces", {
        title: window.znotes.languages.md29,
        desc: window.znotes.languages.md30,
        min: 0,
        max: 8,
        step: 2,
    });
    group.switch("editor.listLogicalOutdent", {
        title: window.znotes.languages.outlineOutdent,
        desc: window.znotes.languages.outlineOutdentTip,
    });
    group.switch("editor.listItemDotNumberClickFocus", {
        title: window.znotes.languages.listItemDotNumberClickFocus,
        desc: window.znotes.languages.listItemDotNumberClickFocusTip,
    });
    group.switch("editor.pasteURLAutoConvert", {
        title: window.znotes.languages.pasteURLAutoConvert,
        desc: window.znotes.languages.pasteURLAutoConvertTip,
    });
    group.number("editor.dynamicLoadBlocks", {
        title: window.znotes.languages.dynamicLoadBlocks,
        desc: window.znotes.languages.dynamicLoadBlocksTip,
        min: 48,
    });
};

/// #if !BROWSER
const bindSpellcheckLanguagesVisibility = async (root: HTMLElement) => {
    const spellcheckSwitch = root.querySelector<HTMLInputElement>(`#${CSS.escape("editor.spellcheck")}`);
    if (!spellcheckSwitch) {
        return;
    }
    const toggleWrap = () => {
        root.querySelector(`#${CSS.escape("editor.spellcheckLanguages")}`)?.closest(".config-item")?.classList.toggle("fn__none", !spellcheckSwitch.checked);
    };
    spellcheckSwitch.addEventListener("change", toggleWrap);
    toggleWrap();
};

const bindSpellcheckLanguagesChips = async (root: HTMLElement) => {
    const el = root.querySelector<HTMLDivElement>(`#${CSS.escape("editor.spellcheckLanguages")}`);
    if (!el) {
        return;
    }
    const languages: string[] = await ipcRenderer.invoke(Constants.ZNOTES_GET, {
        cmd: "availableSpellCheckerLanguages",
    });
    el.innerHTML = languages.map((item) =>
        `<div class="fn__pointer b3-chip b3-chip--middle${window.znotes.config.editor.spellcheckLanguages.includes(item) ? " b3-chip--current" : ""}">${item}</div>`
    ).join("");
    el.addEventListener("click", (event) => {
        const target = event.target as Element;
        if (target.classList.contains("b3-chip")) {
            target.classList.toggle("b3-chip--current");
            const selected = Array.from(el.querySelectorAll(".b3-chip--current")).map((chip) => chip.textContent || "");
            ipcRenderer.send(Constants.ZNOTES_CMD, {
                cmd: "setSpellCheckerLanguages",
                languages: selected,
            });
            editorConfigApi.patch("spellcheckLanguages", selected);
        }
    });
};
/// #endif

const registerEditorBlockFeaturesGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("blockFeatures", window.znotes.languages.configGroupBlockFeatures);
    group.switch("editor.displayNetImgMark", {
        title: window.znotes.languages.md7,
        desc: window.znotes.languages.md8,
    });
    group.switch("editor.displayBookmarkIcon", {
        title: window.znotes.languages.md12,
        desc: window.znotes.languages.md16,
    });
    group.switch("editor.embedBlockBreadcrumb", {
        title: window.znotes.languages.embedBlockBreadcrumb,
        desc: window.znotes.languages.embedBlockBreadcrumbTip,
    });
    group.select("editor.headingEmbedMode", {
        title: window.znotes.languages.headingEmbedMode,
        desc: window.znotes.languages.headingEmbedModeTip,
        options: [
            {value: 0, label: window.znotes.languages.showHeadingWithBlocks},
            {value: 1, label: window.znotes.languages.showHeadingOnlyTitle},
            {value: 2, label: window.znotes.languages.showHeadingOnlyBlocks},
        ],
    });
    group.switch("editor.codeLineWrap", {
        title: window.znotes.languages.md31,
        desc: window.znotes.languages.md32,
    });
    group.switch("editor.codeLigatures", {
        title: window.znotes.languages.md2,
        desc: window.znotes.languages.md3,
    });
    group.switch("editor.codeSyntaxHighlightLineNum", {
        title: window.znotes.languages.md27,
        desc: window.znotes.languages.md28,
    });
};

const registerEditorBidirectionalGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("bidirectional", window.znotes.languages.configGroupBidirectionalLinks);
    group.switch("editor.onlySearchForDoc", {
        title: window.znotes.languages.onlySearchForDoc,
        desc: window.znotes.languages.onlySearchForDocTip,
    });
    group.number("editor.blockRefDynamicAnchorTextMaxLen", {
        title: window.znotes.languages.md37,
        desc: window.znotes.languages.md38,
        min: 1,
        max: 5120,
    });
    group.switch("editor.virtualBlockRef", {
        title: window.znotes.languages.md33,
        desc: window.znotes.languages.md34,
    });
    group.textBlock("editor.virtualBlockRefInclude", {
        title: window.znotes.languages.md9,
        desc: window.znotes.languages.md36,
        mode: "textarea",
    });
    group.textBlock("editor.virtualBlockRefExclude", {
        title: window.znotes.languages.md35,
        desc: window.znotes.languages.md41,
        mode: "textarea",
    });
    group.switch("editor.backlinkContainChildren", {
        title: window.znotes.languages.backlinkContainChildren,
        desc: window.znotes.languages.backlinkContainChildrenTip,
    });
    group.number("editor.backlinkExpandCount", {
        title: window.znotes.languages.backlinkExpand,
        desc: window.znotes.languages.backlinkExpandTip,
        min: 0,
        max: 512,
    });
    group.number("editor.backmentionExpandCount", {
        title: window.znotes.languages.backmentionExpand,
        desc: window.znotes.languages.backmentionExpandTip,
        min: -1,
        max: 512,
    });
};

const registerEditorMarkdownInlineGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("markdownInline", window.znotes.languages.configGroupMarkdownInlineSyntax);
    group.switch("editor.markdown.inlineAsterisk", {
        title: window.znotes.languages.editorMarkdownInlineAsterisk,
        desc: window.znotes.languages.editorMarkdownInlineAsteriskTip,
    });
    group.switch("editor.markdown.inlineUnderscore", {
        title: window.znotes.languages.editorMarkdownInlineUnderscore,
        desc: window.znotes.languages.editorMarkdownInlineUnderscoreTip,
    });
    group.switch("editor.markdown.inlineSup", {
        title: window.znotes.languages.editorMarkdownInlineSup,
        desc: window.znotes.languages.editorMarkdownInlineSupTip,
    });
    group.switch("editor.markdown.inlineSub", {
        title: window.znotes.languages.editorMarkdownInlineSub,
        desc: window.znotes.languages.editorMarkdownInlineSubTip,
    });
    group.switch("editor.markdown.inlineTag", {
        title: window.znotes.languages.editorMarkdownInlineTag,
        desc: window.znotes.languages.editorMarkdownInlineTagTip,
    });
    group.switch("editor.markdown.inlineMath", {
        title: window.znotes.languages.editorMarkdownInlineMath,
        desc: window.znotes.languages.editorMarkdownInlineMathTip,
    });
    group.switch("editor.markdown.inlineStrikethrough", {
        title: window.znotes.languages.editorMarkdownInlineStrikethrough,
        desc: window.znotes.languages.editorMarkdownInlineStrikethroughTip,
    });
    group.switch("editor.markdown.inlineMark", {
        title: window.znotes.languages.editorMarkdownInlineMark,
        desc: window.znotes.languages.editorMarkdownInlineMarkTip,
    });
};

const registerEditorAdvancedGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("advanced", window.znotes.languages.configGroupAdvanced);
    group.text("editor.plantUMLServePath", {
        title: window.znotes.languages.md39,
        desc: window.znotes.languages.md40,
    });
    group.textBlock("editor.katexMacros", {
        title: window.znotes.languages.katexMacros,
        desc: window.znotes.languages.katexMacrosTip,
        mode: "textarea",
    });
    group.switch("editor.allowSVGScript", {
        title: window.znotes.languages.allowSVGScript,
        desc: window.znotes.languages.allowSVGScriptTip,
    });
    group.switch("editor.allowHTMLBLockScript", {
        title: window.znotes.languages.allowHTMLBLockScript,
        desc: window.znotes.languages.allowHTMLBLockScriptTip,
    });
};

export const registerEditorTab = (tab: SettingTabBuilder) => {
    registerEditorBehaviorGroup(tab);
    registerEditorBlockFeaturesGroup(tab);
    registerEditorBidirectionalGroup(tab);
    registerEditorMarkdownInlineGroup(tab);
    registerEditorAdvancedGroup(tab);
};
