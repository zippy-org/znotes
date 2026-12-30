import {App} from "../../index";
import {Constants} from "../../constants";
import {fetchPost} from "../../util/fetch";
import {escapeHtml} from "../../util/escape";
import {unicode2Emoji} from "../../emoji";
import {openFileById} from "../../editor/util";
import {newFile, newFileInTree} from "../../util/newFile";
import {openSearch} from "../../search/spread";
import {openRecentDocs} from "../../business/openRecentDocs";
import {updateHotkeyTip} from "../../protyle/util/compatibility";
import {isBrowser} from "../../util/functions";
import {isMac, writeText} from "../../protyle/util/compatibility";
import {Menu} from "../../plugin/Menu";

// Sidebar laid out like Notion's: a header row, the search field, then Recents,
// Favorites and the page tree in one scrolling column.

export {FAVORITE_ATTR} from "../../protyle/breadcrumb/notion";
import {FAVORITE_ATTR} from "../../protyle/breadcrumb/notion";
const RECENT_COUNT = 9;

interface ISidebarDoc {
    id: string;
    icon: string;
    title: string;
}

const COLLAPSED_STORAGE_KEY = "znotes-notion-sidebar-collapsed";

// 折叠侧栏：与 Notion 一样隐藏整列，并在顶栏左侧显示重新打开侧栏的按钮
export const toggleNotionSidebar = (collapse = !document.body.classList.contains("body--sidebar-collapsed")) => {
    document.body.classList.toggle("body--sidebar-collapsed", collapse);
    document.body.classList.remove("body--sidebar-peek");
    try {
        localStorage.setItem(COLLAPSED_STORAGE_KEY, collapse ? "1" : "0");
    } catch {
        // 本地存储不可用时只影响本次会话
    }
    window.dispatchEvent(new Event("resize"));
};

let sidebarElement: HTMLElement;
let currentDocId = "";
let refreshTimer: number;

let favoriteIds: string[] = [];

// 与 Notion 一致：悬停时图标位置显示展开箭头，右侧显示「+」（新建子页面）与「⋯」
const itemHTML = (doc: ISidebarDoc, depth = 0) => {
    const icon = unicode2Emoji(doc.icon || window.znotes.storage[Constants.LOCAL_IMAGES].file, "notion-sidebar__item-icon", true);
    return `<li class="notion-sidebar__item${doc.id === currentDocId ? " notion-sidebar__item--current" : ""}" data-node-id="${doc.id}" data-depth="${depth}" style="--notion-depth:${depth}" draggable="true">
    <span class="notion-sidebar__item-lead">
        ${icon}
        <span class="notion-sidebar__item-toggle" data-type="toggle-sub"><svg><use xlink:href="#iconRight"></use></svg></span>
    </span>
    <span class="notion-sidebar__item-text">${escapeHtml(doc.title)}</span>
    <span class="notion-sidebar__item-action" data-type="more"><svg><use xlink:href="#iconMore"></use></svg></span>
    <span class="notion-sidebar__item-action" data-type="add-sub"><svg><use xlink:href="#iconAdd"></use></svg></span>
</li>`;
};

// 已展开的条目（按分区记录），侧栏刷新后恢复展开状态
const expandedItems = new Set<string>();

const sectionOf = (itemElement: Element) => itemElement.closest(".notion-sidebar__section")?.getAttribute("data-type") || "";

const getDocLocation = (id: string, callback: (box: string, path: string) => void) => {
    fetchPost("/api/query/sql", {stmt: `SELECT box, path FROM blocks WHERE id = '${id}' AND type = 'd' LIMIT 1`}, (response) => {
        const row = response.data?.[0];
        if (row) {
            callback(row.box, row.path);
        }
    });
};

