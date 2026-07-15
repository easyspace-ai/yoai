(function () {
  if (window.__visualEditBridge) return;
  window.__visualEditBridge = true;

  var selectionEnabled = false;
  var commentModeEnabled = false;
  var selectedElement = null;
  var hoveredElement = null;
  var commentMarkers = [];
  var commentMarkerEls = {};
  var trackedCommentId = null;
  var trackedCommentSelector = null;

  var hoverOverlay = document.createElement("div");
  hoverOverlay.id = "__ve-hover-overlay";
  hoverOverlay.style.cssText =
    "position:fixed;pointer-events:none;z-index:99998;border:2px solid rgba(99,102,241,0.6);background:rgba(99,102,241,0.08);display:none;transition:all 0.1s ease;border-radius:2px;";
  document.body.appendChild(hoverOverlay);

  var selectOverlay = document.createElement("div");
  selectOverlay.id = "__ve-select-overlay";
  selectOverlay.style.cssText =
    "position:fixed;pointer-events:none;z-index:99999;border:2px solid #6366f1;background:rgba(99,102,241,0.05);display:none;border-radius:2px;";
  document.body.appendChild(selectOverlay);

  var tagLabel = document.createElement("div");
  tagLabel.id = "__ve-tag-label";
  tagLabel.style.cssText =
    "position:fixed;pointer-events:none;z-index:100000;background:#6366f1;color:white;font-size:11px;font-weight:600;padding:2px 6px;border-radius:3px;font-family:ui-monospace,monospace;display:none;white-space:nowrap;";
  document.body.appendChild(tagLabel);

  var commentHoverOverlay = document.createElement("div");
  commentHoverOverlay.id = "__vc-hover-overlay";
  commentHoverOverlay.style.cssText =
    "position:fixed;pointer-events:none;z-index:99998;border:2px solid rgba(245,158,11,0.7);background:rgba(245,158,11,0.08);display:none;transition:all 0.1s ease;border-radius:2px;";
  document.body.appendChild(commentHoverOverlay);

  var commentMarkerContainer = document.createElement("div");
  commentMarkerContainer.id = "__vc-marker-container";
  commentMarkerContainer.style.cssText =
    "position:fixed;inset:0;pointer-events:none;z-index:100001;";
  document.body.appendChild(commentMarkerContainer);

  function generateSelector(el) {
    if (el.id) return "#" + el.id;
    var parts = [];
    var current = el;
    var depth = 0;
    while (current && current !== document.body && depth < 5) {
      var selector = current.tagName.toLowerCase();
      if (current.id) {
        parts.unshift("#" + current.id);
        break;
      }
      if (current.className && typeof current.className === "string") {
        var classes = current.className
          .trim()
          .split(/\s+/)
          .filter(function (c) {
            return c.indexOf("__ve-") !== 0;
          })
          .slice(0, 3);
        if (classes.length > 0) selector += "." + classes.join(".");
      }
      if (current.parentElement) {
        var siblings = Array.from(current.parentElement.children).filter(function (s) {
          return s.tagName === current.tagName;
        });
        if (siblings.length > 1) {
          var idx = siblings.indexOf(current) + 1;
          selector += ":nth-child(" + idx + ")";
        }
      }
      parts.unshift(selector);
      current = current.parentElement;
      depth++;
    }
    return parts.join(" > ");
  }

  function extractElementInfo(el) {
    var rect = el.getBoundingClientRect();
    var cs = window.getComputedStyle(el);
    var tag = el.tagName.toLowerCase();
    var textTags = [
      "p",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "span",
      "a",
      "label",
      "li",
      "td",
      "th",
      "figcaption",
      "caption",
      "blockquote",
      "em",
      "strong",
      "b",
      "i",
      "u",
      "small",
      "code",
      "pre",
    ];
    var isText = textTags.indexOf(tag) !== -1;
    var isSvg = tag === "svg" || el.closest("svg") !== null;
    var isIcon =
      isSvg ||
      (el.children.length === 1 &&
        el.children[0] &&
        el.children[0].tagName &&
        el.children[0].tagName.toLowerCase() === "svg");
    var text = "";
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType === 3)
        text += (el.childNodes[i].textContent || "").trim() + " ";
    }
    text = text.trim().slice(0, 200);
    if (!text) text = (el.textContent || "").slice(0, 200);

    var sourceLocation = resolveSourceLocation(el);
    var isCompositeText = isCompositeTextContainer(el);
    var canDirectSaveText = !isCompositeText && isLeafTextTarget(el);

    return {
      tagName: tag,
      className: typeof el.className === "string" ? el.className : "",
      textContent: text,
      selector: generateSelector(el),
      boundingRect: {
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
        bottom: rect.bottom,
        right: rect.right,
      },
      computedStyles: {
        color: cs.color,
        backgroundColor: cs.backgroundColor,
        fontSize: cs.fontSize,
        fontWeight: cs.fontWeight,
        fontStyle: cs.fontStyle,
        textAlign: cs.textAlign,
        letterSpacing: cs.letterSpacing,
        lineHeight: cs.lineHeight,
        marginTop: cs.marginTop,
        marginRight: cs.marginRight,
        marginBottom: cs.marginBottom,
        marginLeft: cs.marginLeft,
        paddingTop: cs.paddingTop,
        paddingRight: cs.paddingRight,
        paddingBottom: cs.paddingBottom,
        paddingLeft: cs.paddingLeft,
        width: cs.width,
        height: cs.height,
        borderWidth: cs.borderWidth,
        borderColor: cs.borderColor,
        borderStyle: cs.borderStyle,
        borderRadius: cs.borderRadius,
        display: cs.display,
        flexDirection: cs.flexDirection,
        alignItems: cs.alignItems,
        justifyContent: cs.justifyContent,
        gap: cs.gap,
      },
      isTextElement: isText || (text.length > 0 && el.children.length === 0),
      isIconElement: isIcon,
      hasChildren: el.children.length > 0,
      childCount: el.children.length,
      sourceLocation: sourceLocation,
      isCompositeText: isCompositeText,
      canDirectSaveText: canDirectSaveText,
    };
  }

  function normalizeSourceFile(fileName) {
    if (!fileName) return "";
    var file = String(fileName).replace(/\\/g, "/");
    var srcIdx = file.indexOf("/src/");
    if (srcIdx >= 0) return file.slice(srcIdx + 1);
    var relIdx = file.lastIndexOf("src/");
    if (relIdx >= 0) return file.slice(relIdx);
    return file;
  }

  function parseDataSourceAttr(val) {
    if (!val) return null;
    var parts = String(val).split(":");
    if (parts.length < 3) return null;
    var colStr = parts.pop();
    var lineStr = parts.pop();
    var filePath = parts.join(":");
    var lineNum = parseInt(lineStr, 10);
    var colNum = parseInt(colStr, 10);
    if (filePath && !isNaN(lineNum) && !isNaN(colNum)) {
      return { file: filePath, line: lineNum, col: colNum };
    }
    return null;
  }

  function getReactFiberSource(el) {
    if (!el || typeof el !== "object") return null;
    var fiberKey = null;
    for (var k in el) {
      if (k.indexOf("__reactFiber$") === 0 || k.indexOf("__reactInternalInstance$") === 0) {
        fiberKey = k;
        break;
      }
    }
    if (!fiberKey) return null;
    var fiber = el[fiberKey];
    while (fiber) {
      var props = fiber.memoizedProps;
      if (props && props["data-source"]) {
        var fromProps = parseDataSourceAttr(props["data-source"]);
        if (fromProps) return fromProps;
      }
      var ds = fiber._debugSource;
      if (ds && ds.fileName) {
        return {
          file: normalizeSourceFile(ds.fileName),
          line: ds.lineNumber || 1,
          col: ds.columnNumber || 0,
        };
      }
      fiber = fiber.return;
    }
    return null;
  }

  function resolveSourceLocation(el) {
    var sourceEl = el;
    while (sourceEl && sourceEl !== document.body && sourceEl !== document.documentElement) {
      var srcAttr = sourceEl.getAttribute("data-source");
      if (srcAttr) {
        var parsed = parseDataSourceAttr(srcAttr);
        if (parsed) return parsed;
        break;
      }
      var fiberSource = getReactFiberSource(sourceEl);
      if (fiberSource && fiberSource.file) return fiberSource;
      sourceEl = sourceEl.parentElement;
    }
    return null;
  }

  function isCompositeTextContainer(el) {
    if (!el || el.children.length === 0) return false;
    var textChildren = 0;
    for (var i = 0; i < el.children.length; i++) {
      if ((el.children[i].textContent || "").trim()) textChildren++;
    }
    return textChildren > 1;
  }

  function isLeafTextTarget(el) {
    if (!el) return false;
    if (el.children.length > 0) return false;
    for (var i = 0; i < el.childNodes.length; i++) {
      if (el.childNodes[i].nodeType !== 3) return false;
    }
    return el.childNodes.length > 0 || Boolean((el.textContent || "").trim());
  }

  function positionOverlay(overlay, rect) {
    overlay.style.top = rect.top + "px";
    overlay.style.left = rect.left + "px";
    overlay.style.width = rect.width + "px";
    overlay.style.height = rect.height + "px";
    overlay.style.display = "block";
  }

  function positionTagLabel(rect, tagText) {
    tagLabel.textContent = tagText;
    tagLabel.style.display = "block";
    var labelTop = rect.top - 22;
    tagLabel.style.top = (labelTop < 4 ? rect.bottom + 4 : labelTop) + "px";
    tagLabel.style.left = rect.left + "px";
  }

  function hideOverlays() {
    hoverOverlay.style.display = "none";
  }
  function hideSelection() {
    selectOverlay.style.display = "none";
    tagLabel.style.display = "none";
  }

  function shouldIgnore(el) {
    if (!el || el === document.body || el === document.documentElement) return true;
    if (el.id && (el.id.indexOf("__ve-") === 0 || el.id.indexOf("__vc-") === 0)) return true;
    if (el.closest && el.closest('[id^="__vc-"]')) return true;
    return false;
  }

  function disableSelectionMode() {
    selectionEnabled = false;
    document.body.style.cursor = commentModeEnabled ? "crosshair" : "";
    document.removeEventListener("mousemove", onMouseMove, true);
    document.removeEventListener("mouseleave", onMouseLeave, true);
    document.removeEventListener("click", onClick, true);
    hoveredElement = null;
    hideOverlays();
    hideSelection();
    selectedElement = null;
  }

  function clearCommentMarkers() {
    var ids = Object.keys(commentMarkerEls);
    for (var mi = 0; mi < ids.length; mi++) {
      var node = commentMarkerEls[ids[mi]];
      if (node && node.parentNode) node.parentNode.removeChild(node);
    }
    commentMarkerEls = {};
  }

  function disableCommentMode() {
    commentModeEnabled = false;
    document.body.style.cursor = selectionEnabled ? "crosshair" : "";
    document.removeEventListener("mousemove", onCommentMouseMove, true);
    document.removeEventListener("mouseleave", onCommentMouseLeave, true);
    document.removeEventListener("click", onCommentClick, true);
    commentHoverOverlay.style.display = "none";
    clearCommentMarkers();
    trackedCommentId = null;
    trackedCommentSelector = null;
  }

  function positionCommentMarker(markerEl, rect, number, active) {
    markerEl.style.display = "block";
    markerEl.style.top = Math.max(4, rect.top - 10) + "px";
    markerEl.style.left = Math.max(4, rect.left + rect.width - 10) + "px";
    markerEl.textContent = String(number);
    markerEl.style.background = active ? "#d97706" : "#f59e0b";
    markerEl.style.transform = active ? "scale(1.1)" : "scale(1)";
  }

  function renderCommentMarkers() {
    clearCommentMarkers();
    for (var ci = 0; ci < commentMarkers.length; ci++) {
      var marker = commentMarkers[ci];
      try {
        var el = document.querySelector(marker.selector);
        if (!el || shouldIgnore(el)) continue;
        var badge = document.createElement("div");
        badge.id = "__vc-marker-" + marker.id;
        badge.style.cssText =
          "position:fixed;pointer-events:none;z-index:100002;width:20px;height:20px;border-radius:9999px;background:#f59e0b;color:white;font-size:10px;font-weight:700;display:flex;align-items:center;justify-content:center;font-family:ui-sans-serif,system-ui,sans-serif;box-shadow:0 1px 4px rgba(0,0,0,0.25);transition:transform 0.1s ease;";
        commentMarkerContainer.appendChild(badge);
        commentMarkerEls[marker.id] = badge;
        positionCommentMarker(badge, el.getBoundingClientRect(), marker.number, !!marker.active);
      } catch (me) {
        /* invalid selector */
      }
    }
  }

  function updateCommentMarkers() {
    var ids = Object.keys(commentMarkerEls);
    for (var ui = 0; ui < ids.length; ui++) {
      var id = ids[ui];
      var markerData = null;
      for (var mj = 0; mj < commentMarkers.length; mj++) {
        if (commentMarkers[mj].id === id) {
          markerData = commentMarkers[mj];
          break;
        }
      }
      if (!markerData) continue;
      try {
        var mel = document.querySelector(markerData.selector);
        if (!mel || shouldIgnore(mel)) {
          commentMarkerEls[id].style.display = "none";
          continue;
        }
        positionCommentMarker(
          commentMarkerEls[id],
          mel.getBoundingClientRect(),
          markerData.number,
          !!markerData.active,
        );
      } catch (ue) {
        /* invalid selector */
      }
    }
  }

  function postTrackedCommentRect() {
    if (!trackedCommentId || !trackedCommentSelector) return;
    try {
      var tel = document.querySelector(trackedCommentSelector);
      if (!tel || shouldIgnore(tel)) return;
      var rect = tel.getBoundingClientRect();
      window.parent.postMessage(
        {
          type: "visual-edit:comment-rect-update",
          id: trackedCommentId,
          boundingRect: {
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            bottom: rect.bottom,
            right: rect.right,
          },
        },
        "*",
      );
    } catch (te) {
      /* invalid selector */
    }
  }

  function onMouseMove(e) {
    if (!selectionEnabled) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    if (shouldIgnore(el) || el === hoveredElement) return;
    hoveredElement = el;
    if (el === selectedElement) {
      hideOverlays();
      return;
    }
    positionOverlay(hoverOverlay, el.getBoundingClientRect());
  }

  function onMouseLeave() {
    hoveredElement = null;
    hideOverlays();
  }

  function findPanelId(el) {
    var cur = el;
    while (cur && cur !== document.body) {
      if (cur.getAttribute && cur.getAttribute("data-panel-id")) {
        return cur.getAttribute("data-panel-id");
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function onClick(e) {
    if (!selectionEnabled) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    var el = document.elementFromPoint(e.clientX, e.clientY);
    if (shouldIgnore(el)) return;
    var panelId = findPanelId(el);
    if (panelId) {
      window.parent.postMessage({ type: "visual-edit:panel-selected", panelId: panelId }, "*");
      return;
    }
    selectedElement = el;
    hoveredElement = null;
    hideOverlays();
    var rect = el.getBoundingClientRect();
    positionOverlay(selectOverlay, rect);
    var info = extractElementInfo(el);
    positionTagLabel(rect, info.tagName);
    window.parent.postMessage({ type: "visual-edit:element-selected", element: info }, "*");
  }

  function onCommentMouseMove(e) {
    if (!commentModeEnabled) return;
    var el = document.elementFromPoint(e.clientX, e.clientY);
    if (shouldIgnore(el)) return;
    commentHoverOverlay.style.display = "block";
    positionOverlay(commentHoverOverlay, el.getBoundingClientRect());
  }

  function onCommentMouseLeave() {
    commentHoverOverlay.style.display = "none";
  }

  function onCommentClick(e) {
    if (!commentModeEnabled) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    var el = document.elementFromPoint(e.clientX, e.clientY);
    if (shouldIgnore(el)) return;
    commentHoverOverlay.style.display = "none";
    var info = extractElementInfo(el);
    window.parent.postMessage({ type: "visual-edit:comment-target", element: info }, "*");
  }

  function updateSelectedOverlay() {
    if (!selectedElement || !document.contains(selectedElement)) {
      hideSelection();
      return;
    }
    var rect = selectedElement.getBoundingClientRect();
    positionOverlay(selectOverlay, rect);
    positionTagLabel(rect, selectedElement.tagName.toLowerCase());
  }

  window.addEventListener(
    "scroll",
    function () {
      updateSelectedOverlay();
      updateCommentMarkers();
      postTrackedCommentRect();
    },
    true,
  );
  window.addEventListener("resize", function () {
    updateSelectedOverlay();
    updateCommentMarkers();
    postTrackedCommentRect();
  });

  window.addEventListener("message", function (e) {
    var msg = e.data;
    if (!msg || !msg.type || typeof msg.type !== "string") return;
    if (msg.type.indexOf("visual-edit:") !== 0) return;
    switch (msg.type) {
      case "visual-edit:enable-selection":
        disableCommentMode();
        selectionEnabled = true;
        document.body.style.cursor = "crosshair";
        document.addEventListener("mousemove", onMouseMove, true);
        document.addEventListener("mouseleave", onMouseLeave, true);
        document.addEventListener("click", onClick, true);
        break;
      case "visual-edit:disable-selection":
        disableSelectionMode();
        break;
      case "visual-edit:enable-comments":
        disableSelectionMode();
        commentModeEnabled = true;
        document.body.style.cursor = "crosshair";
        document.addEventListener("mousemove", onCommentMouseMove, true);
        document.addEventListener("mouseleave", onCommentMouseLeave, true);
        document.addEventListener("click", onCommentClick, true);
        renderCommentMarkers();
        break;
      case "visual-edit:disable-comments":
        disableCommentMode();
        break;
      case "visual-edit:sync-comments":
        commentMarkers = Array.isArray(msg.markers) ? msg.markers : [];
        renderCommentMarkers();
        break;
      case "visual-edit:track-comment":
        trackedCommentId = msg.id || null;
        trackedCommentSelector = msg.selector || null;
        updateCommentMarkers();
        postTrackedCommentRect();
        break;
      case "visual-edit:select-parent":
        if (
          selectedElement &&
          selectedElement.parentElement &&
          selectedElement.parentElement !== document.body
        ) {
          selectedElement = selectedElement.parentElement;
          var r = selectedElement.getBoundingClientRect();
          positionOverlay(selectOverlay, r);
          var info = extractElementInfo(selectedElement);
          positionTagLabel(r, info.tagName);
          window.parent.postMessage({ type: "visual-edit:parent-selected", element: info }, "*");
        }
        break;
      case "visual-edit:deselect":
        selectedElement = null;
        hideSelection();
        window.parent.postMessage({ type: "visual-edit:element-deselected" }, "*");
        break;
      case "visual-edit:apply-style":
        if (selectedElement && msg.property && msg.value !== undefined) {
          if (!window.__veOriginalStyles) window.__veOriginalStyles = {};
          if (!(msg.property in window.__veOriginalStyles)) {
            window.__veOriginalStyles[msg.property] = selectedElement.style[msg.property] || "";
          }
          selectedElement.style[msg.property] = msg.value;
          updateSelectedOverlay();
        }
        break;
      case "visual-edit:apply-text":
        if (selectedElement && msg.text !== undefined) {
          if (!window.__veOriginalText) {
            var origText = "";
            for (var ti = 0; ti < selectedElement.childNodes.length; ti++) {
              if (selectedElement.childNodes[ti].nodeType === 3) {
                origText = selectedElement.childNodes[ti].textContent || "";
                break;
              }
            }
            window.__veOriginalText = origText;
            window.__veOriginalTextEl = selectedElement;
          }
          var found = false;
          for (var tn = 0; tn < selectedElement.childNodes.length; tn++) {
            if (selectedElement.childNodes[tn].nodeType === 3) {
              selectedElement.childNodes[tn].textContent = msg.text;
              found = true;
              break;
            }
          }
          if (!found) {
            selectedElement.textContent = msg.text;
          }
          updateSelectedOverlay();
        }
        break;
      case "visual-edit:revert-changes":
        if (selectedElement && window.__veOriginalStyles) {
          var props = Object.keys(window.__veOriginalStyles);
          for (var ri = 0; ri < props.length; ri++) {
            selectedElement.style[props[ri]] = window.__veOriginalStyles[props[ri]];
          }
        }
        if (window.__veOriginalTextEl && window.__veOriginalText !== undefined) {
          var revFound = false;
          for (var rn = 0; rn < window.__veOriginalTextEl.childNodes.length; rn++) {
            if (window.__veOriginalTextEl.childNodes[rn].nodeType === 3) {
              window.__veOriginalTextEl.childNodes[rn].textContent = window.__veOriginalText;
              revFound = true;
              break;
            }
          }
          if (!revFound) {
            window.__veOriginalTextEl.textContent = window.__veOriginalText;
          }
        }
        window.__veOriginalStyles = {};
        window.__veOriginalText = undefined;
        window.__veOriginalTextEl = undefined;
        if (selectedElement) updateSelectedOverlay();
        break;
      case "visual-edit:highlight-element":
        if (msg.selector) {
          try {
            var targetEl = document.querySelector(msg.selector);
            if (targetEl && !shouldIgnore(targetEl)) {
              selectedElement = targetEl;
              hoveredElement = null;
              hideOverlays();
              var hr = targetEl.getBoundingClientRect();
              positionOverlay(selectOverlay, hr);
              var hinfo = extractElementInfo(targetEl);
              positionTagLabel(hr, hinfo.tagName);
              window.parent.postMessage(
                { type: "visual-edit:element-selected", element: hinfo },
                "*",
              );
            }
          } catch (qe) {
            /* invalid selector */
          }
        }
        break;
    }
  });

  window.parent.postMessage({ type: "visual-edit:ready" }, "*");
  var readyInterval = setInterval(function () {
    window.parent.postMessage({ type: "visual-edit:ready" }, "*");
  }, 1000);
  window.addEventListener("message", function (e) {
    if (
      e.data &&
      e.data.type &&
      typeof e.data.type === "string" &&
      e.data.type.indexOf("visual-edit:") === 0
    ) {
      clearInterval(readyInterval);
    }
  });
})();
