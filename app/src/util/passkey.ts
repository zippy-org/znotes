import {fetchSyncPost} from "./fetch";

const b64urlToBuffer = (value: string) => {
    let base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    while (base64.length % 4) {
        base64 += "=";
    }
    return Uint8Array.from(atob(base64), c => c.charCodeAt(0)).buffer;
};

const bufferToB64url = (buffer: ArrayBuffer) => {
    let binary = "";
    new Uint8Array(buffer).forEach(b => binary += String.fromCharCode(b));
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export const isPasskeySupported = () => {
    return !!(window.PublicKeyCredential && window.isSecureContext && navigator.credentials);
};

// 设备名用于在通行密钥列表中区分不同设备
export const getPasskeyDeviceName = () => {
    const ua = navigator.userAgent;
    let platform = "Device";
    if (/iPhone|iPad|iPod/.test(ua)) {
        platform = "iOS";
    } else if (/Android/.test(ua)) {
        platform = "Android";
    } else if (/Mac OS X|Macintosh/.test(ua)) {
        platform = "macOS";
    } else if (/Windows/.test(ua)) {
        platform = "Windows";
    } else if (/Linux/.test(ua)) {
        platform = "Linux";
    }
    let client = "Browser";
    if (/ZNotes\//.test(ua)) {
        client = "ZNotes";
    } else if (/Edg\//.test(ua)) {
        client = "Edge";
    } else if (/Firefox\//.test(ua)) {
        client = "Firefox";
    } else if (/Chrome\//.test(ua)) {
        client = "Chrome";
    } else if (/Safari\//.test(ua)) {
        client = "Safari";
    }
    return `${client} · ${platform}`;
};

// 为当前设备注册通行密钥，用户取消时抛出 NotAllowedError
export const registerPasskey = async (name = getPasskeyDeviceName()) => {
    const beginResponse = await fetchSyncPost("/api/system/passkey/registerBegin", {name});
    if (0 !== beginResponse.code) {
        throw new Error(beginResponse.msg);
    }

    const publicKey = beginResponse.data.options.publicKey;
    publicKey.challenge = b64urlToBuffer(publicKey.challenge);
    publicKey.user.id = b64urlToBuffer(publicKey.user.id);
    (publicKey.excludeCredentials || []).forEach((item: { id: string | ArrayBuffer }) => {
        item.id = b64urlToBuffer(item.id as string);
    });
    const credential = await navigator.credentials.create({publicKey}) as PublicKeyCredential;
    const response = credential.response as AuthenticatorAttestationResponse;
    const finishResponse = await fetchSyncPost("/api/system/passkey/registerFinish", {
        ceremony: beginResponse.data.ceremony,
        credential: {
            id: credential.id,
            rawId: bufferToB64url(credential.rawId),
            type: credential.type,
            authenticatorAttachment: credential.authenticatorAttachment || undefined,
            clientExtensionResults: credential.getClientExtensionResults(),
            response: {
                clientDataJSON: bufferToB64url(response.clientDataJSON),
                attestationObject: bufferToB64url(response.attestationObject),
                transports: response.getTransports ? response.getTransports() : [],
            },
        },
    });
    if (0 !== finishResponse.code) {
        throw new Error(finishResponse.msg);
    }
    try {
        localStorage.setItem("znotes-passkey-registered", "true");
    } catch (e) {
        // 隐私模式等场景下不可用
    }
};
