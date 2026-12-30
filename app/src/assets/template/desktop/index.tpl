<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport"
          content="width=device-width, initial-scale=1.0, maximum-scale=1.0, viewport-fit=cover, user-scalable=no">
    <title>ZNotes</title>
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials">
    <script src="../../protyle/js/pdf/pdf.min.mjs?v=4.7.85" type="module"></script>
    <link rel="icon" href="../../favicon.ico" sizes="48x48">
    <link rel="icon" href="../../favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="../../apple-touch-icon.png">
    <meta name="theme-color" content="#111111">
</head>
<body class="fn__flex-column">
<div id="loading" class="b3-dialog b3-dialog--open">
    <div class="b3-dialog__scrim" style="background-color: #1e1e1e"></div>
    <img style="position: absolute;width: 24vh;" src="../../icon.svg">
</div>
<div id="toolbar" class="toolbar fn__flex"></div>
<div class="fn__flex-1 fn__flex">
    <div id="dockLeft" class="dock fn__none">
        <div class="dock__items"></div>
        <div class="dock__split fn__none"></div>
        <div class="dock__items"></div>
        <div class="fn__flex-1 dock__item--space"></div>
        <div class="dock__items"></div>
    </div>
    <div id="layouts" class="layout fn__flex-1"></div>
    <div id="dockRight" class="dock fn__none">
        <div class="dock__items"></div>
        <div class="dock__split fn__none"></div>
        <div class="dock__items"></div>
        <div class="fn__flex-1 dock__item--space"></div>
        <div class="dock__items"></div>
    </div>
</div>
<div id="status" class="fn__flex status"></div>
<div id="commonMenu" class="b3-menu fn__none">
    <div class="b3-menu__title fn__none">
        <svg class="b3-menu__icon"><use xlink:href="#iconLeft"></use></svg>
        <span class="b3-menu__label"></span>
    </div>
    <div class="b3-menu__items"></div>
</div>
<div id="message" class="b3-snackbars"></div>
<div id="tooltip" class="tooltip fn__none"></div>
</body>
</html>
