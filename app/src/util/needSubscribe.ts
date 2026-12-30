import {showMessage} from "../dialog/message";
import {getCloudURL} from "../config/util/about";
import {isInIOS} from "../protyle/util/compatibility";

export const needSubscribe = (tip = window.znotes.languages._kernel[29]) => {
    if (window.znotes.user && (window.znotes.user.userZNotesProExpireTime === -1 || window.znotes.user.userZNotesProExpireTime > 0)) {
        // 终身会员或订阅未过期
        return false;
    }
    if (tip) {
        if (tip === window.znotes.languages._kernel[29]) {
            tip = isInIOS() ? window.znotes.languages._kernel[295] : window.znotes.languages._kernel[29].replaceAll("${accountServer}", getCloudURL(""));
        }
        showMessage(tip);
    }
    return true;
};

/**
 * 判断是否可以使用第三方同步
 */
export const isPaidUser = () => {
    return true;
};
