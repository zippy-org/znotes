import {App} from "../../index";
import {Constants} from "../../constants";
import {fetchPost, fetchSyncPost} from "../../util/fetch";
import {escapeHtml} from "../../util/escape";
import {unicode2Emoji} from "../../emoji";
import {openMobileFileById, getCurrentEditor} from "../editor";
import {newFile, newFileInTree} from "../../util/newFile";
import {showMessage} from "../../dialog/message";
import {writeText} from "../../protyle/util/compatibility";
import {FAVORITE_ATTR} from "../../protyle/breadcrumb/notion";
import {popMenu} from "../menu";
import {openHistory} from "../../history/history";
import {getRecentDocs} from "../menu/getRecentDocs";
import {fetchNewDailyNote} from "../../util/mount";
import {movePathTo} from "../../util/pathName";
import {releaseDraftDoc} from "../../util/draftDocs";
import {deleteFile} from "../../editor/deleteFile";

// Notion's Android shell: a Home screen (pills, Recents cards, Favourites, Private),
// a floating bottom bar, a page header with back / share / more, a Search screen and
// bottom sheets. ZNotes' editor stays underneath; this module only replaces the chrome.

const PRIVATE_STORAGE_KEY = "znotes-notion-mobile-sections";
const FONT_ATTR = "custom-znotes-font";

const icons = {
    home: '<svg viewBox="0 0 16 16"><path fill="currentColor" d="M7.3 1.6a1.1 1.1 0 0 1 1.4 0l5.6 4.7c.3.2.4.5.4.9v6.4c0 .8-.6 1.4-1.4 1.4h-3c-.4 0-.7-.3-.7-.7v-3.4c0-.4-.3-.7-.7-.7H7.1c-.4 0-.7.3-.7.7v3.4c0 .4-.3.7-.7.7h-3c-.8 0-1.4-.6-1.4-1.4V7.2c0-.4.1-.7.4-.9z"/></svg>',
    chat: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="M10 3.2c4.1 0 7.3 2.8 7.3 6.3s-3.2 6.3-7.3 6.3c-.9 0-1.8-.1-2.6-.4L3.6 17l1.1-3.3C3.4 12.6 2.7 11.1 2.7 9.5c0-3.5 3.2-6.3 7.3-6.3z"/></svg>',
    calendar: '<svg viewBox="0 0 20 20"><rect x="3" y="3.6" width="14" height="13.4" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.45"/><path d="M3.4 7.4h13.2" stroke="currentColor" stroke-width="1.45"/><g fill="currentColor"><circle cx="7" cy="10.4" r=".95"/><circle cx="10" cy="10.4" r=".95"/><circle cx="13" cy="10.4" r=".95"/><circle cx="7" cy="13.4" r=".95"/><circle cx="10" cy="13.4" r=".95"/><circle cx="13" cy="13.4" r=".95"/></g></svg>',
    inbox: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="M3 10.6 5 5.2c.2-.6.8-1 1.4-1h7.2c.6 0 1.2.4 1.4 1l2 5.4v4c0 1-.8 1.8-1.8 1.8H4.8c-1 0-1.8-.8-1.8-1.8z"/><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="M3.2 10.6h3.9l.9 1.8h4l.9-1.8h3.9"/></svg>',
    search: '<svg viewBox="0 0 20 20"><circle cx="8.6" cy="8.6" r="6.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="m13.2 13.2 5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    compose: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M16.6 10.4v4.4c0 1.1-.9 2-2 2H5.2c-1.1 0-2-.9-2-2V5.4c0-1.1.9-2 2-2h4.4"/><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="m8.4 11.6.5-2.6 7-7c.5-.5 1.2-.5 1.7 0l.4.4c.5.5.5 1.2 0 1.7l-7 7z"/></svg>',
    sparkle: '<svg viewBox="0 0 20 20"><path fill="currentColor" d="M10 2.2c.3 0 .5.2.6.5l.9 3.3c.4 1.4 1.5 2.5 2.9 2.9l3.3.9c.3.1.5.3.5.6s-.2.5-.5.6l-3.3.9c-1.4.4-2.5 1.5-2.9 2.9l-.9 3.3c-.1.3-.3.5-.6.5s-.5-.2-.6-.5l-.9-3.3c-.4-1.4-1.5-2.5-2.9-2.9l-3.3-.9c-.3-.1-.5-.3-.5-.6s.2-.5.5-.6l3.3-.9c1.4-.4 2.5-1.5 2.9-2.9l.9-3.3c.1-.3.3-.5.6-.5z"/></svg>',
    chevronDown: '<svg viewBox="0 0 12 12"><path fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" d="m2.2 4.2 3.8 3.8 3.8-3.8"/></svg>',
    chevronRight: '<svg viewBox="0 0 12 12"><path fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" d="m4.2 2.2 3.8 3.8-3.8 3.8"/></svg>',
    back: '<svg viewBox="0 0 12 20"><path fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" d="M9.4 2.6 2.4 10l7 7.4"/></svg>',
    share: '<svg viewBox="0 0 18 22" preserveAspectRatio="none"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" d="M6 8.2H4.4c-1 0-1.8.8-1.8 1.8v8c0 1 .8 1.8 1.8 1.8h9.2c1 0 1.8-.8 1.8-1.8v-8c0-1-.8-1.8-1.8-1.8H12M9 13.4V1.8M5.4 5.2 9 1.6l3.6 3.6"/></svg>',
    more: '<svg viewBox="0 0 20 4"><circle cx="2" cy="2" r="1.85" fill="currentColor"/><circle cx="10" cy="2" r="1.85" fill="currentColor"/><circle cx="18" cy="2" r="1.85" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 16 16"><path d="M8 1v14M1 8h14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    close: '<svg viewBox="0 0 16 16"><path d="m2 2 12 12M14 2 2 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    filter: '<svg viewBox="0 0 20 14"><path d="M1 1.2h18M4.2 7h11.6M7.6 12.8h4.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>',
    star: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="m10 2.4 2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.2l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/></svg>',
    starOff: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="m10 2.4 2.3 4.8 5.2.7-3.8 3.6.9 5.2L10 14.2l-4.6 2.5.9-5.2-3.8-3.6 5.2-.7z"/><path d="m2.6 2.6 14.8 14.8" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/></svg>',
    link: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" d="m8.6 11.4 2.8-2.8M7.4 9.2 5.6 11a3 3 0 0 0 4.2 4.2l1.8-1.8M12.6 10.8l1.8-1.8a3 3 0 0 0-4.2-4.2L8.4 6.6"/></svg>',
    clipboard: '<svg viewBox="0 0 20 20"><rect x="4.4" y="3.6" width="11.2" height="14" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.45"/><path fill="none" stroke="currentColor" stroke-width="1.45" d="M7.4 3.6c0-.7.5-1.2 1.2-1.2h2.8c.7 0 1.2.5 1.2 1.2v.6c0 .4-.3.6-.6.6H8c-.3 0-.6-.2-.6-.6z"/></svg>',
    duplicate: '<svg viewBox="0 0 20 20"><rect x="6.4" y="6.4" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.45"/><path fill="none" stroke="currentColor" stroke-width="1.45" d="M13.6 4.4v-.2c0-1-.8-1.8-1.8-1.8H4.4c-1 0-1.8.8-1.8 1.8v7.4c0 1 .8 1.8 1.8 1.8h.2"/></svg>',
    moveTo: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" d="M3 16.4v-3.6c0-1.8 1.4-3.2 3.2-3.2h11M13.4 5.8l3.8 3.8-3.8 3.8"/></svg>',
    trash: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" d="M3.4 5.2h13.2M8 5V3.6c0-.6.4-1 1-1h2c.6 0 1 .4 1 1V5M5 5.2l.8 11c.1.9.8 1.4 1.6 1.4h5.2c.8 0 1.5-.6 1.6-1.4l.8-11M8.4 8.6v6M11.6 8.6v6"/></svg>',
    image: '<svg viewBox="0 0 20 20"><rect x="2.6" y="4" width="14.8" height="12" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.45"/><circle cx="7" cy="8.2" r="1.3" fill="currentColor"/><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="m3 14 4-3.6 3 2.6 2.6-2.4L17 14"/></svg>',
    folder: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="M2.6 6c0-1 .8-1.8 1.8-1.8h3.4l1.8 1.8h6c1 0 1.8.8 1.8 1.8v6.6c0 1-.8 1.8-1.8 1.8H4.4c-1 0-1.8-.8-1.8-1.8zM2.6 8.4h14.8"/></svg>',
    lock: '<svg viewBox="0 0 20 20"><rect x="4" y="8.6" width="12" height="9" rx="1.8" fill="none" stroke="currentColor" stroke-width="1.45"/><path fill="none" stroke="currentColor" stroke-width="1.45" d="M6.6 8.6V6.4a3.4 3.4 0 0 1 6.6-1.1"/><circle cx="10" cy="13" r="1.1" fill="currentColor"/></svg>',
    settings: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="2.6" fill="none" stroke="currentColor" stroke-width="1.45"/><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round" d="M8.6 2.6h2.8l.5 2.2 1.5.9 2.1-.7 1.4 2.4-1.6 1.5v1.8l1.6 1.5-1.4 2.4-2.1-.7-1.5.9-.5 2.2H8.6l-.5-2.2-1.5-.9-2.1.7-1.4-2.4 1.6-1.5V9.1L3.1 7.6l1.4-2.4 2.1.7 1.5-.9z"/></svg>',
    history: '<svg viewBox="0 0 20 20"><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" d="M3.2 10a6.8 6.8 0 1 0 2-4.8L3.2 7.2M3.2 3.6v3.6h3.6M10 6.4V10l2.6 1.6"/></svg>',
    lockFill: '<svg viewBox="0 0 20 20"><path fill="currentColor" d="M10 2.2a4.4 4.4 0 0 0-4.4 4.4v2H5.2c-1 0-1.8.8-1.8 1.8v6.2c0 1 .8 1.8 1.8 1.8h9.6c1 0 1.8-.8 1.8-1.8v-6.2c0-1-.8-1.8-1.8-1.8h-.4v-2A4.4 4.4 0 0 0 10 2.2zm-2.6 6.4v-2a2.6 2.6 0 0 1 5.2 0v2zM10 11.6a1.5 1.5 0 0 1 .8 2.8v1.4H9.2v-1.4a1.5 1.5 0 0 1 .8-2.8z"/></svg>',
    help: '<svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7.6" fill="none" stroke="currentColor" stroke-width="1.45"/><path fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" d="M7.9 7.9a2.2 2.2 0 1 1 3 2c-.6.3-.9.8-.9 1.4v.4"/><circle cx="10" cy="14.1" r=".95" fill="currentColor"/></svg>',
    menu: '<svg viewBox="0 0 20 20"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.45" stroke-linecap="round"/></svg>',
};

