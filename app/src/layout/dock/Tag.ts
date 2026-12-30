import {Tab} from "../Tab";
import {Model} from "../Model";
import {Tree} from "../../util/Tree";
import {setPanelFocus} from "../util";
import {getDockByType} from "../tabUtil";
import {fetchPost} from "../../util/fetch";
import {updateHotkeyAfterTip} from "../../protyle/util/compatibility";
import {openGlobalSearch} from "../../search/util";
import {MenuItem} from "../../menus/Menu";
import {App} from "../../index";
import {openTagMenu} from "../../menus/tag";
import {hasClosestByClassName} from "../../protyle/util/hasClosest";
import {Constants} from "../../constants";

export class Tag extends Model {
    private openNodes: string[];
    public tree: Tree;
    private element: Element;

    constructor(app: App, tab: Tab) {
        super({app});
        this.connect({
            id: tab.id,
            type: "tag",
            msgCallback: this.handleMsgCallback.bind(this)
        });

        this.element = tab.panelElement;
        this.element.classList.add("fn__flex-column", "file-tree", "sy__tag", "dockPanel");

        this.element.innerHTML = `<div class="block__icons">
    <div class="block__logo fn__flex-1">${window.znotes.languages.tag}</div>
    <span data-type="refresh" class="block__icon ariaLabel" data-position="north" aria-label="${window.znotes.languages.refresh}"><svg><use xlink:href='#iconRefresh'></use></svg></span>
    <span class="fn__space"></span>
    <span data-type="sort" class="block__icon ariaLabel${window.znotes.config.readonly ? " fn__none" : ""}" data-position="north" aria-label="${window.znotes.languages.sort}">
        <svg><use xlink:href="#iconSort"></use></svg>
    </span>
    <span class="fn__space${window.znotes.config.readonly ? " fn__none" : ""}"></span>
    <span data-type="expand" class="block__icon ariaLabel" data-position="north" aria-label="${window.znotes.languages.expand}${updateHotkeyAfterTip(window.znotes.config.keymap.editor.general.expand.custom)}">
        <svg><use xlink:href="#iconExpand"></use></svg>
    </span>
    <span class="fn__space"></span>
    <span data-type="collapse" class="block__icon ariaLabel" data-position="north" aria-label="${window.znotes.languages.collapse}${updateHotkeyAfterTip(window.znotes.config.keymap.editor.general.collapse.custom)}">
        <svg><use xlink:href="#iconContract"></use></svg>
    </span>
    <span class="fn__space"></span>
    <span data-type="min" class="block__icon ariaLabel" data-position="north" aria-label="${window.znotes.languages.min}${updateHotkeyAfterTip(window.znotes.config.keymap.general.closeTab.custom)}"><svg><use xlink:href='#iconMin'></use></svg></span>
</div>
<div class="fn__flex-1" style="margin-bottom: 8px"></div>`;

        this.tree = new Tree({
            element: this.element.lastElementChild as HTMLElement,
            data: null,
            click(element: HTMLElement, event?: MouseEvent) {
                const labelName = element.getAttribute("data-label");
                if (event) {
                    const actionElement = hasClosestByClassName(event.target as HTMLElement, "b3-list-item__action");
                    if (actionElement) {
                        openTagMenu(actionElement.parentElement, event, labelName);
                        return;
                    }
                }
                openGlobalSearch(app, `#${element.getAttribute("data-label")}#`, !window.znotes.ctrlIsPressed, {method: 0});
            },
            rightClick: (element: HTMLElement, event: MouseEvent) => {
                openTagMenu(element, event, element.getAttribute("data-label"));
            },
            blockExtHTML: window.znotes.config.readonly ? undefined : '<span class="b3-list-item__action"><svg><use xlink:href="#iconMore"></use></svg></span>',
            topExtHTML: window.znotes.config.readonly ? undefined : '<span class="b3-list-item__action"><svg><use xlink:href="#iconMore"></use></svg></span>'
        });
        // 为了快捷键的 dispatch
        this.element.querySelector('[data-type="collapse"]').addEventListener("click", () => {
            this.tree.collapseAll();
        });
        this.element.querySelector('[data-type="expand"]').addEventListener("click", () => {
            this.tree.expandAll();
        });
        this.element.addEventListener("click", (event: MouseEvent) => {
            setPanelFocus(this.element);
            let target = event.target as HTMLElement;
            while (target && !target.isEqualNode(this.element)) {
                if (target.classList.contains("block__icon")) {
                    const type = target.getAttribute("data-type");
                    switch (type) {
                        case "min":
                            getDockByType("tag").toggleModel("tag", false, true);
                            break;
                        case "sort":
                            window.znotes.menus.menu.remove();
                            window.znotes.menus.menu.append(new MenuItem({
                                icon: window.znotes.config.tag.sort === 0 ? "iconSelect" : undefined,
                                label: window.znotes.languages.fileNameASC,
                                click: () => {
                                    window.znotes.config.tag.sort = 0;
                                    this.update();
                                },
                            }).element);
                            window.znotes.menus.menu.append(new MenuItem({
                                icon: window.znotes.config.tag.sort === 1 ? "iconSelect" : undefined,
                                label: window.znotes.languages.fileNameDESC,
                                click: () => {
                                    window.znotes.config.tag.sort = 1;
                                    this.update();
                                },
                            }).element);
                            window.znotes.menus.menu.append(new MenuItem({
                                icon: window.znotes.config.tag.sort === 4 ? "iconSelect" : undefined,
                                label: window.znotes.languages.fileNameNatASC,
                                click: () => {
                                    window.znotes.config.tag.sort = 4;
                                    this.update();
                                },
                            }).element);
                            window.znotes.menus.menu.append(new MenuItem({
                                icon: window.znotes.config.tag.sort === 5 ? "iconSelect" : undefined,
                                label: window.znotes.languages.fileNameNatDESC,
                                click: () => {
                                    window.znotes.config.tag.sort = 5;
                                    this.update();
                                },
                            }).element);
                            window.znotes.menus.menu.append(new MenuItem({
                                icon: window.znotes.config.tag.sort === 7 ? "iconSelect" : undefined,
                                label: window.znotes.languages.refCountASC,
                                click: () => {
                                    window.znotes.config.tag.sort = 7;
                                    this.update();
                                },
                            }).element);
                            window.znotes.menus.menu.append(new MenuItem({
                                icon: window.znotes.config.tag.sort === 8 ? "iconSelect" : undefined,
                                label: window.znotes.languages.refCountDESC,
                                click: () => {
                                    window.znotes.config.tag.sort = 8;
                                    this.update();
                                },
                            }).element);
                            window.znotes.menus.menu.popup({x: event.clientX, y: event.clientY});
                            event.preventDefault();
                            event.stopPropagation();
                            break;
                        case "refresh":
                            this.update();
                            break;
                    }
                }
                target = target.parentElement;
            }
        });
        this.update(false);
    }