// 展开 / 收起子页面：子页面按文档树顺序列在条目下方，逐级缩进
const toggleSubPages = (itemElement: HTMLElement, expand = !itemElement.classList.contains("notion-sidebar__item--expanded")) => {
    const id = itemElement.getAttribute("data-node-id");
    const key = `${sectionOf(itemElement)}:${id}`;
    const next = itemElement.nextElementSibling;
    if (next?.classList.contains("notion-sidebar__children")) {
        next.remove();
    }
    itemElement.classList.toggle("notion-sidebar__item--expanded", expand);
    if (!expand) {
        expandedItems.delete(key);
        return;
    }
    expandedItems.add(key);
    const depth = parseInt(itemElement.getAttribute("data-depth") || "0") + 1;
    getDocLocation(id, (box, path) => {
        fetchPost("/api/filetree/listDocsByPath", {notebook: box, path, app: Constants.ZNOTES_APPID}, (response) => {
            if (!itemElement.isConnected || !itemElement.classList.contains("notion-sidebar__item--expanded")) {
                return;
            }
            if (itemElement.nextElementSibling?.classList.contains("notion-sidebar__children")) {
                itemElement.nextElementSibling.remove();
            }
            const files: IFile[] = response.data?.files || [];
            const html = files.length ? files.map(file => itemHTML({
                id: file.id,
                icon: file.icon,
                title: file.name.replace(/\.sy$/, ""),
            }, depth)).join("") : `<li class="notion-sidebar__item notion-sidebar__item--empty" style="--notion-depth:${depth}">${window.znotes.languages.notionNoPages}</li>`;
            itemElement.insertAdjacentHTML("afterend", `<ul class="notion-sidebar__children">${html}</ul>`);
            const childrenElement = itemElement.nextElementSibling;
            childrenElement.querySelectorAll(".notion-sidebar__item[data-node-id]").forEach((child: HTMLElement) => {
                if (expandedItems.has(`${sectionOf(child)}:${child.getAttribute("data-node-id")}`)) {
                    toggleSubPages(child, true);
                }
            });
        });
    });
};

// 收藏顺序写回文档属性（值按位次补零，侧栏按值升序列出）
const saveFavorites = (ids: string[]) => {
    const previous = favoriteIds;
    favoriteIds = ids;
    previous.filter(id => !ids.includes(id)).forEach(id => {
        fetchPost("/api/attr/setBlockAttrs", {id, attrs: {[FAVORITE_ATTR]: ""}});
    });
    ids.forEach((id, index) => {
        fetchPost("/api/attr/setBlockAttrs", {id, attrs: {[FAVORITE_ATTR]: String(index).padStart(4, "0")}});
    });
    // 先直接调整列表顺序，索引更新后再整体刷新
    const listElement = sidebarElement?.querySelector('.notion-sidebar__section[data-type="favorites"] ul');
    if (listElement) {
        listElement.querySelectorAll(".notion-sidebar__item[data-node-id]").forEach(item => {
            if (!ids.includes(item.getAttribute("data-node-id"))) {
                item.remove();
            }
        });
        ids.forEach(id => {
            const itemElement = listElement.querySelector(`.notion-sidebar__item[data-node-id="${id}"]`);
            if (itemElement) {
                listElement.append(itemElement);
            }
        });
    }
    window.setTimeout(() => refreshNotionSidebar(), 1000);
};

// 条目「⋯」菜单：收藏、在新页签或右侧打开、复制链接
const openItemMenu = (app: App, id: string, target: HTMLElement) => {
    window.znotes.menus.menu.remove();
    const menu = new Menu();
    const favorite = favoriteIds.includes(id);
    menu.addItem({
        icon: "iconStar",
        label: favorite ? window.znotes.languages.notionRemoveFavorite : window.znotes.languages.notionAddFavorite,
        click: () => saveFavorites(favorite ? favoriteIds.filter(item => item !== id) : [...favoriteIds, id]),
    });
    menu.addItem({
        icon: "iconLink",
        label: window.znotes.languages.notionCopyLink,
        click: () => writeText(`znotes://blocks/${id}`),
    });
    menu.addSeparator();
    menu.addItem({
        icon: "iconOpen",
        label: window.znotes.languages.notionOpenNewTab,
        click: () => openFileById({app, id, openNewTab: true, action: [Constants.CB_GET_FOCUS, Constants.CB_GET_SCROLL]}),
    });
    menu.addItem({
        icon: "iconLayoutRight",
        label: window.znotes.languages.notionOpenSplit,
        click: () => openFileById({app, id, position: "right", action: [Constants.CB_GET_FOCUS, Constants.CB_GET_SCROLL]}),
    });
    const rect = target.getBoundingClientRect();
    menu.open({x: rect.left, y: rect.bottom + 4});
};