interface IMobileDoc {
    id: string;
    icon: string;
    title: string;
    cover?: string;
    box?: string;
    path?: string;
    hpath?: string;
    viewedAt?: number;
}

let appRef: App;
let homeElement: HTMLElement;
let barElement: HTMLElement;
let pageBarElement: HTMLElement;
let searchElement: HTMLElement;
let homeVisible = true;
let resetStackOnOpen = false;
let favoriteIds: string[] = [];

const lang = (key: string, fallback: string) => (window.znotes.languages as IObject)[key] || fallback;

const iconHTML = (icon: string, className: string) => unicode2Emoji(icon || window.znotes.storage[Constants.LOCAL_IMAGES].file, className, true);

const readIAL = (ial: string, name: string) => {
    const match = new RegExp(`\\b${name}="([^"]*)"`).exec(ial || "");
    if (!match) {
        return "";
    }
    const textarea = document.createElement("textarea");
    textarea.innerHTML = match[1];
    return textarea.value;
};

const coverStyle = (titleImg: string) => {
    if (!titleImg) {
        return "";
    }
    return titleImg.replace(/"/g, "'");
};

const readSections = (): Record<string, boolean> => {
    try {
        return JSON.parse(localStorage.getItem(PRIVATE_STORAGE_KEY) || "{}");
    } catch {
        return {};
    }
};

const setSectionCollapsed = (type: string, collapsed: boolean) => {
    const state = readSections();
    state[type] = collapsed;
    try {
        localStorage.setItem(PRIVATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
        // 本地存储不可用时只影响本次会话
    }
};

const docsByIds = async (ids: string[]) => {
    if (ids.length === 0) {
        return {} as Record<string, { ial: string, box: string, path: string, hpath: string }>;
    }
    const response = await fetchSyncPost("/api/query/sql", {
        stmt: `SELECT id, ial, box, path, hpath FROM blocks WHERE type = 'd' AND id IN (${ids.map(id => `'${id.replace(/[^0-9a-z-]/g, "")}'`).join(",")})`
    });
    const result: Record<string, { ial: string, box: string, path: string, hpath: string }> = {};
    (response.data || []).forEach((item: { id: string, ial: string, box: string, path: string, hpath: string }) => {
        result[item.id] = item;
    });
    return result;
};

/* ---------------------------------------------------------------- Home */

const rowHTML = (doc: IMobileDoc, depth = 0) => `<li class="nm-row" data-id="${doc.id}" style="--nm-depth:${depth}">
    <span class="nm-row__toggle" data-type="toggle">${icons.chevronRight}</span>
    <span class="nm-row__icon">${iconHTML(doc.icon, "nm-row__emoji")}</span>
    <span class="nm-row__text">${escapeHtml(doc.title)}</span>
    <span class="nm-row__action" data-type="more">${icons.more}</span>
    <span class="nm-row__action nm-row__action--plus" data-type="add">${icons.plus}</span>
</li>`;

const cardHTML = (doc: IMobileDoc) => `<div class="nm-card" data-id="${doc.id}">
    <div class="nm-card__cover"${doc.cover ? ` style="${coverStyle(doc.cover)}"` : ""}></div>
    <span class="nm-card__icon">${iconHTML(doc.icon, "nm-card__emoji")}</span>
    <div class="nm-card__title">${escapeHtml(doc.title)}</div>
</div>`;

const sectionHTML = (type: string, label: string, collapsed: boolean, actions = false) => `<section class="nm-section${collapsed ? " nm-section--collapsed" : ""}" data-type="${type}">
    <div class="nm-section__head">
        <span class="nm-section__title" data-type="collapse">${escapeHtml(label)}<span class="nm-section__chevron">${collapsed ? icons.chevronRight : icons.chevronDown}</span></span>
        ${actions ? `<span class="nm-row__action" data-type="section-more">${icons.more}</span><span class="nm-row__action nm-row__action--plus" data-type="section-add">${icons.plus}</span>` : ""}
    </div>
    ${type === "recents" ? '<div class="nm-cards"></div>' : '<ul class="nm-list"></ul>'}
</section>`;

const renderHome = () => {
    const sections = readSections();
    const initial = userInitial();
    homeElement.innerHTML = `<div class="nm-home__scroll">
    <div class="nm-home__top">
        <button class="nm-avatar" data-type="workspace"><span>${escapeHtml(initial)}</span></button>
        <button class="nm-pill nm-pill--active" data-type="home">${icons.home}</button>
        <button class="nm-pill" data-type="chat">${icons.chat}</button>
        <button class="nm-pill" data-type="calendar">${icons.calendar}</button>
        <button class="nm-pill" data-type="inbox">${icons.inbox}</button>
    </div>
    ${sectionHTML("recents", lang("notionRecents", "Recents"), sections.recents === true)}
    ${sectionHTML("favorites", lang("notionFavorites", "Favourites"), sections.favorites === true)}
    ${sectionHTML("private", lang("notionPrivate", "Private"), sections.private !== false, true)}
</div>
<div class="nm-home__fade"></div>`;
    loadHomeData();
};

const loadHomeData = () => {
    fetchPost("/api/storage/getRecentDocs", {sortBy: "viewedAt"}, async (response) => {
        const recents: IMobileDoc[] = (response.data || []).slice(0, 12).map((item: { rootID: string, icon: string, title: string }) => ({
            id: item.rootID,
            icon: item.icon,
            title: item.title,
        }));
        const info = await docsByIds(recents.map(item => item.id));
        recents.forEach(item => {
            item.cover = readIAL(info[item.id]?.ial, "title-img");
        });
        const cardsElement = homeElement.querySelector('.nm-section[data-type="recents"] .nm-cards');
        if (cardsElement) {
            cardsElement.innerHTML = recents.map(cardHTML).join("");
            cardsElement.parentElement.classList.toggle("fn__none", recents.length === 0);
        }
    });
    fetchPost("/api/query/sql", {
        stmt: `SELECT b.id AS id, b.content AS title, a.value AS sort, b.ial AS ial FROM attributes a JOIN blocks b ON b.id = a.block_id WHERE a.name = '${FAVORITE_ATTR}' AND a.value != '' AND b.type = 'd' ORDER BY a.value ASC LIMIT 256`
    }, (response) => {
        const docs: IMobileDoc[] = (response.data || []).map((item: { id: string, title: string, ial: string }) => ({
            id: item.id,
            title: item.title,
            icon: readIAL(item.ial, "icon"),
        }));
        favoriteIds = docs.map(doc => doc.id);
        const listElement = homeElement.querySelector('.nm-section[data-type="favorites"] .nm-list');
        if (listElement) {
            listElement.innerHTML = docs.map(doc => rowHTML(doc)).join("");
            listElement.parentElement.classList.toggle("fn__none", docs.length === 0);
        }
    });
    const notebook = window.znotes.notebooks.find(item => !item.closed);
    if (notebook) {
        fetchPost("/api/filetree/listDocsByPath", {notebook: notebook.id, path: "/", app: Constants.ZNOTES_APPID}, (response) => {
            const files: IFile[] = response.data?.files || [];
            const listElement = homeElement.querySelector('.nm-section[data-type="private"] .nm-list');
            if (listElement) {
                listElement.innerHTML = files.map(file => rowHTML({
                    id: file.id,
                    icon: file.icon,
                    title: file.name.replace(/\.sy$/, ""),
                })).join("");
            }
        });
    }
};

const toggleRow = (rowElement: HTMLElement) => {
    const next = rowElement.nextElementSibling;
    if (next?.classList.contains("nm-children")) {
        next.remove();
        rowElement.classList.remove("nm-row--expanded");
        return;
    }
    rowElement.classList.add("nm-row--expanded");
    const depth = parseInt(rowElement.style.getPropertyValue("--nm-depth") || "0") + 1;
    const id = rowElement.getAttribute("data-id");
    fetchPost("/api/query/sql", {stmt: `SELECT box, path FROM blocks WHERE id = '${id}' AND type = 'd' LIMIT 1`}, (response) => {
        const row = response.data?.[0];
        if (!row) {
            return;
        }
        fetchPost("/api/filetree/listDocsByPath", {notebook: row.box, path: row.path, app: Constants.ZNOTES_APPID}, (listResponse) => {
            if (!rowElement.classList.contains("nm-row--expanded")) {
                return;
            }
            const files: IFile[] = listResponse.data?.files || [];
            const html = files.length ? files.map(file => rowHTML({
                id: file.id,
                icon: file.icon,
                title: file.name.replace(/\.sy$/, ""),
            }, depth)).join("") : `<li class="nm-row nm-row--empty" style="--nm-depth:${depth}">${lang("notionNoPages", "No pages inside")}</li>`;
            rowElement.insertAdjacentHTML("afterend", `<ul class="nm-children">${html}</ul>`);
        });
    });
};

const addSubPage = (id: string) => {
    fetchPost("/api/query/sql", {stmt: `SELECT box, path FROM blocks WHERE id = '${id}' AND type = 'd' LIMIT 1`}, (response) => {
        const row = response.data?.[0];
        if (row) {
            resetStackOnOpen = true;
            newFileInTree(appRef, row.box, row.path);
        }
    });
};

export const showNotionHome = () => {
    if (!homeElement) {
        return;
    }
    homeVisible = true;
    leaveShownDoc();
    document.body.classList.add("nm-body--home");
    document.body.classList.remove("nm-body--page");
    closeNotionSearch();
    loadHomeData();
};

const hideNotionHome = () => {
    homeVisible = false;
    document.body.classList.remove("nm-body--home");
    document.body.classList.add("nm-body--page");
};

export const isNotionHomeVisible = () => Boolean(homeElement) && homeVisible;

const openDoc = (id: string) => {
    resetStackOnOpen = homeVisible;
    openMobileFileById(appRef, id, [Constants.CB_GET_SCROLL]);
};

// 编辑器打开文档后由 setEditor 调用：离开主页，刷新页面顶栏
export const onNotionEditorShown = () => {
    if (!homeElement) {
        return;
    }
    if (resetStackOnOpen) {
        window.znotes.backStack = [];
        resetStackOnOpen = false;
    }
    hideNotionHome();
    closeNotionSearch();
    window.setTimeout(updatePageBar, 50);
    window.setTimeout(updatePageBar, 800);
};

/* ---------------------------------------------------------------- Page header */

// 与 Notion 一样，离开仍为空的新页面时将其删除
let shownRootID = "";
const leaveShownDoc = (nextRootID = "") => {
    if (shownRootID && shownRootID !== nextRootID) {
        releaseDraftDoc(shownRootID, () => {
            if (homeVisible) {
                loadHomeData();
            }
        }, true);
    }
    shownRootID = nextRootID;
};

const updatePageBar = () => {
    const protyle = getCurrentEditor()?.protyle;
    if (!protyle || !pageBarElement || !protyle.block.rootID) {
        return;
    }
    leaveShownDoc(protyle.block.rootID);
    const hasCover = Boolean(protyle.background?.element.classList.contains("protyle-background--img"));
    document.body.classList.toggle("nm-body--cover", hasCover);
    const font = protyle.background?.ial?.[FONT_ATTR] || "";
    protyle.element.setAttribute("data-nm-font", font);
    const titleElement = pageBarElement.querySelector(".nm-pagebar__title");
    const title = protyle.title?.editElement?.textContent || "";
    titleElement.querySelector(".nm-pagebar__name").textContent = title;
    fetchPost("/api/filetree/getHPathByID", {id: protyle.block.rootID}, (response) => {
        const parts = (response.data || "").split("/").filter(Boolean);
        titleElement.querySelector(".nm-pagebar__parent").textContent = parts.length > 1 ? parts[parts.length - 2] : "";
    });
    bindScroll(protyle);
};

let scrollBoundElement: HTMLElement;
let pageBarState = "";
const bindScroll = (protyle: IProtyle) => {
    const contentElement = protyle.contentElement;
    if (scrollBoundElement === contentElement) {
        onPageScroll();
        return;
    }
    scrollBoundElement = contentElement;
    contentElement.addEventListener("scroll", onPageScroll, {passive: true});
    onPageScroll();
};

const onPageScroll = () => {
    const protyle = getCurrentEditor()?.protyle;
    if (!protyle) {
        return;
    }
    const titleBottom = protyle.title?.element.getBoundingClientRect().bottom || 0;
    const scrolled = titleBottom < 100;
    if (scrolled && !document.body.classList.contains("nm-body--scrolled")) {
        pageBarElement.querySelector(".nm-pagebar__name").textContent = protyle.title?.editElement?.textContent || "";
    }
    document.body.classList.toggle("nm-body--scrolled", scrolled);
};

/* ---------------------------------------------------------------- Bottom sheets */

let sheetElement: HTMLElement;

const closeSheet = () => {
    if (!sheetElement) {
        return;
    }
    const element = sheetElement;
    sheetElement = undefined;
    element.classList.remove("nm-sheet--open");
    window.setTimeout(() => element.remove(), 220);
};

const openSheet = (html: string, onClick: (target: HTMLElement, sheet: HTMLElement) => void, className = "") => {
    closeSheet();
    const element = document.createElement("div");
    element.className = `nm-sheet ${className}`;
    element.innerHTML = `<div class="nm-sheet__scrim"></div><div class="nm-sheet__panel"><div class="nm-sheet__grabber"></div>${html}</div>`;
    document.body.appendChild(element);
    sheetElement = element;
    window.requestAnimationFrame(() => element.classList.add("nm-sheet--open"));
    element.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;
        if (target.classList.contains("nm-sheet__scrim")) {
            closeSheet();
            return;
        }
        const itemElement = target.closest("[data-action]") as HTMLElement;
        if (itemElement) {
            onClick(itemElement, element);
        }
    });
    return element;
};

