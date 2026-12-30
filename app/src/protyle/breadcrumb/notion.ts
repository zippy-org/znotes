import {fetchPost} from "../../util/fetch";
import {escapeHtml} from "../../util/escape";
import {unicode2Emoji} from "../../emoji";
import {Constants} from "../../constants";
/// #if !MOBILE
import {refreshNotionSidebar} from "../../layout/dock/notionSidebar";
/// #endif
import {showMessage} from "../../dialog/message";
import {writeText} from "../util/compatibility";

export const FAVORITE_ATTR = "custom-znotes-favorite";

// Top bar laid out like Notion's: the page's ancestors as "icon title / icon title",
// then "Edited …", a copy-link button and the favorite star.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const parseUpdated = (value: string) => {
    if (!/^\d{14}$/.test(value || "")) {
        return undefined;
    }
    return new Date(parseInt(value.slice(0, 4)), parseInt(value.slice(4, 6)) - 1, parseInt(value.slice(6, 8)),
        parseInt(value.slice(8, 10)), parseInt(value.slice(10, 12)), parseInt(value.slice(12, 14)));
};

export const formatEdited = (updated: string, now = new Date()) => {
    const date = parseUpdated(updated);
    if (!date) {
        return "";
    }
    const languages = window.znotes.languages;
    const minutes = Math.floor((now.getTime() - date.getTime()) / 60000);
    let text: string;
    if (minutes < 1) {
        text = languages.notionJustNow;
    } else if (minutes < 60) {
        text = languages.notionMinutesAgo.replace("${x}", minutes);
    } else if (minutes < 24 * 60) {
        text = languages.notionHoursAgo.replace("${x}", Math.floor(minutes / 60));
    } else {
        const years = now.getFullYear() - date.getFullYear() - (now < new Date(now.getFullYear(), date.getMonth(), date.getDate()) ? 1 : 0);
        if (years >= 1) {
            text = languages.notionYearsAgo.replace("${x}", years);
        } else if (date.getFullYear() === now.getFullYear()) {
            text = `${MONTHS[date.getMonth()]} ${date.getDate()}`;
        } else {
            text = `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
        }
    }
    return languages.notionEdited.replace("${x}", text);
};

const iconOf = (ial: string) => /\bicon="([^"]*)"/.exec(ial || "")?.[1] || "";

export const renderNotionPath = (protyle: IProtyle, barElement: HTMLElement) => {
    const ids = (protyle.path || "").replace(/\.sy$/, "").split("/").filter(Boolean);
    if (ids.length === 0) {
        return;
    }
    fetchPost("/api/query/sql", {
        stmt: `SELECT id, content, ial FROM blocks WHERE type = 'd' AND id IN (${ids.map(id => `'${id.replace(/'/g, "")}'`).join(",")})`
    }, (response) => {
        const byId = new Map<string, { content: string, ial: string }>();
        (response.data || []).forEach((item: { id: string, content: string, ial: string }) => byId.set(item.id, item));
        const shown: Array<string | null> = ids.length > 3 ? [ids[0], null, ...ids.slice(-2)] : ids;
        barElement.innerHTML = shown.map((id) => {
            if (!id) {
                return '<span class="protyle-breadcrumb__item protyle-breadcrumb__item--ellipsis">...</span>';
            }
            const doc = byId.get(id);
            const icon = unicode2Emoji(iconOf(doc?.ial) || window.znotes.storage[Constants.LOCAL_IMAGES].file, "protyle-breadcrumb__emoji", true);
            return `<span class="protyle-breadcrumb__item" data-notion-doc="${id}">${icon}<span class="protyle-breadcrumb__text">${escapeHtml(doc?.content || "")}</span></span>`;
        }).join('<span class="protyle-breadcrumb__sep">/</span>');
    });
};

export const updateNotionTopbar = (protyle: IProtyle) => {
    const element = protyle.breadcrumb?.element?.parentElement;
    if (!element || !protyle.block?.rootID) {
        return;
    }
    fetchPost("/api/attr/getBlockAttrs", {id: protyle.block.rootID}, (response) => {
        const attrs = response.data || {};
        const editedElement = element.querySelector(".protyle-breadcrumb__edited");
        if (editedElement) {
            editedElement.textContent = formatEdited(attrs.updated);
        }
        element.querySelector('[data-type="notion-favorite"]')?.classList.toggle("block__icon--active", Boolean(attrs[FAVORITE_ATTR]));
    });
};

export const toggleNotionFavorite = (protyle: IProtyle, button: HTMLElement) => {
    const isFavorite = button.classList.contains("block__icon--active");
    const value = isFavorite ? "" : Date.now().toString();
    fetchPost("/api/attr/setBlockAttrs", {id: protyle.block.rootID, attrs: {[FAVORITE_ATTR]: value}}, () => {
        button.classList.toggle("block__icon--active", !isFavorite);
        button.setAttribute("aria-label", isFavorite ? window.znotes.languages.notionAddFavorite : window.znotes.languages.notionRemoveFavorite);
        /// #if !MOBILE
        refreshNotionSidebar();
        /// #endif
    });
};

export const copyNotionLink = (protyle: IProtyle) => {
    writeText(`znotes://blocks/${protyle.block.rootID}`);
    showMessage(window.znotes.languages.copied || window.znotes.languages.notionCopyLink);
};
