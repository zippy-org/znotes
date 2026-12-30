import {MenuItem} from "./Menu";
import {copySubMenu} from "./commonMenuItem";

export const initSearchMenu = (id: string) => {
    window.znotes.menus.menu.remove();
    window.znotes.menus.menu.append(new MenuItem({
        id: "copy",
        icon: "iconCopy",
        label: window.znotes.languages.copy,
        type: "submenu",
        submenu: copySubMenu([id])
    }).element);
    return window.znotes.menus.menu;
};