const sheetItem = (action: string, icon: string, label: string, extra = "") => `<div class="nm-sheet__item${action === "bin" ? " nm-sheet__item--danger" : ""}" data-action="${action}">
    <span class="nm-sheet__icon">${icon}</span><span class="nm-sheet__label">${escapeHtml(label)}</span>${extra}
</div>`;

const toggleHTML = (on: boolean) => `<span class="nm-switch${on ? " nm-switch--on" : ""}"><span></span></span>`;

const openPageActions = async (id?: string) => {
    const protyle = getCurrentEditor()?.protyle;
    const docId = id || protyle?.block.rootID;
    if (!docId) {
        return;
    }
    const attrs = (await fetchSyncPost("/api/attr/getBlockAttrs", {id: docId})).data || {};
    const isFavorite = Boolean(attrs[FAVORITE_ATTR]);
    const readonly = attrs["custom-sy-readonly"] === "true";
    const font = attrs[FONT_ATTR] || "";
    const isCurrent = protyle && protyle.block.rootID === docId;
    const html = `<div class="nm-sheet__heading">${lang("notionActions", "Actions")}</div>
<div class="nm-sheet__group nm-fonts">
    <div class="nm-font${font === "" ? " nm-font--active" : ""}" data-action="font" data-font=""><span class="nm-font__ag">Ag</span><span class="nm-font__label">${lang("notionFontDefault", "Default")}</span></div>
    <div class="nm-font${font === "serif" ? " nm-font--active" : ""}" data-action="font" data-font="serif"><span class="nm-font__ag nm-font__ag--serif">Ag</span><span class="nm-font__label">${lang("notionFontSerif", "Serif")}</span></div>
    <div class="nm-font${font === "mono" ? " nm-font--active" : ""}" data-action="font" data-font="mono"><span class="nm-font__ag nm-font__ag--mono">Ag</span><span class="nm-font__label">${lang("notionFontMono", "Mono")}</span></div>
</div>
<div class="nm-sheet__group">
    ${sheetItem("favorite", isFavorite ? icons.starOff : icons.star, isFavorite ? lang("notionRemoveFavorite", "Remove from Favourites") : lang("notionAddFavorite", "Add to Favourites"))}
    ${sheetItem("share", icons.share, lang("notionShare", "Share"))}
    ${sheetItem("link", icons.link, lang("notionCopyLink", "Copy link"))}
    ${sheetItem("contents", icons.clipboard, lang("notionCopyContents", "Copy page contents"))}
    ${sheetItem("duplicate", icons.duplicate, lang("notionDuplicate", "Duplicate"))}
    ${sheetItem("move", icons.moveTo, lang("notionMoveTo", "Move to"))}
    ${sheetItem("bin", icons.trash, lang("notionMoveToBin", "Move to Bin"))}
</div>
<div class="nm-sheet__group">
    ${isCurrent ? sheetItem("cover", icons.image, lang("notionChangeCover", "Change cover")) : ""}
    ${sheetItem("breadcrumb", icons.folder, lang("notionViewBreadcrumb", "View breadcrumb"))}
</div>
<div class="nm-sheet__group">
    ${sheetItem("lock", icons.lock, lang("notionLockPage", "Lock page"), toggleHTML(readonly))}
    ${sheetItem("ai", icons.sparkle, lang("notionUseWithAI", "Use with AI"), `<span class="nm-sheet__chevron">${icons.chevronRight}</span>`)}
</div>`;
    openSheet(html, async (target) => {
        const action = target.getAttribute("data-action");
        const location = (await fetchSyncPost("/api/query/sql", {stmt: `SELECT box, path, hpath, content FROM blocks WHERE id = '${docId}' AND type = 'd' LIMIT 1`})).data?.[0];
        switch (action) {
            case "font": {
                const value = target.getAttribute("data-font");
                fetchPost("/api/attr/setBlockAttrs", {id: docId, attrs: {[FONT_ATTR]: value}});
                target.parentElement.querySelectorAll(".nm-font").forEach(item => item.classList.toggle("nm-font--active", item === target));
                if (isCurrent) {
                    protyle.element.setAttribute("data-nm-font", value);
                }
                return;
            }
            case "favorite":
                fetchPost("/api/attr/setBlockAttrs", {
                    id: docId,
                    attrs: {[FAVORITE_ATTR]: isFavorite ? "" : String(favoriteIds.length).padStart(4, "0")}
                }, () => window.setTimeout(loadHomeData, 400));
                showMessage(isFavorite ? lang("notionRemovedFavorite", "Removed from Favourites") : lang("notionAddedFavorite", "Added to Favourites"));
                break;
            case "share":
                closeSheet();
                window.setTimeout(() => openShareSheet(docId), 230);
                return;
            case "link":
                writeText(`znotes://blocks/${docId}`);
                showMessage(window.znotes.languages.copied);
                break;
            case "contents": {
                const response = await fetchSyncPost("/api/export/exportMdContent", {id: docId});
                writeText(response.data?.content || "");
                showMessage(window.znotes.languages.copied);
                break;
            }
            case "duplicate":
                fetchPost("/api/filetree/duplicateDoc", {id: docId}, (response) => {
                    if (response.data?.id) {
                        openDoc(response.data.id);
                    }
                });
                break;
            case "move":
                if (location) {
                    movePathTo({
                        cb: (toPath, toNotebook) => {
                            fetchPost("/api/filetree/moveDocs", {fromPaths: [location.path], toNotebook: toNotebook[0], toPath: toPath[0]});
                        },
                        paths: [location.path],
                        flashcard: false,
                        rootIDs: [docId],
                    });
                }
                break;
            case "bin":
                if (location) {
                    deleteFile(location.box, location.path);
                }
                break;
            case "cover":
                (protyle.background?.element.querySelector('[data-type="random"]') as HTMLElement)?.click();
                break;
            case "breadcrumb":
                showMessage(escapeHtml(location?.hpath || ""), 4000);
                break;
            case "lock": {
                const next = !readonly;
                fetchPost("/api/attr/setBlockAttrs", {id: docId, attrs: {"custom-sy-readonly": next ? "true" : "false"}}, () => {
                    if (isCurrent) {
                        openMobileFileById(appRef, docId, [Constants.CB_GET_SCROLL]);
                    }
                });
                target.querySelector(".nm-switch")?.classList.toggle("nm-switch--on", next);
                return;
            }
            case "ai":
                closeSheet();
                openAISheet(location?.content || "");
                return;
        }
        closeSheet();
    });
};

