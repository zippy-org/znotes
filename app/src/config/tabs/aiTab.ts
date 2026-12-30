import type {SettingTabBuilder} from "../setting/builder";
import {confirmDialog} from "../../dialog/confirmDialog";
import {showMessage} from "../../dialog/message";
import {fetchPost} from "../../util/fetch";
import {
    genProvidersBlockHtml,
    getProvidersBlockKeywords,
    mountProvidersBlock,
    genModelPickerHtml,
    getModelPickerKeywords,
    mountModelPickerBlock,
    genMcpServersBlockHtml,
    getMcpServersBlockKeywords,
    mountMcpServersBlock,
    genEmbeddingStatsHtml,
    getEmbeddingStatsKeywords,
    mountEmbeddingStatsBlock,
    mountEmbeddingTestBtn,
    mountRerankTestBtn,
} from "./aiUi";

const registerAiProvidersGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("providers", window.znotes.languages.apiProvider);

    group.slot({
        key: "providers",
        keywords: getProvidersBlockKeywords(),
        html: genProvidersBlockHtml,
        afterMount: mountProvidersBlock,
    });
};

const registerAiEditingGroup = (tab: SettingTabBuilder) => {
    const groupId = "editing";
    const group = tab.group(groupId, window.znotes.languages.editor);

    group.slot({
        key: "editingModelPicker",
        keywords: getModelPickerKeywords(groupId),
        html: () => genModelPickerHtml(groupId),
        afterMount: (root) => mountModelPickerBlock(root, groupId),
    });
    group.number("ai.editing.maxCompletionTokens", {
        title: window.znotes.languages.apiMaxTokens,
        desc: window.znotes.languages.apiMaxTokensTip,
        min: 0,
    });
    group.number("ai.editing.maxHistoryMessages", {
        title: window.znotes.languages.apiMaxContexts,
        desc: window.znotes.languages.apiMaxContextsTip,
        min: 1,
        max: 64,
    });
    group.number("ai.editing.temperature", {
        title: window.znotes.languages.apiTemperature,
        desc: window.znotes.languages.apiTemperatureTip,
        min: 0,
        max: 2,
        step: "0.1",
    });
};

const registerAiAgentGroup = (tab: SettingTabBuilder) => {
    const groupId = "agent";
    const group = tab.group(groupId, window.znotes.languages.agentChat);

    group.slot({
        key: "agentModelPicker",
        keywords: getModelPickerKeywords(groupId),
        html: () => genModelPickerHtml(groupId),
        afterMount: (root) => mountModelPickerBlock(root, groupId),
    });
    group.number("ai.agent.maxCompletionTokens", {
        title: window.znotes.languages.apiMaxTokens,
        desc: window.znotes.languages.apiMaxTokensTip,
        min: 0,
    });
    group.number("ai.agent.maxToolCallRounds", {
        title: window.znotes.languages.agentMaxToolCallRounds,
        desc: window.znotes.languages.agentMaxToolCallRoundsTip,
        min: 0,
    });
    group.number("ai.agent.temperature", {
        title: window.znotes.languages.apiTemperature,
        desc: window.znotes.languages.apiTemperatureTip,
        min: 0,
        max: 2,
        step: "0.1",
    });
    group.number("ai.agent.sessionTimeout", {
        title: window.znotes.languages.agentTimeout,
        desc: window.znotes.languages.agentTimeoutTip,
        min: 0,
        max: 3600,
        unit: "s",
    });
    group.number("ai.agent.confirmTimeout", {
        title: window.znotes.languages.agentConfirmTimeout,
        desc: window.znotes.languages.agentConfirmTimeoutTip,
        min: 0,
        unit: "s",
    });
    group.number("ai.agent.maxRetries", {
        title: window.znotes.languages.agentMaxRetries,
        desc: window.znotes.languages.agentMaxRetriesTip,
        min: 0,
    });
};

const registerAiMcpGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("mcp", window.znotes.languages.configGroupMcp);

    group.slot({
        key: "mcpServers",
        keywords: getMcpServersBlockKeywords(),
        html: genMcpServersBlockHtml,
        afterMount: mountMcpServersBlock,
    });
};

const registerAiEmbeddingGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("embedding", window.znotes.languages.configGroupEmbedding);

    group.switch("ai.embedding.enabled", {
        title: window.znotes.languages.semanticSearch,
        desc: window.znotes.languages.semanticSearchTip,
    });
    group.textBlock("ai.embedding.baseURL", {
        title: window.znotes.languages.apiBaseURL,
        desc: window.znotes.languages.apiBaseURLEmbeddingTip,
        mode: "input-text",
    });
    group.textBlock("ai.embedding.apiKey", {
        title: window.znotes.languages.apiKey,
        desc: window.znotes.languages.apiKeyTip,
        mode: "input-password",
    });
    group.textBlock("ai.embedding.name", {
        title: window.znotes.languages.apiModel,
        desc: window.znotes.languages.apiModelTip,
        mode: "input-text",
        afterMount: mountEmbeddingTestBtn,
    });
    group.number("ai.embedding.dimensions", {
        title: window.znotes.languages.apiDimensions,
        desc: window.znotes.languages.apiDimensionsTip,
        min: 0,
    });
    group.number("ai.embedding.timeout", {
        title: window.znotes.languages.apiTimeout,
        desc: window.znotes.languages.apiTimeoutTip,
        min: 1,
        unit: "s",
    });

    // 独立的嵌入索引重建按钮，不与全局重建索引耦合
    group.button({
        id: "rebuildEmbeddingIndex",
        title: window.znotes.languages.rebuildEmbeddingIndex,
        desc: window.znotes.languages.rebuildEmbeddingIndexTip,
        label: window.znotes.languages.rebuildEmbeddingIndex,
        icon: "iconRefresh",
        afterMount: (root) => {
            root.querySelector("#rebuildEmbeddingIndex")?.addEventListener("click", () => {
                confirmDialog(window.znotes.languages.rebuildEmbeddingIndex,
                    window.znotes.languages.rebuildEmbeddingIndexConfirmTip, () => {
                    fetchPost("/api/ai/reindexEmbedding", {}, () => {
                        showMessage(window.znotes.languages.rebuildEmbeddingIndexStarted);
                    });
                });
            });
        },
    });

    // 嵌入索引进度条 + 统计数字（只读展示，slot 注入）
    group.slot({
        key: "embeddingStats",
        keywords: getEmbeddingStatsKeywords(),
        html: genEmbeddingStatsHtml,
        afterMount: mountEmbeddingStatsBlock,
    });
};

const registerAiRerankGroup = (tab: SettingTabBuilder) => {
    const group = tab.group("rerank", window.znotes.languages.configGroupRerank);

    group.switch("ai.rerank.enabled", {
        title: window.znotes.languages.rerankModel,
        desc: window.znotes.languages.rerankTip,
    });
    group.textBlock("ai.rerank.endpoint", {
        title: window.znotes.languages.apiEndpoint,
        desc: window.znotes.languages.apiEndpointRerankTip,
        mode: "input-text",
    });
    group.textBlock("ai.rerank.apiKey", {
        title: window.znotes.languages.apiKey,
        desc: window.znotes.languages.apiKeyTip,
        mode: "input-password",
    });
    group.textBlock("ai.rerank.name", {
        title: window.znotes.languages.apiModel,
        desc: window.znotes.languages.apiModelTip,
        mode: "input-text",
        afterMount: mountRerankTestBtn,
    });
    group.number("ai.rerank.candidateCount", {
        title: window.znotes.languages.rerankCandidateCount,
        desc: window.znotes.languages.rerankCandidateCountTip,
        min: 5,
        max: 100,
    });
    group.number("ai.rerank.timeout", {
        title: window.znotes.languages.apiTimeout,
        desc: window.znotes.languages.apiTimeoutTip,
        min: 1,
        unit: "s",
    });
};

export const registerAiTab = (tab: SettingTabBuilder) => {
    registerAiProvidersGroup(tab);
    registerAiEditingGroup(tab);
    registerAiAgentGroup(tab);
    registerAiMcpGroup(tab);
    // TODO: add skills group?
    registerAiEmbeddingGroup(tab);
    registerAiRerankGroup(tab);
};
