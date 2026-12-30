import {createConfigNamespaceApi} from "../util/namespaceApi";

/** 闪卡 Tab 命名空间：设置面板注册项 save */
export const flashcardConfigApi = createConfigNamespaceApi<Config.IFlashCard>({
    namespace: "flashcard",
    getConfig: () => window.znotes.config.flashcard,
    setConfig: (data) => {
        window.znotes.config.flashcard = data;
    },
    apiPath: "/api/setting/setFlashcard",
});