const shareDoc = (docId: string, title = "") => {
    const url = `znotes://blocks/${docId}`;
    if (navigator.share) {
        navigator.share({title, text: url}).catch(() => undefined);
    } else {
        writeText(url);
        showMessage(window.znotes.languages.copied);
    }
};

const userInitial = () => (window.znotes.user?.userName || window.znotes.config?.system?.workspaceDir?.split(/[\\/]/).pop() || "Z").trim().charAt(0).toUpperCase();

// Notion's "Share settings" sheet, limited to what ZNotes has: one owner, access protected by the
// server's access code, a link to share, and web publishing in Settings
const openShareSheet = (docId: string) => {
    const name = window.znotes.user?.userName || window.znotes.config?.system?.workspaceDir?.split(/[\\/]/).pop() || "ZNotes";
    const html = `<div class="nm-share__head">
    <span class="nm-share__help" data-action="help">${icons.help}</span>
    <span class="nm-share__title">${escapeHtml(lang("notionShareSettings", "Share settings"))}</span>
    <span class="nm-share__done" data-action="done">${escapeHtml(lang("notionDone", "Done"))}</span>
</div>
<div class="nm-share__tabs"><span class="nm-share__tab nm-share__tab--active" data-action="tab-share">${escapeHtml(lang("notionShare", "Share"))}</span><span class="nm-share__tab" data-action="tab-publish">${escapeHtml(lang("notionPublish", "Publish"))}</span></div>
<div class="nm-share__panel" data-panel="share">
    <div class="nm-share__member">
        <span class="nm-share__avatar">${escapeHtml(userInitial())}</span>
        <span class="nm-share__who"><span class="nm-share__name">${escapeHtml(name)} <span class="nm-share__you">(${escapeHtml(lang("notionYou", "You"))})</span></span><span class="nm-share__role">${escapeHtml(lang("notionFullAccess", "Full access"))}</span></span>
    </div>
    <div class="nm-share__label">${escapeHtml(lang("notionGeneralAccess", "General access"))}</div>
    <div class="nm-share__access" data-action="access"><span class="nm-share__tile">${icons.lockFill}</span><span>${escapeHtml(lang("notionAccessCode", "Protected by the access code"))}</span><span class="nm-share__chevron">${icons.chevronRight}</span></div>
    <button class="nm-share__button" data-action="link">${escapeHtml(lang("notionShareLink", "Share link"))}</button>
</div>
<div class="nm-share__panel fn__none" data-panel="publish">
    <div class="nm-share__note">${escapeHtml(lang("notionPublishTip", "Publish your workspace on the web from ZNotes settings."))}</div>
    <button class="nm-share__button" data-action="publish">${escapeHtml(lang("notionPublishSettings", "Publishing settings"))}</button>
</div>`;
    openSheet(html, (target, sheet) => {
        const action = target.getAttribute("data-action");
        if (action === "tab-share" || action === "tab-publish") {
            sheet.querySelectorAll(".nm-share__tab").forEach(item => item.classList.toggle("nm-share__tab--active", item === target));
            sheet.querySelectorAll(".nm-share__panel").forEach(item => item.classList.toggle("fn__none", item.getAttribute("data-panel") !== action.replace("tab-", "")));
            return;
        }
        if (action === "help") {
            showMessage(lang("notionShareHelp", "ZNotes is private: anyone with the server's access code can open your workspace."), 5000);
            return;
        }
        closeSheet();
        if (action === "link") {
            shareDoc(docId);
        } else if (action === "access") {
            document.getElementById("menuConfigAccess")?.click();
        } else if (action === "publish") {
            document.getElementById("menuConfigPublish")?.click();
        }
    }, "nm-sheet--share");
};

