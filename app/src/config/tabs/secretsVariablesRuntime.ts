import {createConfigNamespaceApi} from "../util/namespaceApi";

/** 密钥库 Tab 命名空间：设置面板注册项 save */
export const secretsConfigApi = createConfigNamespaceApi<Config.ISecrets>({
    namespace: "secrets",
    getConfig: () => window.znotes.config.secrets,
    setConfig: (data) => {
        window.znotes.config.secrets = data;
    },
    apiPath: "/api/setting/setSecrets",
});

/** 变量库 Tab 命名空间：设置面板注册项 save */
export const variablesConfigApi = createConfigNamespaceApi<Config.IVariables>({
    namespace: "variables",
    getConfig: () => window.znotes.config.variables,
    setConfig: (data) => {
        window.znotes.config.variables = data;
    },
    apiPath: "/api/setting/setVariables",
});