const renderSection = (type: string, docs: ISidebarDoc[], extraHTML = "") => {
    const section = sidebarElement?.querySelector(`.notion-sidebar__section[data-type="${type}"]`);
    if (!section) {
        return;
    }
    section.classList.toggle("fn__none", docs.length === 0);
    section.querySelector("ul").innerHTML = docs.map(doc => itemHTML(doc)).join("") + extraHTML;
    section.querySelectorAll(":scope > ul > .notion-sidebar__item[data-node-id]").forEach((item: HTMLElement) => {
        if (expandedItems.has(`${type}:${item.getAttribute("data-node-id")}`)) {
            toggleSubPages(item, true);
        }
    });
};

const loadRecents = () => {
    fetchPost("/api/storage/getRecentDocs", {sortBy: "viewedAt"}, (response) => {
        const docs: ISidebarDoc[] = (response.data || []).slice(0, RECENT_COUNT).map((item: { rootID: string, icon: string, title: string }) => ({
            id: item.rootID,
            icon: item.icon,
            title: item.title,
        }));
        renderSection("recents", docs, docs.length ? `<li class="notion-sidebar__item notion-sidebar__item--muted" data-type="recents-all">
    <svg class="notion-sidebar__item-icon"><use xlink:href="#iconMore"></use></svg><span class="notion-sidebar__item-text">${window.znotes.languages.notionViewAll}</span>
</li>` : "");
    });
};

const loadFavorites = () => {
    fetchPost("/api/query/sql", {
        stmt: `SELECT b.id AS id, b.content AS title, a.value AS sort, b.ial AS ial FROM attributes a JOIN blocks b ON b.id = a.block_id WHERE a.name = '${FAVORITE_ATTR}' AND b.type = 'd' ORDER BY a.value ASC LIMIT 256`
    }, (response) => {
        const docs: ISidebarDoc[] = (response.data || []).map((item: { id: string, title: string, ial: string }) => ({
            id: item.id,
            title: item.title,
            icon: /\bicon="([^"]*)"/.exec(item.ial || "")?.[1] || "",
        }));
        favoriteIds = docs.map(doc => doc.id);
        renderSection("favorites", docs);
    });
};

export const refreshNotionSidebar = (rootID?: string) => {
    if (!sidebarElement) {
        return;
    }
    if (rootID) {
        currentDocId = rootID;
    }
    window.clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => {
        loadRecents();
        loadFavorites();
    }, 300);
};

// 「主页」：打开顶层名为 Home 的页面（Notion 迁移后的工作空间主页），否则打开第一个收藏
const openHomePage = (app: App) => {
    fetchPost("/api/query/sql", {
        stmt: "SELECT id FROM blocks WHERE type = 'd' AND content = 'Home' ORDER BY length(path) ASC, created ASC LIMIT 1"
    }, (response) => {
        const id = response.data?.[0]?.id || favoriteIds[0];
        if (id) {
            openFileById({app, id, action: [Constants.CB_GET_FOCUS, Constants.CB_GET_SCROLL]});
        }
    });
};

// 第一个笔记本在侧栏中显示为 Notion 的「私人」分区：标题行替代笔记本行，其页面直接列出
const markPrivateSection = (treeElement: HTMLElement) => {
    const rootElement = treeElement.querySelector('ul.b3-list[data-url] > li[data-type="navigation-root"]') as HTMLElement;
    if (!rootElement) {
        return;
    }
    if (!rootElement.querySelector(".notion-sidebar__private-label")) {
        rootElement.classList.add("notion-sidebar__private");
        rootElement.insertAdjacentHTML("beforeend", `<span class="notion-sidebar__private-label">${window.znotes.languages.notionPrivate}</span>`);
    }
    // 文档树会恢复自己的展开状态：若「私人」分区被折叠过，加载后重新收起一次
    if (!rootElement.dataset.notionCollapseApplied && readCollapsedSections().includes("private") &&
        rootElement.querySelector(".b3-list-item__arrow--open")) {
        rootElement.dataset.notionCollapseApplied = "true";
        (rootElement.querySelector(".b3-list-item__toggle") as HTMLElement)?.click();
    }
    if (!rootElement.dataset.notionExpanded) {
        rootElement.dataset.notionExpanded = "true";
        if (!rootElement.querySelector(".b3-list-item__arrow--open") && !readCollapsedSections().includes("private")) {
            (rootElement.querySelector(".b3-list-item__toggle") as HTMLElement)?.click();
        }
    }
};

