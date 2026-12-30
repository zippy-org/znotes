import type {SettingTabBuilder} from "../setting/builder";

/** 闪卡 Tab：各组注册实现（由 setting/tabs.ts 调用） */
const registerFlashcardCreationGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("creation", window.znotes.languages.configGroupCardCreation);

    group.switch("flashcard.mark", {
        title: window.znotes.languages.flashcardMark,
        desc: window.znotes.languages.flashcardMarkTip,
    });
    group.switch("flashcard.list", {
        title: window.znotes.languages.flashcardList,
        desc: window.znotes.languages.flashcardListTip,
    });
    group.switch("flashcard.heading", {
        title: window.znotes.languages.flashcardHeading,
        desc: window.znotes.languages.flashcardHeadingTip,
    });
    group.switch("flashcard.superBlock", {
        title: window.znotes.languages.flashcardSuperBlock,
        desc: window.znotes.languages.flashcardSuperBlockTip,
    });
};

const registerFlashcardReviewGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("review", window.znotes.languages.configGroupReview);

    group.select("flashcard.reviewMode", {
        title: window.znotes.languages.reviewMode,
        desc: window.znotes.languages.reviewModeTip,
        options: [
            {value: 0, label: window.znotes.languages.reviewMode0},
            {value: 1, label: window.znotes.languages.reviewMode1},
            {value: 2, label: window.znotes.languages.reviewMode2},
        ],
    });
    group.number("flashcard.newCardLimit", {
        title: window.znotes.languages.flashcardNewCardLimit,
        desc: window.znotes.languages.flashcardNewCardLimitTip,
        min: 0,
    });
    group.number("flashcard.reviewCardLimit", {
        title: window.znotes.languages.flashcardReviewCardLimit,
        desc: window.znotes.languages.flashcardReviewCardLimitTip,
        min: 0,
    });
    group.number("flashcard.requestRetention", {
        title: window.znotes.languages.flashcardFSRSParamRequestRetention,
        desc: window.znotes.languages.flashcardFSRSParamRequestRetentionTip,
        min: 0,
        max: 1,
        step: "0.01",
    });
    group.number("flashcard.maximumInterval", {
        title: window.znotes.languages.flashcardFSRSParamMaximumInterval,
        desc: window.znotes.languages.flashcardFSRSParamMaximumIntervalTip,
        min: 1,
        max: 36500,
    });
    group.textBlock("flashcard.weights", {
        title: window.znotes.languages.flashcardFSRSParamWeights,
        desc: window.znotes.languages.flashcardFSRSParamWeightsTip,
        mode: "input-text",
    });
};

const registerFlashcardOthersGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("others", window.znotes.languages.configGroupOthers);

    group.switch("flashcard.deck", {
        title: window.znotes.languages.flashcardDeck,
        desc: window.znotes.languages.flashcardDeckTip,
    });
};

export const registerFlashcardTab = (tab: SettingTabBuilder) => {
    registerFlashcardCreationGroup(tab);
    registerFlashcardReviewGroup(tab);
    registerFlashcardOthersGroup(tab);
};
