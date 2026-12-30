
export const getDefaultType = () => {
    return {
        audioBlock: window.znotes.config.search.audioBlock,
        videoBlock: window.znotes.config.search.videoBlock,
        iframeBlock: window.znotes.config.search.iframeBlock,
        widgetBlock: window.znotes.config.search.widgetBlock,
        document: window.znotes.config.search.document,
        heading: window.znotes.config.search.heading,
        list: window.znotes.config.search.list,
        listItem: window.znotes.config.search.listItem,
        codeBlock: window.znotes.config.search.codeBlock,
        htmlBlock: window.znotes.config.search.htmlBlock,
        mathBlock: window.znotes.config.search.mathBlock,
        table: window.znotes.config.search.table,
        blockquote: window.znotes.config.search.blockquote,
        callout: window.znotes.config.search.callout,
        superBlock: window.znotes.config.search.superBlock,
        paragraph: window.znotes.config.search.paragraph,
        embedBlock: window.znotes.config.search.embedBlock,
        databaseBlock: window.znotes.config.search.databaseBlock,
    };
};

export const getDefaultSubType = (): Config.IUILayoutTabSearchConfigSubTypes => {
    return {
        h1: false, h2: false, h3: false, h4: false, h5: false, h6: false,
        o: false, u: false, t: false,
    };
};
