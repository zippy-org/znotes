import {insertColumn, insertRow} from "../util/table";
import {isMobile} from "../../util/functions";

// 悬停表格时在其右侧与下方显示整条「+」栏（与 Notion 一致）：右侧追加一列，下方追加一行。
// 栏为浮层，不写入块 DOM，避免进入块内容。
export const bindTableBars = (protyle: IProtyle, wysiwygElement: HTMLElement) => {
    if (isMobile()) {
        return;
    }
    const colBar = document.createElement("div");
    colBar.className = "protyle-table-bar protyle-table-bar--col fn__none";
    colBar.innerHTML = "<svg><use xlink:href=\"#iconAdd\"></use></svg>";
    const rowBar = document.createElement("div");
    rowBar.className = "protyle-table-bar protyle-table-bar--row fn__none";
    rowBar.innerHTML = "<svg><use xlink:href=\"#iconAdd\"></use></svg>";
    document.body.append(colBar, rowBar);
    let currentTable: HTMLElement | null = null;

    const hide = () => {
        currentTable = null;
        colBar.classList.add("fn__none");
        rowBar.classList.add("fn__none");
    };
    const place = (nodeElement: HTMLElement) => {
        const tableElement = nodeElement.querySelector("table");
        const scrollElement = nodeElement.firstElementChild as HTMLElement;
        if (!tableElement || !scrollElement) {
            hide();
            return;
        }
        currentTable = nodeElement;
        const tableRect = tableElement.getBoundingClientRect();
        const viewRect = scrollElement.getBoundingClientRect();
        const right = Math.min(tableRect.right, viewRect.right);
        colBar.style.left = `${right + 2}px`;
        colBar.style.top = `${tableRect.top}px`;
        colBar.style.height = `${tableRect.height}px`;
        rowBar.style.left = `${tableRect.left}px`;
        rowBar.style.top = `${tableRect.bottom + 2}px`;
        rowBar.style.width = `${right - tableRect.left}px`;
        colBar.classList.remove("fn__none");
        rowBar.classList.remove("fn__none");
    };
    const near = (event: MouseEvent, element: HTMLElement) => {
        const rect = element.querySelector("table")?.getBoundingClientRect();
        return rect && event.clientX >= rect.left - 4 && event.clientX <= rect.right + 24 &&
            event.clientY >= rect.top - 4 && event.clientY <= rect.bottom + 24;
    };
    let scrollBound = false;
    wysiwygElement.addEventListener("mousemove", (event: MouseEvent) => {
        // 编辑器构造时滚动容器尚未就绪，首次移动鼠标时再绑定滚动隐藏
        if (!scrollBound && protyle.contentElement) {
            protyle.contentElement.addEventListener("scroll", hide);
            scrollBound = true;
        }
        if (protyle.disabled) {
            hide();
            return;
        }
        const nodeElement = (event.target as HTMLElement).closest?.('[data-type="NodeTable"]') as HTMLElement;
        if (nodeElement && wysiwygElement.contains(nodeElement)) {
            place(nodeElement);
        } else if (currentTable && !near(event, currentTable)) {
            hide();
        }
    });
    wysiwygElement.addEventListener("mouseleave", (event: MouseEvent) => {
        const to = event.relatedTarget as HTMLElement;
        if (to !== colBar && to !== rowBar && !colBar.contains(to) && !rowBar.contains(to)) {
            hide();
        }
    });
    [colBar, rowBar].forEach(bar => {
        bar.addEventListener("mouseleave", (event: MouseEvent) => {
            if (!wysiwygElement.contains(event.relatedTarget as Node)) {
                hide();
            }
        });
        bar.addEventListener("mousedown", (event) => {
            event.preventDefault();
        });
        bar.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();
            const nodeElement = currentTable;
            const tableElement = nodeElement?.querySelector("table");
            if (!nodeElement || !tableElement || tableElement.rows.length === 0) {
                return;
            }
            const range = document.createRange();
            if (bar === rowBar) {
                const lastRow = tableElement.rows[tableElement.rows.length - 1];
                const cellElement = lastRow.cells[0] as HTMLElement;
                range.selectNodeContents(cellElement);
                range.collapse(true);
                insertRow(protyle, range, cellElement, nodeElement);
            } else {
                const firstRow = tableElement.rows[0];
                const cellElement = firstRow.cells[firstRow.cells.length - 1] as HTMLElement;
                range.selectNodeContents(cellElement);
                range.collapse(true);
                insertColumn(protyle, nodeElement, cellElement, "afterend", range);
            }
            window.setTimeout(() => place(nodeElement));
        });
    });
};