    private handleMsgCallback(data: IWebSocketData) {
        if (data) {
            switch (data.cmd) {
                case "transactions":
                    data.data[0].doOperations.forEach((item: IOperation) => {
                        let needReload = false;
                        if ((item.action === "update" || item.action === "insert") && item.data.indexOf('data-type="tag"') > -1) {
                            needReload = true;
                        } else if (item.action === "delete") {
                            needReload = true;
                        }
                        if (needReload) {
                            this.update();
                        }
                    });
                    break;
                case "closeBox":
                case "removeBox":
                case "removeDoc":
                case "mount":
                    if (data.cmd !== "mount" || data.code !== 1) {
                        this.update();
                    }
                    break;
            }
        }
    }

    public update(ignoreMaxListHint = true) {
        const element = this.element.querySelector('.block__icon[data-type="refresh"] svg');
        if (element.classList.contains("fn__rotate")) {
            return;
        }
        element.classList.add("fn__rotate");
        fetchPost("/api/tag/getTag", {
            sort: window.znotes.config.tag.sort,
            app: Constants.ZNOTES_APPID,
            ignoreMaxListHint
        }, response => {
            if (this.openNodes) {
                this.openNodes = this.tree.getExpandIds();
            }
            this.tree.updateData(response.data);
            if (this.openNodes) {
                this.tree.setExpandIds(this.openNodes);
            } else {
                this.openNodes = this.tree.getExpandIds();
            }
            element.classList.remove("fn__rotate");
        });
    }
}
