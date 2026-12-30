import type {SettingTabBuilder} from "../setting/builder";
import {Constants} from "../../constants";

const registerAboutInfoGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("info", "");

    group.slot({
        key: "aboutLogo",
        keywords: [
            window.znotes.languages.znotesNote,
            window.znotes.languages.slogan,
            window.znotes.languages.currentVer,
        ],
        html: () => `<div class="fn__flex b3-label config-item config-wrap">
    <img class="config-about__icon" src="/stage/icon.png" alt="">
    <div class="fn__flex-1">
        <div class="config-name">${window.znotes.languages.znotesNote}</div>
        <div class="b3-label__text">${window.znotes.languages.slogan}</div>
    </div>
    <span class="fn__space"></span>
    <span class="ft__on-surface" aria-label="${window.znotes.languages.currentVer}">v${Constants.ZNOTES_VERSION}</span>
</div>`,
    });
    group.slot({
        key: "aboutLicense",
        keywords: [window.znotes.languages.about1],
        html: () => `<div class="b3-label config-item">
    <div class="b3-label__text">${window.znotes.languages.about1}</div>
</div>`,
    });
};

export const registerAboutTab = (tab: SettingTabBuilder) => {
    registerAboutInfoGroup(tab);
};
