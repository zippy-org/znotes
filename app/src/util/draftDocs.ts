import {fetchPost, fetchSyncPost} from "./fetch";

// 草稿文档：通过「+」或侧栏新建、尚未写入任何内容的文档。
// 与 Notion 一致，离开时若仍无标题、无内容、无图标/题头图且没有子文档，则自动删除，避免堆积「无标题」文档。

const STORAGE_KEY = "znotes-draft-docs";

const readDrafts = (): string[] => {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
        return [];
    }
};

const writeDrafts = (ids: string[]) => {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
    } catch {
        // 本地存储不可用时只影响自动清理
    }
};

export const markDraftDoc = (id: string) => {
    if (id) {
        writeDrafts([...new Set([...readDrafts(), id])]);
    }
};

const unmarkDraftDoc = (id: string) => {
    writeDrafts(readDrafts().filter(item => item !== id));
};

const isOpen = (id: string) => !!document.querySelector(`.protyle .protyle-background[data-node-id="${id}"]`);

// 文档内容为空：去掉块属性行后无任何文本
const isEmptyDoc = async (id: string) => {
    const response = await fetchSyncPost("/api/block/getBlockKramdown", {id});
    if (response.code !== 0 || !response.data) {
        return false;
    }
    const kramdown: string = response.data.kramdown || "";
    const lines = kramdown.split("\n");
    const docIAL = lines.filter(line => line.startsWith("{:")).pop() || "";
    const title = /\btitle="([^"]*)"/.exec(docIAL)?.[1] || "";
    if (title && title !== window.znotes.languages.untitled) {
        return false;
    }
    if (/\b(icon|title-img)="[^"]+"/.test(docIAL)) {
        return false;
    }
    const content = lines.filter(line => !line.startsWith("{:")).join("").replace(/​/g, "").trim();
    if (content) {
        return false;
    }
    const children = await fetchSyncPost("/api/query/sql", {
        stmt: `SELECT count(*) AS n FROM blocks WHERE type = 'd' AND path LIKE '%/${id}/%'`
    });
    return !(children.data?.[0]?.n > 0);
};

// 编辑器关闭（页签关闭或被替换）后检查草稿文档
// 移动端只有一个编辑器，离开文档时它仍保留该文档，因此由调用方确认文档已不再显示（ignoreOpen）
export const releaseDraftDoc = (id: string, onRemoved?: () => void, ignoreOpen = false) => {
    if (!id || !readDrafts().includes(id)) {
        return;
    }
    // 等待最后的编辑事务落盘，并确认没有其他页签仍在显示该文档
    window.setTimeout(async () => {
        if (!ignoreOpen && isOpen(id)) {
            return;
        }
        if (await isEmptyDoc(id)) {
            fetchPost("/api/filetree/removeDocByID", {id}, () => {
                unmarkDraftDoc(id);
                onRemoved?.();
            });
        } else {
            unmarkDraftDoc(id);
        }
    }, 800);
};
