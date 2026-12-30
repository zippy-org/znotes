import {fetchPost, fetchSyncPost} from "../../util/fetch";
import {MenuItem} from "../../menus/Menu";
import {copySubMenu, exportMd, movePathToMenu, openFileAttr} from "../../menus/commonMenuItem";
import {deleteFile} from "../../editor/deleteFile";
import {encodeBase64, updateHotkeyTip} from "../util/compatibility";
/// #if !MOBILE
import {openBacklink, openGraph, openOutline} from "../../layout/dock/util";
import * as path from "path";
/// #else
import {openMobileFileById} from "../../mobile/editor";
/// #endif
import {Constants} from "../../constants";
import {openCardByData} from "../../card/openCard";
import {viewCards} from "../../card/viewCards";
import {getDisplayName, getNotebookName, isEncryptedBox, pathPosix, useShell} from "../../util/pathName";
import {makeCard, quickMakeCard} from "../../card/makeCard";
import {emitOpenMenu} from "../../plugin/EventBus";
import * as dayjs from "dayjs";
import {hideTooltip} from "../../dialog/tooltip";
import {popSearch} from "../../mobile/menu/search";
import {openSearch} from "../../search/spread";
import {openDocHistory} from "../../history/doc";
import {openNewWindowById} from "../../window/openNewWindow";
import {transferBlockRef} from "../../menus/block";
import {addEditorToDatabase} from "../render/av/addToDatabase";
import {openFileById} from "../../editor/util";
import {hasTopClosestByClassName} from "../util/hasClosest";
import {showMessage} from "../../dialog/message";
import {removeZWJ} from "../util/normalizeText";