const openAISheet = (context = "") => {
    const html = `<div class="nm-sheet__heading">${lang("notionAskAI", "Ask AI")}</div>
<div class="nm-ai">
    <textarea class="nm-ai__input" rows="3" placeholder="${escapeHtml(lang("notionAskAIPlaceholder", "Ask anything…"))}">${context ? escapeHtml(context) + "\n\n" : ""}</textarea>
    <div class="nm-ai__answer fn__none"></div>
    <button class="nm-ai__send" data-action="send">${lang("notionAskAISend", "Send")}</button>
</div>`;
    const element = openSheet(html, (target, sheet) => {
        if (target.getAttribute("data-action") !== "send") {
            return;
        }
        const input = sheet.querySelector(".nm-ai__input") as HTMLTextAreaElement;
        const answer = sheet.querySelector(".nm-ai__answer");
        if (!input.value.trim()) {
            return;
        }
        answer.classList.remove("fn__none");
        answer.textContent = "…";
        fetchPost("/api/ai/chatGPT", {msg: input.value}, (response) => {
            answer.textContent = response.code === 0 ? (response.data || "") : (response.msg || lang("notionAINotConfigured", "AI is not configured"));
        });
    }, "nm-sheet--ai");
    window.setTimeout(() => (element.querySelector(".nm-ai__input") as HTMLTextAreaElement)?.focus(), 250);
};