// 分区标题（最近、收藏、私人）可点击折叠，与 Notion 一致；折叠状态保存在本地
const SECTIONS_STORAGE_KEY = "znotes-notion-sidebar-sections";

const readCollapsedSections = (): string[] => {
    try {
        return JSON.parse(localStorage.getItem(SECTIONS_STORAGE_KEY) || "[]");
    } catch {
        return [];
    }
};

const setSectionCollapsed = (type: string, collapsed: boolean) => {
    const sections = readCollapsedSections().filter(item => item !== type);
    if (collapsed) {
        sections.push(type);
    }
    try {
        localStorage.setItem(SECTIONS_STORAGE_KEY, JSON.stringify(sections));
    } catch {
        // 本地存储不可用时只影响本次会话
    }
};

export const initNotionSidebar = (app: App, panelElement: HTMLElement, treeElement: HTMLElement) => {
    panelElement.classList.add("notion-sidebar");
    const searchTip = updateHotkeyTip(window.znotes.config.keymap.general.globalSearch.custom);
    // 与 Notion 一致：红绿灯右侧为收起侧栏按钮，右端为新建页面按钮
    panelElement.insertAdjacentHTML("afterbegin", `<div class="notion-sidebar__top">
    <span class="notion-sidebar__icon ariaLabel" data-type="toggle" aria-label="${window.znotes.languages.fileTree}"><svg><use xlink:href="#iconSidebarToggle"></use></svg></span>
    <span class="notion-sidebar__drag fn__flex-1"></span>
    <span class="notion-sidebar__icon ariaLabel" data-type="new" aria-label="${window.znotes.languages.newFile}"><svg><use xlink:href="#iconCompose"></use></svg></span>
</div>
<div class="notion-sidebar__search" data-type="search">
    <span class="fn__flex-1">${window.znotes.languages.search}</span>
    <span class="notion-sidebar__kbd">${searchTip}</span>
</div>
<div class="notion-sidebar__home-row">
    <span class="notion-sidebar__home" data-type="home"><svg><use xlink:href="#iconHome"></use></svg><span>${window.znotes.languages.notionHome}</span></span>
</div>`);
    const scrollElement = document.createElement("div");
    scrollElement.className = "notion-sidebar__scroll fn__flex-1";
    scrollElement.innerHTML = `<div class="notion-sidebar__section fn__none" data-type="recents">
    <div class="notion-sidebar__header">${window.znotes.languages.notionRecents}</div>
    <ul></ul>
</div>
<div class="notion-sidebar__section fn__none" data-type="favorites">
    <div class="notion-sidebar__header">${window.znotes.languages.notionFavorites}</div>
    <ul></ul>
</div>`;
    treeElement.before(scrollElement);
    scrollElement.append(treeElement);
    // 「私人」标题的点击由文档树处理（折叠 / 展开笔记本），这里在捕获阶段记录折叠状态
    scrollElement.addEventListener("click", (event) => {
        const privateElement = (event.target as HTMLElement).closest?.(".notion-sidebar__private");
        if (privateElement) {
            setSectionCollapsed("private", !!privateElement.querySelector(".b3-list-item__arrow--open"));
        }
    }, true);
    readCollapsedSections().forEach(type => {
        scrollElement.querySelector(`.notion-sidebar__section[data-type="${type}"]`)?.classList.add("notion-sidebar__section--collapsed");
    });
    sidebarElement = panelElement;
    markPrivateSection(treeElement);
    new MutationObserver(() => markPrivateSection(treeElement)).observe(treeElement, {childList: true, subtree: true});
    // 底栏与 Notion 一致：头像（名称首字母）+ 名称
    const workspaceElement = document.getElementById("barWorkspace");
    const workspaceName = workspaceElement?.querySelector(".toolbar__text")?.textContent?.trim() || "";
    if (workspaceElement && workspaceName) {
        workspaceElement.dataset.initial = workspaceName.charAt(0).toUpperCase();
    }

    panelElement.addEventListener("click", (event) => {
        const target = event.target as HTMLElement;
        const itemElement = target.closest(".notion-sidebar__item");
        const actionElement = target.closest(".notion-sidebar__top [data-type], .notion-sidebar__search, .notion-sidebar__home");
        const headerElement = target.closest(".notion-sidebar__section > .notion-sidebar__header") as HTMLElement;
        if (headerElement) {
            const section = headerElement.parentElement;
            const collapsed = !section.classList.contains("notion-sidebar__section--collapsed");
            section.classList.toggle("notion-sidebar__section--collapsed", collapsed);
            setSectionCollapsed(section.getAttribute("data-type"), collapsed);
            event.stopPropagation();
            return;
        }
        const moreElement = target.closest('.notion-sidebar__item-action[data-type="more"]') as HTMLElement;
        const subToggle = target.closest('[data-type="toggle-sub"]');
        const addSub = target.closest('.notion-sidebar__item-action[data-type="add-sub"]');
        if (subToggle && itemElement?.getAttribute("data-node-id")) {
            toggleSubPages(itemElement as HTMLElement);
            event.stopPropagation();
        } else if (addSub && itemElement?.getAttribute("data-node-id")) {
            getDocLocation(itemElement.getAttribute("data-node-id"), (box, path) => {
                newFileInTree(app, box, path);
                toggleSubPages(itemElement as HTMLElement, true);
            });
            event.stopPropagation();
        } else if (moreElement && itemElement?.getAttribute("data-node-id")) {
            openItemMenu(app, itemElement.getAttribute("data-node-id"), moreElement);
            event.stopPropagation();
        } else if (itemElement?.getAttribute("data-type") === "recents-all") {
            openRecentDocs();
            event.stopPropagation();
        } else if (itemElement?.getAttribute("data-node-id")) {
            openFileById({app, id: itemElement.getAttribute("data-node-id"), action: [Constants.CB_GET_FOCUS, Constants.CB_GET_SCROLL]});
            event.stopPropagation();
        } else if (actionElement) {
            const type = actionElement.getAttribute("data-type");
            if (type === "search") {
                openSearch({app, hotkey: Constants.DIALOG_GLOBALSEARCH});
            } else if (type === "new") {
                newFile(app);
            } else if (type === "toggle") {
                toggleNotionSidebar(true);
            } else if (type === "home") {
                openHomePage(app);
            }
            event.stopPropagation();
        }
    });
    // 最近与收藏条目可拖入编辑器（插入引用），收藏内可拖拽排序，文档树中的文档可拖入收藏
    let dragId = "";
    scrollElement.addEventListener("dragstart", (event: DragEvent) => {
        const itemElement = (event.target as HTMLElement).closest?.(".notion-sidebar__item[data-node-id]") as HTMLElement;
        if (!itemElement || !scrollElement.contains(itemElement) || treeElement.contains(itemElement)) {
            return;
        }
        dragId = itemElement.getAttribute("data-node-id");
        event.dataTransfer.setDragImage(itemElement, 16, 14);
        event.dataTransfer.setData(Constants.ZNOTES_DROP_FILE, dragId);
        event.dataTransfer.effectAllowed = "copyMove";
        window.znotes.dragTitle = itemElement.querySelector(".notion-sidebar__item-text")?.textContent || "";
        window.znotes.dragElement = document.createElement("div");
        window.znotes.dragElement.innerText = dragId;
        // 标记来源，文档树据此忽略此次拖拽，避免移动树中当前选中的文档
        window.znotes.dragElement.dataset.notionSidebar = "true";
        itemElement.classList.add("notion-sidebar__item--dragging");
    });
    scrollElement.addEventListener("dragend", () => {
        dragId = "";
        scrollElement.querySelectorAll(".notion-sidebar__item--dragging, .notion-sidebar__item--drop-top, .notion-sidebar__item--drop-bottom").forEach(item => {
            item.classList.remove("notion-sidebar__item--dragging", "notion-sidebar__item--drop-top", "notion-sidebar__item--drop-bottom");
        });
    });
    const favoritesElement = scrollElement.querySelector('.notion-sidebar__section[data-type="favorites"]') as HTMLElement;
    const favoriteDropTarget = (event: DragEvent) => {
        const itemElement = (event.target as HTMLElement).closest(".notion-sidebar__item[data-node-id]") as HTMLElement;
        if (!itemElement || !favoritesElement.contains(itemElement)) {
            return {itemElement: undefined, after: true};
        }
        const rect = itemElement.getBoundingClientRect();
        return {itemElement, after: event.clientY > rect.top + rect.height / 2};
    };
    favoritesElement.addEventListener("dragover", (event: DragEvent) => {
        const fromTree = !dragId && window.znotes.dragElement && !window.znotes.dragElement.dataset.notionSidebar;
        if (!dragId && !fromTree) {
            return;
        }
        event.preventDefault();
        favoritesElement.querySelectorAll(".notion-sidebar__item--drop-top, .notion-sidebar__item--drop-bottom").forEach(item => {
            item.classList.remove("notion-sidebar__item--drop-top", "notion-sidebar__item--drop-bottom");
        });
        const {itemElement, after} = favoriteDropTarget(event);
        itemElement?.classList.add(after ? "notion-sidebar__item--drop-bottom" : "notion-sidebar__item--drop-top");
    });
    favoritesElement.addEventListener("drop", (event: DragEvent) => {
        const id = dragId || window.znotes.dragElement?.innerText.split(",")[0];
        if (!id || !/^\d{14}-[a-z0-9]{7}$/.test(id)) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        const {itemElement, after} = favoriteDropTarget(event);
        const ids = favoriteIds.filter(item => item !== id);
        const anchor = itemElement?.getAttribute("data-node-id");
        const index = anchor && ids.includes(anchor) ? ids.indexOf(anchor) + (after ? 1 : 0) : ids.length;
        ids.splice(index, 0, id);
        saveFavorites(ids);
        window.znotes.dragElement = undefined;
    });
    // 拖动侧栏边缘调整宽度：拖拽逻辑写入的行内宽度同步到主题变量（主题以该变量固定侧栏宽度），范围与 Notion 一致
    const dockForWidth = panelElement.closest(".layout__dockl") as HTMLElement;
    const syncSidebarWidth = () => {
        const width = parseFloat(dockForWidth?.style.width || "");
        if (width > 0) {
            document.documentElement.style.setProperty("--notion-sidebar-width", Math.min(480, Math.max(224, width)) + "px");
        }
    };
    if (dockForWidth) {
        syncSidebarWidth();
        new MutationObserver(syncSidebarWidth).observe(dockForWidth, {attributes: true, attributeFilter: ["style"]});
    }
    // 折叠侧栏后，鼠标移到窗口左缘时以浮层形式显示侧栏，移开后收起
    const peekElement = document.createElement("div");
    peekElement.className = "notion-sidebar__peek";
    document.body.append(peekElement);
    const dockElement = panelElement.closest(".layout__dockl") as HTMLElement;
    let peekTimer: number;
    const setPeek = (show: boolean) => {
        window.clearTimeout(peekTimer);
        if (show) {
            document.body.classList.add("body--sidebar-peek");
        } else {
            peekTimer = window.setTimeout(() => document.body.classList.remove("body--sidebar-peek"), 250);
        }
    };
    peekElement.addEventListener("mouseenter", () => {
        if (document.body.classList.contains("body--sidebar-collapsed")) {
            setPeek(true);
        }
    });
    peekElement.addEventListener("mouseleave", () => setPeek(false));
    dockElement?.addEventListener("mouseenter", () => {
        if (document.body.classList.contains("body--sidebar-peek")) {
            setPeek(true);
        }
    });
    dockElement?.addEventListener("mouseleave", () => {
        if (!document.querySelector("#commonMenu:not(.fn__none)")) {
            setPeek(false);
        }
    });
    // macOS 桌面端的窗口按钮位于左上角，折叠侧栏后顶栏按钮需要让出位置
    document.body.classList.toggle("body--traffic-lights", isMac() && !isBrowser());
    let collapsed = false;
    try {
        collapsed = localStorage.getItem(COLLAPSED_STORAGE_KEY) === "1";
    } catch {
        collapsed = false;
    }
    toggleNotionSidebar(collapsed);
    document.addEventListener("keydown", (event) => {
        if ((isMac() ? event.metaKey : event.ctrlKey) && !event.shiftKey && !event.altKey && event.key === "\\") {
            toggleNotionSidebar();
            event.preventDefault();
            event.stopPropagation();
        }
    }, true);
    refreshNotionSidebar();
};
