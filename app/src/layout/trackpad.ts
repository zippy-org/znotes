import {App} from "../index";
import {goBack, goForward} from "../util/backForward";
import {setZoom} from "./topBar";
import {isBrowser} from "../util/functions";

// 触控板手势（与 Notion 桌面端一致）：双指左右轻扫切换上一页 / 下一页，双指捏合缩放界面

// 目标元素（或其祖先）在该方向还能横向滚动时，横向滑动交给内容（宽表格、看板等）
const canScrollX = (target: EventTarget, deltaX: number) => {
    let element = target instanceof Element ? target : null;
    while (element && element !== document.body) {
        if (element.scrollWidth > element.clientWidth + 1) {
            const overflowX = getComputedStyle(element).overflowX;
            if (overflowX === "auto" || overflowX === "scroll") {
                if (deltaX < 0 ? element.scrollLeft > 0 : element.scrollLeft + element.clientWidth < element.scrollWidth - 1) {
                    return true;
                }
            }
        }
        element = element.parentElement;
    }
    return false;
};

export const initTrackpadGestures = (app: App) => {
    let swipeX = 0;
    let swiped = false;
    let swipeTimer: number;
    let pinch = 0;
    window.addEventListener("wheel", (event: WheelEvent) => {
        // macOS 触控板捏合以 ctrlKey + wheel 事件送达；浏览器中保留浏览器自身的缩放
        if (event.ctrlKey) {
            if (isBrowser()) {
                return;
            }
            event.preventDefault();
            pinch += event.deltaY;
            if (Math.abs(pinch) >= 40) {
                setZoom(pinch < 0 ? "zoomIn" : "zoomOut");
                pinch = 0;
            }
            return;
        }
        if (event.deltaMode !== 0 || Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.5) {
            return;
        }
        if (canScrollX(event.target, event.deltaX)) {
            swipeX = 0;
            return;
        }
        swipeX += event.deltaX;
        window.clearTimeout(swipeTimer);
        // 一次手势结束（停顿）后才允许再次触发
        swipeTimer = window.setTimeout(() => {
            swipeX = 0;
            swiped = false;
        }, 300);
        if (!swiped && Math.abs(swipeX) > 180) {
            swiped = true;
            if (swipeX < 0) {
                goBack(app);
            } else {
                goForward(app);
            }
        }
    }, {passive: false});
};