/* ---------------------------------------------------------------- Workspace menu */

const openWorkspaceMenu = () => {
    const existing = document.querySelector(".nm-popover");
    if (existing) {
        existing.remove();
        return;
    }
    const element = document.createElement("div");
    element.className = "nm-popover";
    element.innerHTML = `<div class="nm-popover__scrim"></div><div class="nm-popover__panel">
    <div class="nm-popover__item" data-action="menu"><span class="nm-sheet__icon">${icons.menu}</span><span>${escapeHtml(lang("notionAllOptions", "All options"))}</span></div>
    <div class="nm-popover__sep"></div>
    <div class="nm-popover__item" data-action="settings"><span class="nm-sheet__icon">${icons.settings}</span><span>${escapeHtml(window.znotes.languages.config)}</span></div>
    <div class="nm-popover__item" data-action="history"><span class="nm-sheet__icon">${icons.history}</span><span>${escapeHtml(window.znotes.languages.dataHistory)}</span></div>
    <div class="nm-popover__item" data-action="new"><span class="nm-sheet__icon">${icons.compose}</span><span>${escapeHtml(lang("notionNewPage", "New page"))}</span></div>
</div>`;
    document.body.appendChild(element);
    element.addEventListener("click", (event) => {
        const item = (event.target as HTMLElement).closest("[data-action]");
        element.remove();
        if (!item) {
            return;
        }
        const action = item.getAttribute("data-action");
        if (action === "menu" || action === "settings") {
            popMenu();
        } else if (action === "history") {
            openHistory(appRef);
        } else if (action === "new") {
            resetStackOnOpen = homeVisible;
            newFile(appRef);
        }
    });
};