export const openTitleMenu = (protyle: IProtyle, position: IPosition, from: string) => {
    hideTooltip();
    if (!window.znotes.menus.menu.element.classList.contains("fn__none") &&
        window.znotes.menus.menu.element.getAttribute("data-name") === Constants.MENU_TITLE) {
        window.znotes.menus.menu.remove();
        return;
    }
    const docInfoParam: IObject = {
        id: protyle.block.rootID
    };
    if (isEncryptedBox(protyle.notebookId)) {
        docInfoParam.notebook = protyle.notebookId;
    }
    fetchPost("/api/block/getDocInfo", docInfoParam, (response) => {
        window.znotes.menus.menu.remove();
        window.znotes.menus.menu.element.setAttribute("data-name", Constants.MENU_TITLE);
        const popoverElement = hasTopClosestByClassName(protyle.element, "block__popover", true);
        window.znotes.menus.menu.element.setAttribute("data-from", popoverElement ? popoverElement.dataset.level + "popover-" + from : "app-" + from);
        const submenu = copySubMenu([protyle.block.rootID], true, undefined, protyle.block.showAll ? protyle.block.id : protyle.block.rootID);
        submenu.push({
            iconHTML: "",
            label: window.znotes.languages.copyDoc,
            accelerator: undefined,
            click: async () => {
                const [responseHTML, responseText] = await Promise.all([
                    fetchSyncPost("/api/block/getBlockDOM", {id: protyle.block.rootID}),
                    fetchSyncPost("/api/export/exportMdContent", {
                        id: protyle.block.rootID,
                        refMode: 3,
                        embedMode: 1,
                        yfm: false,
                        fillCSSVar: false,
                        adjustHeadingLevel: false
                    })
                ]);

                const textHTML = `<!--data-znotes='${encodeBase64(responseHTML.data.dom)}'-->${removeZWJ(responseHTML.data.dom)}`;
                await navigator.clipboard.write([
                    new ClipboardItem({
                        "text/plain": new Blob([responseText.data.content], {type: "text/plain"}),
                        "text/html": new Blob([textHTML], {type: "text/html"}),
                    })
                ]);

                showMessage(window.znotes.languages.copied);
            }
        });
        window.znotes.menus.menu.append(new MenuItem({
            id: "copy",
            label: window.znotes.languages.copy,
            icon: "iconCopy",
            type: "submenu",
            submenu,
        }).element);
        if (!protyle.disabled) {
            window.znotes.menus.menu.append(movePathToMenu([protyle.path]));
            const range = getSelection().rangeCount > 0 ? getSelection().getRangeAt(0) : undefined;
            window.znotes.menus.menu.append(new MenuItem({
                id: "addToDatabase",
                label: window.znotes.languages.addToDatabase,
                accelerator: window.znotes.config.keymap.general.addToDatabase.custom,
                icon: "iconDatabase",
                click: () => {
                    addEditorToDatabase(protyle, range, "title");
                }
            }).element);
            window.znotes.menus.menu.append(new MenuItem({
                id: "delete",
                icon: "iconTrashcan",
                label: window.znotes.languages.delete,
                click: () => {
                    deleteFile(protyle.notebookId, protyle.path);
                }
            }).element);
        }
        /// #if !MOBILE
        window.znotes.menus.menu.append(new MenuItem({id: "separator_1", type: "separator"}).element);
        window.znotes.menus.menu.append(new MenuItem({
            id: "outline",
            icon: "iconOutline",
            label: window.znotes.languages.outline,
            accelerator: window.znotes.config.keymap.editor.general.outline.custom,
            click: () => {
                openOutline({
                    app: protyle.app,
                    rootId: protyle.block.rootID,
                    title: protyle.options.render.title ? (protyle.title.editElement.textContent || window.znotes.languages.untitled) : "",
                    isPreview: !protyle.preview.element.classList.contains("fn__none")
                });
            }
        }).element);
        window.znotes.menus.menu.append(new MenuItem({
            id: "backlinks",
            icon: "iconLink",
            label: window.znotes.languages.backlinks,
            accelerator: window.znotes.config.keymap.editor.general.backlinks.custom,
            click: () => {
                openBacklink({
                    app: protyle.app,
                    blockId: protyle.block.id,
                    rootId: protyle.block.rootID,
                    useBlockId: protyle.block.showAll,
                    title: protyle.title ? (protyle.title.editElement.textContent || window.znotes.languages.untitled) : null
                });
            }
        }).element);
        window.znotes.menus.menu.append(new MenuItem({
            id: "graphView",
            icon: "iconGraph",
            label: window.znotes.languages.graphView,
            accelerator: window.znotes.config.keymap.editor.general.graphView.custom,
            click: () => {
                openGraph({
                    app: protyle.app,
                    blockId: protyle.block.id,
                    rootId: protyle.block.rootID,
                    useBlockId: protyle.block.showAll,
                    title: protyle.title ? (protyle.title.editElement.textContent || window.znotes.languages.untitled) : null
                });
            }
        }).element);
        /// #endif
        window.znotes.menus.menu.append(new MenuItem({id: "separator_2", type: "separator"}).element);
        window.znotes.menus.menu.append(new MenuItem({
            id: "attr",
            label: window.znotes.languages.attr,
            icon: "iconAttr",
            accelerator: window.znotes.config.keymap.editor.general.attr.custom + "/" + updateHotkeyTip("⇧" + window.znotes.languages.click),
            click() {
                openFileAttr(response.data.ial, "bookmark", protyle);
            }
        }).element);
        if (!window.znotes.config.readonly) {
            const isCardMade = !!response.data.ial[Constants.CUSTOM_RIFF_DECKS];
            if (!isEncryptedBox(protyle.notebookId)) {
            const riffCardMenu: IMenu[] = [{
                id: "spaceRepetition",
                iconHTML: "",
                label: window.znotes.languages.spaceRepetition,
                accelerator: window.znotes.config.keymap.editor.general.spaceRepetition.custom,
                click: () => {
                    fetchPost("/api/riff/getTreeRiffDueCards", {rootID: protyle.block.rootID}, (response) => {
                        openCardByData(protyle.app, response.data, "doc", protyle.block.rootID, response.data.name);
                    });
                }
            }, {
                id: "manage",
                iconHTML: "",
                label: window.znotes.languages.manage,
                click: () => {
                    fetchPost("/api/filetree/getHPathByID", {
                        id: protyle.block.rootID
                    }, (response) => {
                        viewCards(protyle.app, protyle.block.rootID, pathPosix().join(getNotebookName(protyle.notebookId), (response.data)), "Tree");
                    });
                }
            }, {
                id: isCardMade ? "removeCard" : "quickMakeCard",
                iconHTML: "",
                label: isCardMade ? window.znotes.languages.removeCard : window.znotes.languages.quickMakeCard,
                accelerator: window.znotes.config.keymap.editor.general.quickMakeCard.custom,
                click: () => {
                    let titleElement = protyle.title?.element;
                    if (!titleElement) {
                        titleElement = document.createElement("div");
                        titleElement.setAttribute("data-node-id", protyle.block.rootID);
                        titleElement.setAttribute(Constants.CUSTOM_RIFF_DECKS, response.data.ial[Constants.CUSTOM_RIFF_DECKS]);
                    }
                    quickMakeCard(protyle, [titleElement]);
                }
            }];
            if (window.znotes.config.flashcard.deck) {
                riffCardMenu.push({
                    id: "addToDeck",
                    iconHTML: "",
                    label: window.znotes.languages.addToDeck,
                    click: () => {
                        makeCard(protyle.app, [protyle.block.rootID]);
                    }
                });
            }
            window.znotes.menus.menu.append(new MenuItem({
                id: "riffCard",
                label: window.znotes.languages.riffCard,
                type: "submenu",
                icon: "iconRiffCard",
                submenu: riffCardMenu,
            }).element);
            }
        }
        window.znotes.menus.menu.append(new MenuItem({
            id: "search",
            label: window.znotes.languages.search,
            icon: "iconSearch",
            accelerator: window.znotes.config.keymap.general.search.custom,
            async click() {
                const searchPath = getDisplayName(protyle.path, false, true);
                /// #if MOBILE
                const pathResponse = await fetchSyncPost("/api/filetree/getHPathByPath", {
                    notebook: protyle.notebookId,
                    path: searchPath + ".sy"
                });
                popSearch(protyle.app, {
                    hasReplace: false,
                    hPath: pathPosix().join(getNotebookName(protyle.notebookId), pathResponse.data),
                    idPath: [pathPosix().join(protyle.notebookId, searchPath)],
                    page: 1,
                });
                /// #else
                openSearch({
                    app: protyle.app,
                    hotkey: Constants.DIALOG_SEARCH,
                    notebookId: protyle.notebookId,
                    searchPath
                });
                /// #endif
            }
        }).element);
        if (!protyle.disabled) {
            transferBlockRef(protyle.block.rootID);
        }
        window.znotes.menus.menu.append(new MenuItem({id: "separator_3", type: "separator"}).element);
        if (!protyle.model) {
            window.znotes.menus.menu.append(new MenuItem({
                id: "openBy",
                label: window.znotes.languages.openBy,
                icon: "iconOpen",
                click() {
                    /// #if !MOBILE
                    openFileById({
                        app: protyle.app,
                        id: protyle.block.id,
                        action: protyle.block.rootID !== protyle.block.id ? [Constants.CB_GET_ALL, Constants.CB_GET_FOCUS] : [Constants.CB_GET_CONTEXT],
                    });
                    /// #else
                    openMobileFileById(protyle.app, protyle.block.id, protyle.block.rootID !== protyle.block.id ? [Constants.CB_GET_ALL] : [Constants.CB_GET_CONTEXT]);
                    /// #endif
                }
            }).element);
        }
        /// #if !BROWSER
        window.znotes.menus.menu.append(new MenuItem({
            id: "openByNewWindow",
            label: window.znotes.languages.openByNewWindow,
            icon: "iconOpenWindow",
            click() {
                openNewWindowById(protyle.block.rootID);
            }
        }).element);
        window.znotes.menus.menu.append(new MenuItem({
            id: "showInFolder",
            icon: "iconFolder",
            label: window.znotes.languages.showInFolder,
            click: () => {
                useShell("showItemInFolder", path.join(window.znotes.config.system.dataDir, protyle.notebookId, protyle.path));
            }
        }).element);
        /// #endif
        if (!protyle.disabled) {
            window.znotes.menus.menu.append(new MenuItem({
                id: "fileHistory",
                label: window.znotes.languages.fileHistory,
                icon: "iconHistory",
                click() {
                    openDocHistory({
                        app: protyle.app,
                        id: protyle.block.rootID,
                        notebookId: protyle.notebookId,
                        pathString: response.data.name
                    });
                }
            }).element);
        }
        window.znotes.menus.menu.append(exportMd(protyle.block.showAll ? protyle.block.id : protyle.block.rootID));

        window.znotes.menus.menu.append(new MenuItem({id: "separator_4", type: "separator"}).element);
        if (protyle?.app?.plugins) {
            emitOpenMenu({
                plugins: protyle.app.plugins,
                type: "click-editortitleicon",
                detail: {
                    protyle,
                    data: response.data,
                },
                separatorPosition: "bottom",
            });
        }
        window.znotes.menus.menu.append(new MenuItem({
            id: "updateAndCreatedAt",
            iconHTML: "",
            type: "readonly",
            // 不能换行，否则移动端间距过大
            label: `${window.znotes.languages.modifiedAt} ${dayjs(response.data.ial.updated).format("YYYY-MM-DD HH:mm:ss")}<br>${window.znotes.languages.createdAt} ${dayjs(response.data.ial.id.substr(0, 14)).format("YYYY-MM-DD HH:mm:ss")}`
        }).element);
        /// #if MOBILE
        window.znotes.menus.menu.fullscreen();
        /// #else
        window.znotes.menus.menu.popup(position);
        /// #endif
    });
};