/* ---------------------------------------------------------------- Search */

const dayLabel = (time: number) => {
    const day = new Date(time);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.floor((today.getTime() - new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime()) / 86400000);
    if (diff <= 0) {
        return lang("notionToday", "Today");
    }
    if (diff === 1) {
        return lang("notionYesterday", "Yesterday");
    }
    if (diff < 7) {
        return lang("notionPast7Days", "Past 7 days");
    }
    if (diff < 30) {
        return lang("notionPast30Days", "Past 30 days");
    }
    return lang("notionOlder", "Older");
};

const searchItemHTML = (doc: IMobileDoc) => `<div class="nm-result" data-id="${doc.id}">
    <span class="nm-result__icon">${iconHTML(doc.icon, "nm-result__emoji")}</span>
    <span class="nm-result__body">
        <span class="nm-result__title">${doc.title}</span>
        ${doc.hpath ? `<span class="nm-result__path">${escapeHtml(lang("notionInParent", "in ${x}").replace("${x}", doc.hpath))}</span>` : ""}
    </span>
</div>`;

const parentName = (hpath: string) => {
    const parts = (hpath || "").split("/").filter(Boolean);
    if (parts.length > 1) {
        return parts[parts.length - 2];
    }
    const notebook = window.znotes.notebooks.find(item => !item.closed);
    return notebook?.name || "";
};

const renderSearchRecents = () => {
    const listElement = searchElement.querySelector(".nm-search__list");
    fetchPost("/api/storage/getRecentDocs", {sortBy: "viewedAt"}, async (response) => {
        const items: { rootID: string, icon: string, title: string, viewedAt: number }[] = (response.data || []).slice(0, 40);
        const info = await docsByIds(items.map(item => item.rootID));
        let lastLabel = "";
        let html = "";
        items.forEach(item => {
            const label = dayLabel((item.viewedAt || 0) * 1000);
            if (label !== lastLabel) {
                html += `<div class="nm-search__group">${escapeHtml(label)}</div>`;
                lastLabel = label;
            }
            html += searchItemHTML({id: item.rootID, icon: item.icon, title: escapeHtml(item.title), hpath: parentName(info[item.rootID]?.hpath)});
        });
        listElement.innerHTML = html;
    });
};

let searchTimer: number;
const runSearch = (query: string) => {
    window.clearTimeout(searchTimer);
    if (!query.trim()) {
        renderSearchRecents();
        return;
    }
    searchTimer = window.setTimeout(() => {
        fetchPost("/api/search/fullTextSearchBlock", {
            query,
            method: 0,
            types: {document: true},
            orderBy: 0,
            groupBy: 0,
            page: 1,
            pageSize: 40,
        }, async (response) => {
            const blocks: { rootID: string, id: string, content: string, ial: IObject, hPath: string }[] = response.data?.blocks || [];
            const listElement = searchElement.querySelector(".nm-search__list");
            listElement.innerHTML = blocks.map(block => searchItemHTML({
                id: block.rootID || block.id,
                icon: block.ial?.icon || "",
                title: block.content,
                hpath: parentName(block.hPath),
            })).join("") || `<div class="nm-search__empty">${escapeHtml(window.znotes.languages.emptyContent)}</div>`;
        });
    }, 200);
};

const openNotionSearch = () => {
    if (!searchElement) {
        searchElement = document.createElement("div");
        searchElement.id = "notionSearch";
        searchElement.innerHTML = `<div class="nm-search__scroll">
    <div class="nm-search__title">${escapeHtml(window.znotes.languages.search)}</div>
    <div class="nm-search__ai" data-action="ai"><span class="nm-search__ai-icon">${icons.sparkle}</span><span>${escapeHtml(lang("notionAskAIAnything", "Ask AI anything in your workspace"))}</span></div>
    <div class="nm-search__list"></div>
</div>
<div class="nm-search__bar">
    <label class="nm-search__field">${icons.search}<input placeholder="${escapeHtml(lang("notionSearchPlaceholder", "Search for anything…"))}"><span class="nm-search__filter">${icons.filter}</span></label>
    <button class="nm-bar__circle" data-action="close">${icons.close}</button>
</div>`;
        document.body.appendChild(searchElement);
        const input = searchElement.querySelector("input");
        input.addEventListener("input", () => runSearch(input.value));
        searchElement.addEventListener("click", (event) => {
            const target = event.target as HTMLElement;
            const result = target.closest(".nm-result");
            if (result) {
                const id = result.getAttribute("data-id");
                closeNotionSearch();
                openDoc(id);
                return;
            }
            const action = target.closest("[data-action]")?.getAttribute("data-action");
            if (action === "close") {
                closeNotionSearch();
            } else if (action === "ai") {
                openAISheet();
            }
        });
    }
    (searchElement.querySelector("input") as HTMLInputElement).value = "";
    renderSearchRecents();
    document.body.classList.add("nm-body--search");
    window.setTimeout(() => searchElement.querySelector("input").focus(), 50);
};

const closeNotionSearch = () => {
    document.body.classList.remove("nm-body--search");
    (searchElement?.querySelector("input") as HTMLInputElement)?.blur();
};

// 返回键：先关闭本模块的浮层
export const notionCloseOverlay = () => {
    if (!homeElement) {
        return false;
    }
    if (document.querySelector(".nm-popover")) {
        document.querySelector(".nm-popover").remove();
        return true;
    }
    if (sheetElement) {
        closeSheet();
        return true;
    }
    if (document.body.classList.contains("nm-body--search")) {
        closeNotionSearch();
        return true;
    }
    return false;
};

// 返回键：没有上一页时从页面回到主页
export const notionGoHome = () => {
    if (!homeElement || homeVisible) {
        return false;
    }
    showNotionHome();
    return true;
};

/* ---------------------------------------------------------------- Databases */

// Notion's mobile table draws columns at 96.6% of their desktop width
const AV_COLUMN_SCALE = .966;
let avTimer: number;
const scaleDatabaseColumns = () => {
    document.querySelectorAll("#editor .av__cell[data-col-id], #editor .av__calc[data-col-id]").forEach((cell: HTMLElement) => {
        const width = parseFloat(cell.style.width);
        if (!width || cell.dataset.nmWidth === cell.style.width) {
            return;
        }
        cell.style.width = `${Math.round(width * AV_COLUMN_SCALE * 10) / 10}px`;
        cell.dataset.nmWidth = cell.style.width;
    });
};

/* ---------------------------------------------------------------- Init */

export const initNotionMobile = (app: App, goBack: () => void) => {
    appRef = app;
    window.znotes.mobile.notion = {
        closeOverlay: notionCloseOverlay,
        goHome: notionGoHome,
        showHome: showNotionHome,
        onEditorShown: onNotionEditorShown,
        goBack,
    };
    const statusBar = window.JSAndroid?.getStatusBarHeight ? Number(window.JSAndroid.getStatusBarHeight()) || 0 : 0;
    document.documentElement.style.setProperty("--nm-status-bar", `${statusBar}px`);
    document.body.classList.add("nm-body", "nm-body--home");

    homeElement = document.createElement("div");
    homeElement.id = "notionHome";
    document.body.appendChild(homeElement);

    pageBarElement = document.createElement("div");
    pageBarElement.id = "notionPageBar";
    pageBarElement.innerHTML = `<button class="nm-pagebar__btn" data-action="back">${icons.back}</button>
<div class="nm-pagebar__title"><span class="nm-pagebar__name"></span><span class="nm-pagebar__parent"></span></div>
<button class="nm-pagebar__btn" data-action="share">${icons.share}</button>
<button class="nm-pagebar__btn" data-action="more">${icons.more}</button>`;
    document.body.appendChild(pageBarElement);

    barElement = document.createElement("div");
    barElement.id = "notionBar";
    barElement.innerHTML = `<button class="nm-bar__circle" data-action="search">${icons.search}</button>
<button class="nm-bar__pill" data-action="ai"><span class="nm-bar__ai">${icons.sparkle}</span><span class="nm-bar__label">${escapeHtml(lang("notionAskAI", "Ask AI"))}</span></button>
<button class="nm-bar__circle" data-action="new">${icons.compose}</button>`;
    document.body.appendChild(barElement);

    renderHome();

    new MutationObserver(() => {
        window.clearTimeout(avTimer);
        avTimer = window.setTimeout(() => {
            scaleDatabaseColumns();
            // Back / forward reload the page in place: keep the header in sync with it
            const protyle = getCurrentEditor()?.protyle;
            if (!homeVisible && protyle) {
                const state = `${protyle.block.rootID}:${protyle.background?.element.className}:${protyle.title?.editElement?.textContent}`;
                if (state !== pageBarState) {
                    pageBarState = state;
                    updatePageBar();
                }
            }
        }, 60);
    }).observe(document.getElementById("editor"), {childList: true, subtree: true, attributes: true, attributeFilter: ["class"]});

    homeElement.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;
        const button = target.closest("button");
        if (button) {
            const type = button.getAttribute("data-type");
            if (type === "workspace") {
                openWorkspaceMenu();
            } else if (type === "chat") {
                openAISheet();
            } else if (type === "calendar") {
                const notebook = window.znotes.notebooks.find(item => !item.closed);
                if (notebook) {
                    resetStackOnOpen = true;
                    fetchNewDailyNote(appRef, notebook.id);
                }
            } else if (type === "inbox") {
                getRecentDocs(appRef);
            } else if (type === "home") {
                homeElement.querySelector(".nm-home__scroll").scrollTo({top: 0, behavior: "smooth"});
            }
            return;
        }
        const sectionElement = target.closest(".nm-section") as HTMLElement;
        const actionElement = target.closest("[data-type]") as HTMLElement;
        const actionType = actionElement?.getAttribute("data-type");
        if (actionType === "collapse" && sectionElement) {
            const collapsed = !sectionElement.classList.contains("nm-section--collapsed");
            sectionElement.classList.toggle("nm-section--collapsed", collapsed);
            sectionElement.querySelector(".nm-section__chevron").innerHTML = collapsed ? icons.chevronRight : icons.chevronDown;
            setSectionCollapsed(sectionElement.getAttribute("data-type"), collapsed);
            return;
        }
        if (actionType === "section-add") {
            resetStackOnOpen = true;
            newFile(appRef);
            return;
        }
        if (actionType === "section-more") {
            popMenu();
            return;
        }
        const card = target.closest(".nm-card");
        if (card) {
            openDoc(card.getAttribute("data-id"));
            return;
        }
        const row = target.closest(".nm-row[data-id]") as HTMLElement;
        if (!row) {
            return;
        }
        const id = row.getAttribute("data-id");
        if (actionType === "toggle") {
            toggleRow(row);
        } else if (actionType === "more") {
            openPageActions(id);
        } else if (actionType === "add") {
            addSubPage(id);
        } else {
            openDoc(id);
        }
    });

    pageBarElement.addEventListener("click", (event) => {
        const action = (event.target as HTMLElement).closest("[data-action]")?.getAttribute("data-action");
        if (action === "back") {
            if (window.znotes.backStack.length > 0) {
                window.znotes.mobile.notion.goBack();
            } else {
                showNotionHome();
            }
        } else if (action === "more") {
            openPageActions();
        } else if (action === "share") {
            const id = getCurrentEditor()?.protyle.block.rootID;
            if (id) {
                openShareSheet(id);
            }
        }
    });

    barElement.addEventListener("click", (event) => {
        const action = (event.target as HTMLElement).closest("[data-action]")?.getAttribute("data-action");
        if (action === "search") {
            openNotionSearch();
        } else if (action === "ai") {
            openAISheet();
        } else if (action === "new") {
            resetStackOnOpen = homeVisible;
            newFile(appRef);
        }
    });
};
