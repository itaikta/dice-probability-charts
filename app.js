(function () {
  "use strict";

  // ---------- Limits ----------
  var MAX_DICE = 500;
  var MAX_FACES = 10000;
  var MAX_RESULTS = 20001; // number of distinct totals we will plot

  // ---------- State ----------
  var series = []; // { slot, text, color, visible, dist: {min, probs[]} | null, el }
  var mode = "line";
  var hoverX = null;
  var draggedSeries = null;
  var editingSeries = null;

  var rowsEl = document.getElementById("rows");
  var colorDialog = document.getElementById("colorDialog");
  var colorDialogInput = document.getElementById("colorDialogInput");
  var colorPalette = document.getElementById("colorPalette");
  var canvas = document.getElementById("chart");
  var ctx = canvas.getContext("2d");
  var tooltip = document.getElementById("tooltip");
  var emptyEl = document.getElementById("empty");
  var wrap = document.getElementById("chartWrap");

  // ---------- Colours ----------
  var presetColours = [
    { name: "Blue", value: "#2563eb" },
    { name: "Red", value: "#dc2626" },
    { name: "Green", value: "#16a34a" },
    { name: "Purple", value: "#9333ea" },
    { name: "Orange", value: "#ea580c" },
    { name: "Teal", value: "#0891b2" },
    { name: "Gold", value: "#a16207" },
    { name: "Pink", value: "#db2777" }
  ];
  presetColours.forEach(function (colour) {
    var button = document.createElement("button");
    button.type = "button";
    button.className = "palette-color";
    button.dataset.color = colour.value;
    button.style.setProperty("--swatch", colour.value);
    button.setAttribute("aria-label", "Choose " + colour.name);
    button.setAttribute("title", colour.name);
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", function () {
      if (!editingSeries) return;
      setSeriesColour(editingSeries, colour.value);
      colorDialog.close();
    });
    colorPalette.appendChild(button);
  });
  colorDialogInput.addEventListener("input", function (e) {
    if (editingSeries) setSeriesColour(editingSeries, e.target.value);
  });
  colorDialog.addEventListener("close", function () { editingSeries = null; });
  // Golden-angle hue spacing gives well-separated colours for any count.
  function hueFor(slot) { return (215 + slot * 137.508) % 360; }
  function colourFor(slot, alpha) {
    var dark = document.documentElement.dataset.theme === "dark";
    var h = hueFor(slot);
    // Yellows/greens look washed out at the same lightness, so darken them a little in light mode
    var yellowish = h > 40 && h < 170;
    var l = dark ? 62 : (yellowish ? 38 : 48);
    var s = dark ? 80 : 75;
    return alpha == null ? "hsl(" + h + "," + s + "%," + l + "%)"
                         : "hsla(" + h + "," + s + "%," + l + "%," + alpha + ")";
  }
  function defaultColourHex(slot) {
    var dark = document.documentElement.dataset.theme === "dark";
    var h = hueFor(slot) / 60;
    var yellowish = hueFor(slot) > 40 && hueFor(slot) < 170;
    var s = dark ? 0.8 : 0.75, l = dark ? 0.62 : (yellowish ? 0.38 : 0.48);
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs(h % 2 - 1));
    var m = l - c / 2;
    var rgb = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] :
              h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
    return "#" + rgb.map(function (v) {
      return ("0" + Math.round((v + m) * 255).toString(16)).slice(-2);
    }).join("");
  }
  function colourForSeries(s, alpha) {
    if (!s.color) return colourFor(s.slot, alpha);
    if (alpha == null) return s.color;
    var value = parseInt(s.color.slice(1), 16);
    return "rgba(" + (value >> 16) + "," + ((value >> 8) & 255) + "," + (value & 255) + "," + alpha + ")";
  }
  function nextFreeSlot() {
    var used = series.map(function (s) { return s.slot; });
    var i = 0;
    while (used.indexOf(i) !== -1) i++;
    return i;
  }

  // ---------- Maths ----------
  function parse(text) {
    var source = String(text == null ? "" : text);
    var tokens = [];
    var i = 0;
    while (i < source.length) {
      var ch = source.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }
      if (/\d/.test(ch)) {
        var start = i;
        while (i < source.length && /\d/.test(source.charAt(i))) i++;
        tokens.push({ type: "number", value: parseInt(source.slice(start, i), 10) });
        continue;
      }
      if (ch === "d" || ch === "D") { tokens.push({ type: "d" }); i++; continue; }
      if ("+-*/()".indexOf(ch) !== -1) { tokens.push({ type: ch }); i++; continue; }
      return { error: "Unexpected character: " + ch };
    }
    tokens.push({ type: "eof" });

    var pos = 0;
    var diceCount = 0;
    var diceUsed = []; // [{ faces, count }] in order of first appearance, for the row icons
    function peek() { return tokens[pos]; }
    function consume(type) { if (peek().type === type) { pos++; return true; } return false; }
    function degenerate(value) {
      var probs = [1];
      var mean = value;
      var sd = 0;
      return { min: value, max: value, probs: probs, atLeast: [1], mean: mean, sd: sd, label: String(value), diceCount: 0 };
    }
    function diceDistribution(x, y) {
      if (x < 1) return { error: "Need at least 1 die" };
      if (y < 1) return { error: "Dice need at least 1 face" };
      if (x > MAX_DICE) return { error: "Maximum " + MAX_DICE + " dice" };
      if (y > MAX_FACES) return { error: "Maximum " + MAX_FACES + " faces" };
      diceCount += x;
      if (diceCount > MAX_DICE) return { error: "Maximum " + MAX_DICE + " dice" };
      recordDice(diceUsed, x, y);
      // Copy so the cached distribution is never modified
      var d = Object.assign({}, distribution(x, y));
      d.label = (x === 1 ? "" : x) + "d" + y;
      d.diceCount = x;
      return d;
    }
    function add(a, b) {
      var min = a.min + b.min, max = a.max + b.max;
      var probs = new Array(max - min + 1);
      for (var k = 0; k < probs.length; k++) probs[k] = 0;
      for (var ai = 0; ai < a.probs.length; ai++) {
        for (var bi = 0; bi < b.probs.length; bi++) {
          probs[(a.min + ai) + (b.min + bi) - min] += a.probs[ai] * b.probs[bi];
        }
      }
      return fromProbs(min, probs, a.label + "+" + b.label);
    }
    function subtract(a, b) {
      var min = a.min - b.max, max = a.max - b.min;
      var probs = new Array(max - min + 1);
      for (var k = 0; k < probs.length; k++) probs[k] = 0;
      for (var ai = 0; ai < a.probs.length; ai++) {
        for (var bi = 0; bi < b.probs.length; bi++) {
          probs[(a.min + ai) - (b.min + bi) - min] += a.probs[ai] * b.probs[bi];
        }
      }
      return fromProbs(min, probs, a.label + "-" + b.label);
    }
    function multiply(a, b) {
      var hasProbs = a.probs.length > 1 && b.probs.length > 1;
      var min = Infinity, max = -Infinity;
      var pairs = {};
      for (var ai = 0; ai < a.probs.length; ai++) {
        for (var bi = 0; bi < b.probs.length; bi++) {
          var value = (a.min + ai) * (b.min + bi);
          min = Math.min(min, value); max = Math.max(max, value);
          pairs[value] = (pairs[value] || 0) + a.probs[ai] * b.probs[bi];
        }
      }
      var probs = new Array(max - min + 1);
      for (var k = 0; k < probs.length; k++) probs[k] = pairs[min + k] || 0;
      return fromProbs(min, probs, a.label + "*" + b.label);
    }
    function divideByConstant(a, divisor) {
      var min = Math.floor(a.min / divisor), max = Math.floor(a.max / divisor);
      var probs = new Array(max - min + 1);
      for (var k = 0; k < probs.length; k++) probs[k] = 0;
      for (var i = 0; i < a.probs.length; i++) {
        var value = Math.floor((a.min + i) / divisor);
        probs[value - min] += a.probs[i];
      }
      return fromProbs(min, probs, a.label + "/" + divisor);
    }
    function fromProbs(min, probs, label) {
      if (probs.length > MAX_RESULTS) return { error: "Too many possible results to chart" };
      var atLeast = new Array(probs.length);
      var acc = 0;
      for (var j = probs.length - 1; j >= 0; j--) { acc += probs[j]; atLeast[j] = Math.min(acc, 1); }
      var mean = 0;
      for (var i = 0; i < probs.length; i++) mean += (min + i) * probs[i];
      var variance = 0;
      for (var k = 0; k < probs.length; k++) {
        var delta = min + k - mean;
        variance += delta * delta * probs[k];
      }
      return { min: min, max: min + probs.length - 1, probs: probs, atLeast: atLeast,
               mean: mean, sd: Math.sqrt(variance), label: label, diceCount: 0 };
    }
    function asConstant(d) {
      if (d.probs.length !== 1) return null;
      return d.min;
    }

    function parsePrimary() {
      var token = peek();
      if (token.type === "number") {
        pos++;
        if (peek().type === "d") {
          pos++;
          if (peek().type !== "number") return { error: "A die needs a face count, e.g. d6" };
          var y = peek().value; pos++;
          var rd = diceDistribution(token.value, y);
          return rd && rd.error ? rd : rd;
        }
        return degenerate(token.value);
      }
      if (token.type === "d") {
        pos++;
        if (peek().type !== "number") return { error: "Use XdY notation, e.g. 2d6 or d20" };
        var faces = peek().value; pos++;
        var dd = diceDistribution(1, faces);
        return dd && dd.error ? dd : dd;
      }
      if (token.type === "(") {
        pos++;
        var inner = parseExpression();
        if (inner.error) return inner;
        if (!consume(")")) return { error: "Missing closing parenthesis" };
        inner.label = "(" + inner.label + ")";
        return inner;
      }
      return { error: "Expected a number or dice expression" };
    }
    function parseUnary() {
      if (consume("+")) return parseUnary();
      if (consume("-")) {
        var u = parseUnary();
        if (u.error) return u;
        return multiply(u, degenerate(-1));
      }
      return parsePrimary();
    }
    function parseTerm() {
      var left = parseUnary();
      if (left.error) return left;
      while (peek().type === "*" || peek().type === "/") {
        var op = peek().type; pos++;
        var right = parseUnary();
        if (right.error) return right;
        if (op === "*") left = multiply(left, right);
        else {
          var divisor = asConstant(right);
          if (divisor == null) return { error: "Can only divide by a whole number" };
          if (divisor === 0) return { error: "Cannot divide by zero" };
          if (divisor < 0) return { error: "Divisor must be positive" };
          left = divideByConstant(left, divisor);
        }
        if (left.error) return left;
      }
      return left;
    }
    function parseExpression() {
      var left = parseTerm();
      if (left.error) return left;
      while (peek().type === "+" || peek().type === "-") {
        var op = peek().type; pos++;
        var right = parseTerm();
        if (right.error) return right;
        left = op === "+" ? add(left, right) : subtract(left, right);
        if (left.error) return left;
      }
      return left;
    }

    var result = parseExpression();
    if (result.error) return result;
    if (peek().type !== "eof") return { error: "Unexpected text: " + peek().type };
    result = Object.assign({}, result);
    result.dice = diceUsed;
    result.expression = source.replace(/\s+/g, "");
    return result;
  }

  // Counts every physical die rolled, so "3d6-d6" needs four d6s
  function recordDice(list, count, faces) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].faces === faces) { list[i].count += count; return; }
    }
    list.push({ faces: faces, count: count });
  }

  // Exact distribution of the sum of x dice with faces 1..y.
  // Repeated convolution with a uniform kernel, done in O(n) per die using a sliding window.
  var cache = {};
  function distribution(x, y) {
    var key = x + "d" + y;
    if (cache[key]) return cache[key];
    var p = [1]; // distribution of sum of 0 dice (offset 0)
    for (var k = 0; k < x; k++) {
      var n = p.length + y - 1;
      var q = new Float64Array(n);
      var win = 0;
      for (var i = 0; i < n; i++) {
        if (i < p.length) win += p[i];
        if (i - y >= 0) win -= p[i - y];
        q[i] = (win < 0 ? 0 : win) / y;
      }
      p = q;
    }
    var mean = x * (y + 1) / 2;
    var sd = Math.sqrt(x * (y * y - 1) / 12);
    var probs = Array.prototype.slice.call(p);
    // cumulative "at least" values for the tooltip
    var atLeast = new Array(probs.length);
    var acc = 0;
    for (var j = probs.length - 1; j >= 0; j--) { acc += probs[j]; atLeast[j] = Math.min(acc, 1); }
    var d = { x: x, y: y, min: x, max: x * y, probs: probs, atLeast: atLeast, mean: mean, sd: sd };
    cache[key] = d;
    return d;
  }

  function fmtPct(p) {
    var v = p * 100;
    if (v === 0) return "0%";
    if (v >= 10) return v.toFixed(2) + "%";
    if (v >= 0.01) return v.toFixed(3) + "%";
    return v.toExponential(2) + "%";
  }
  function fmtNum(n) { return Math.round(n * 100) / 100 + ""; }

  // ---------- Dice icons ----------
  // Outline shapes on a 32x32 grid. Standard polyhedral dice get their usual
  // silhouettes; any other face count is drawn as a circle with its number.
  var DIE_SHAPES = {
    4:  { shape: '<polygon points="16,3 29.5,27.5 2.5,27.5"/>', textY: 22 },
    6:  { shape: '<rect x="4" y="4" width="24" height="24" rx="4"/>', textY: 16 },
    8:  { shape: '<polygon points="16,2 30,16 16,30 2,16"/>', textY: 16 },
    10: { shape: '<polygon points="16,2 29.5,13.5 16,30 2.5,13.5"/>' +
                 '<polyline class="die-facet" points="2.5,13.5 16,19.5 29.5,13.5"/>' +
                 '<line class="die-facet" x1="16" y1="19.5" x2="16" y2="30"/>', textY: 12.5 },
    12: { shape: '<polygon points="16,2.5 29.5,12.3 24.3,28.5 7.7,28.5 2.5,12.3"/>', textY: 17 },
    20: { shape: '<polygon points="16,2 28.5,9 28.5,23 16,30 3.5,23 3.5,9"/>' +
                 '<polygon class="die-facet" points="16,7.5 25,22.5 7,22.5"/>', textY: 17.5 },
    100: { shape: '<polygon points="16,2 29.5,13.5 16,30 2.5,13.5"/>' +
                  '<polyline class="die-facet" points="2.5,13.5 16,19.5 29.5,13.5"/>' +
                  '<line class="die-facet" x1="16" y1="19.5" x2="16" y2="30"/>', textY: 12.5 }
  };
  var GENERIC_SHAPE = { shape: '<circle cx="16" cy="16" r="13.5"/>', textY: 16 };

  function dieSvg(faces) {
    var def = DIE_SHAPES[faces] || GENERIC_SHAPE;
    var digits = String(faces).length;
    var size = digits <= 2 ? 10.5 : digits === 3 ? 8 : digits === 4 ? 6.5 : 5.5;
    // Shrink a little where the shape is narrow around the number
    if ((faces === 10 || faces === 100) && digits >= 2) size -= 1.5;
    if (faces === 4 && digits >= 2) size -= 1;
    return '<svg class="die-svg" viewBox="0 0 32 32" aria-hidden="true" focusable="false">' +
      '<g class="die-shape">' + def.shape + '</g>' +
      '<text class="die-label" x="16" y="' + def.textY + '" font-size="' + size + '">' + faces + '</text>' +
      '</svg>';
  }

  function renderDiceIcons(s) {
    var box = s.el.querySelector(".dice-icons");
    var dice = s.dist && s.dist.dice ? s.dist.dice : [];
    var key = dice.map(function (d) { return d.count + "d" + d.faces; }).join(",");
    if (box.dataset.key === key) return; // nothing changed, avoid rebuilding while typing
    box.dataset.key = key;
    box.innerHTML = dice.map(function (d) {
      var name = d.count + " × d" + d.faces;
      return '<span class="die" title="' + name + '">' + dieSvg(d.faces) +
        (d.count > 1 ? '<span class="die-count">×' + d.count + '</span>' : '') +
        '</span>';
    }).join("");
    box.hidden = dice.length === 0;
    if (dice.length) {
      box.setAttribute("aria-label", "Dice to roll: " + dice.map(function (d) {
        return d.count + " d" + d.faces;
      }).join(", "));
    } else {
      box.removeAttribute("aria-label");
    }
  }

  // ---------- Rows ----------
  function addRow(text, focus) {
    var s = { slot: nextFreeSlot(), text: text || "", color: null, visible: true, dist: null };
    var row = document.createElement("div");
    row.className = "row";
    row.innerHTML =
      '<button type="button" class="swatch" aria-label="Choose line colour" title="Choose line colour"></button>' +
      '<input type="text" spellcheck="false" autocomplete="off" placeholder="e.g. 2d6" aria-label="Dice expression">' +
      '<span class="dice-icons" role="img" hidden></span>' +
      '<span class="row-actions">' +
      '<button type="button" class="icon-btn reorder" draggable="true" title="Drag to reorder; use arrow keys to move" aria-label="Reorder dice set">⠿</button>' +
      '<button type="button" class="icon-btn visibility" aria-pressed="true">Hide</button>' +
      '<button type="button" class="icon-btn remove" title="Remove" aria-label="Remove">&times;</button>' +
      '</span>' +
      '<div class="info"></div>';
    var input = row.querySelector('input[type="text"]');
    input.value = s.text;
    input.addEventListener("input", function () { s.text = input.value; update(s); render(); saveHash(); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); addRow(suggestNext(), true); }
    });
    row.querySelector(".swatch").addEventListener("click", function () {
      editingSeries = s;
      colorDialogInput.value = s.color || defaultColourHex(s.slot);
      updatePaletteSelection(s.color);
      colorDialog.showModal();
    });
    row.querySelector(".visibility").addEventListener("click", function (e) {
      s.visible = !s.visible;
      e.currentTarget.textContent = s.visible ? "Hide" : "Show";
      e.currentTarget.setAttribute("aria-label", s.visible ? "Hide this dice set" : "Show this dice set");
      e.currentTarget.setAttribute("aria-pressed", s.visible ? "true" : "false");
      row.classList.toggle("hidden", !s.visible);
      render();
      saveHash();
    });
    row.querySelector(".reorder").addEventListener("keydown", function (e) {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      moveRow(s, series.indexOf(s) + (e.key === "ArrowUp" ? -1 : 1));
    });
    row.addEventListener("dragover", function (e) {
      if (!draggedSeries || draggedSeries === s) return;
      e.preventDefault();
      row.classList.add("drag-over");
    });
    row.addEventListener("dragleave", function () { row.classList.remove("drag-over"); });
    row.addEventListener("drop", function (e) {
      if (!draggedSeries || draggedSeries === s) return;
      e.preventDefault();
      var index = series.indexOf(s);
      if (e.clientY > row.getBoundingClientRect().top + row.offsetHeight / 2) index++;
      if (series.indexOf(draggedSeries) < index) index--;
      moveRow(draggedSeries, index);
      row.classList.remove("drag-over");
    });
    row.addEventListener("dragend", function () {
      draggedSeries = null;
      series.forEach(function (item) { item.el.classList.remove("drag-over"); });
    });
    row.addEventListener("dragstart", function (e) {
      if (!e.target.closest(".reorder")) { e.preventDefault(); return; }
      draggedSeries = s;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", String(series.indexOf(s)));
    });
    row.querySelector(".remove").addEventListener("click", function () {
      series.splice(series.indexOf(s), 1);
      row.remove();
      if (series.length === 0) addRow("", true);
      render(); saveHash(); updateRemoveButtons();
    });
    s.el = row;
    series.push(s);
    rowsEl.appendChild(row);
    paintRow(s);
    update(s);
    updateRemoveButtons();
    if (focus) { input.focus(); input.select(); }
    render(); saveHash();
  }

  function moveRow(s, index) {
    var oldIndex = series.indexOf(s);
    if (oldIndex < 0) return;
    index = Math.max(0, Math.min(index, series.length - 1));
    if (oldIndex === index) return;
    series.splice(oldIndex, 1);
    series.splice(index, 0, s);
    series.forEach(function (item) { rowsEl.appendChild(item.el); });
    render();
    saveHash();
  }

  function updateRemoveButtons() {
    // Hide the remove button when only one empty row is left
    series.forEach(function (s) {
      s.el.querySelector(".remove").style.visibility = (series.length === 1 && !s.text) ? "hidden" : "visible";
    });
  }

  function suggestNext() {
    // Suggest one more die than the last simple entry, e.g. 2d6 -> 3d6
    for (var i = series.length - 1; i >= 0; i--) {
      var d = series[i].dist;
      if (d) {
        var text = series[i].text.replace(/\s+/g, "");
        var simple = /^(\d*)d(\d+)$/i.exec(text);
        if (simple) {
          var count = simple[1] === "" ? 1 : parseInt(simple[1], 10);
          var guess = (count + 1) + "d" + simple[2];
          if (!parse(guess).error) return guess;
        }
      }
    }
    return "1d20";
  }

  function paintRow(s) {
    s.el.style.setProperty("--c", colourForSeries(s));
    if (editingSeries === s) {
      colorDialogInput.value = s.color || defaultColourHex(s.slot);
      updatePaletteSelection(s.color);
    }
  }

  function updatePaletteSelection(color) {
    colorPalette.querySelectorAll(".palette-color").forEach(function (button) {
      button.setAttribute("aria-pressed", button.dataset.color === color ? "true" : "false");
    });
  }

  function setSeriesColour(s, color) {
    s.color = color;
    paintRow(s);
    render();
    saveHash();
  }

  function update(s) {
    var info = s.el.querySelector(".info");
    if (!s.text.trim()) {
      s.dist = null; s.el.classList.remove("invalid"); info.textContent = "";
      renderDiceIcons(s);
      updateRemoveButtons();
      return;
    }
    var r = parse(s.text);
    if (r.error) {
      s.dist = null; s.el.classList.add("invalid"); info.textContent = r.error;
    } else {
      s.dist = r;
      s.el.classList.remove("invalid");
      info.textContent = "Range " + s.dist.min + "–" + s.dist.max +
                         " · mean " + fmtNum(s.dist.mean) + " · SD " + fmtNum(s.dist.sd);
    }
    renderDiceIcons(s);
    updateRemoveButtons();
  }

  document.getElementById("add").addEventListener("click", function () { addRow(suggestNext(), true); });

  // ---------- URL hash (shareable state) ----------
  function saveHash() {
    var parts = series.map(function (s) { return s.text.replace(/\s+/g, ""); }).filter(Boolean);
    var h = parts.length ? "#" + parts.join(",") : " ";
    if (history.replaceState) history.replaceState(null, "", h === " " ? location.pathname + location.search : h);
  }
  function loadHash() {
    var h = decodeURIComponent(location.hash.replace(/^#/, ""));
    return h ? h.split(",").filter(Boolean).slice(0, 30) : null;
  }

  // ---------- Chart ----------
  var layout = null;

  function niceStep(range, targetTicks) {
    var raw = range / targetTicks;
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var norm = raw / mag;
    var step = norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10;
    return step * mag;
  }

  function cssVar(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }

  function render() {
    var dpr = window.devicePixelRatio || 1;
    var W = wrap.clientWidth, H = wrap.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    var active = series.filter(function (s) { return s.visible && s.dist; });
    emptyEl.style.display = active.length ? "none" : "flex";
    if (!active.length) { layout = null; hideTooltip(); return; }

    var colText = cssVar("--muted"), colGrid = cssVar("--grid"), colAxis = cssVar("--axis");
    var font = "12px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
    ctx.font = font;

    // Data extents
    var xMin = Infinity, xMax = -Infinity, pMax = 0;
    active.forEach(function (s) {
      var d = s.dist;
      xMin = Math.min(xMin, d.min); xMax = Math.max(xMax, d.max);
      for (var i = 0; i < d.probs.length; i++) if (d.probs[i] > pMax) pMax = d.probs[i];
    });
    var yTop = pMax * 100 * 1.08;
    var yStep = niceStep(yTop, 6);
    yTop = Math.ceil(yTop / yStep) * yStep;
    var yDecimals = Math.max(0, -Math.floor(Math.log10(yStep) + 1e-9));

    // Margins (left depends on label width)
    var maxLabel = (yTop).toFixed(yDecimals) + "%";
    var mL = Math.ceil(ctx.measureText(maxLabel).width) + 22;
    var mR = 16, mT = 14, mB = 52;
    var plotW = Math.max(10, W - mL - mR), plotH = Math.max(10, H - mT - mB);

    var count = xMax - xMin + 1;
    var slotW = plotW / count;
    function xPos(v) { return mL + (v - xMin + 0.5) * slotW; }
    function yPos(pct) { return mT + plotH - (pct / yTop) * plotH; }

    // Y grid + labels
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (var t = 0; t <= yTop + 1e-9; t += yStep) {
      var yy = Math.round(yPos(t)) + 0.5;
      ctx.strokeStyle = colGrid; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(mL, yy); ctx.lineTo(mL + plotW, yy); ctx.stroke();
      ctx.fillStyle = colText;
      ctx.fillText(t.toFixed(yDecimals) + "%", mL - 8, yy);
    }

    // X ticks: choose a step so labels don't collide
    var labelW = ctx.measureText(String(xMax)).width + 10;
    var xStep = 1;
    var candidates = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];
    for (var c = 0; c < candidates.length; c++) {
      xStep = candidates[c];
      if (slotW * xStep >= labelW) break;
    }
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    var firstTick = Math.ceil(xMin / xStep) * xStep;
    if (xStep === 1) firstTick = xMin;
    for (var v = firstTick; v <= xMax; v += xStep) {
      var xx = xPos(v);
      ctx.strokeStyle = colAxis;
      ctx.beginPath(); ctx.moveTo(Math.round(xx) + 0.5, mT + plotH); ctx.lineTo(Math.round(xx) + 0.5, mT + plotH + 5); ctx.stroke();
      ctx.fillStyle = colText;
      ctx.fillText(String(v), xx, mT + plotH + 8);
    }

    // Axis titles
    ctx.fillStyle = colText;
    ctx.textAlign = "center"; ctx.textBaseline = "bottom";
    ctx.fillText("Result", mL + plotW / 2, H - 4);
    ctx.save();
    ctx.translate(12, mT + plotH / 2); ctx.rotate(-Math.PI / 2);
    ctx.textBaseline = "top";
    ctx.fillText("Probability (%)", 0, -10);
    ctx.restore();

    // Hover guide
    if (hoverX != null && hoverX >= xMin && hoverX <= xMax) {
      ctx.fillStyle = colGrid;
      ctx.fillRect(mL + (hoverX - xMin) * slotW, mT, slotW, plotH);
    }

    // Series
    ctx.save();
    ctx.beginPath(); ctx.rect(mL, mT - 2, plotW, plotH + 2); ctx.clip();
    if (mode === "bar") {
      var groupW = slotW * 0.84;
      var bw = groupW / active.length;
      active.forEach(function (s, idx) {
        var d = s.dist;
        ctx.fillStyle = colourForSeries(s, active.length > 1 ? 0.85 : 0.9);
        for (var i = 0; i < d.probs.length; i++) {
          var val = d.min + i;
          var x0 = mL + (val - xMin) * slotW + (slotW - groupW) / 2 + idx * bw;
          var y0 = yPos(d.probs[i] * 100);
          var h = mT + plotH - y0;
          if (h > 0) ctx.fillRect(x0, y0, Math.max(bw - (bw > 4 ? 1 : 0), 0.6), h);
        }
      });
    } else {
      active.forEach(function (s) {
        var d = s.dist;
        // filled area
        ctx.beginPath();
        ctx.moveTo(xPos(d.min), yPos(0));
        for (var i = 0; i < d.probs.length; i++) ctx.lineTo(xPos(d.min + i), yPos(d.probs[i] * 100));
        ctx.lineTo(xPos(d.max), yPos(0));
        ctx.closePath();
        ctx.fillStyle = colourForSeries(s, 0.12);
        ctx.fill();
        // line
        ctx.beginPath();
        for (var j = 0; j < d.probs.length; j++) {
          var px = xPos(d.min + j), py = yPos(d.probs[j] * 100);
          if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = colourForSeries(s);
        ctx.lineWidth = 2.25; ctx.lineJoin = "round";
        ctx.stroke();
        // points when there is room
        if (slotW >= 9) {
          ctx.fillStyle = colourForSeries(s);
          var r = Math.min(3.5, slotW / 5);
          for (var k = 0; k < d.probs.length; k++) {
            ctx.beginPath(); ctx.arc(xPos(d.min + k), yPos(d.probs[k] * 100), r, 0, Math.PI * 2); ctx.fill();
          }
        }
        // highlight hovered point
        if (hoverX != null && hoverX >= d.min && hoverX <= d.max) {
          var hp = d.probs[hoverX - d.min];
          ctx.beginPath(); ctx.arc(xPos(hoverX), yPos(hp * 100), 5, 0, Math.PI * 2);
          ctx.fillStyle = cssVar("--panel"); ctx.fill();
          ctx.lineWidth = 2.5; ctx.strokeStyle = colourForSeries(s); ctx.stroke();
        }
      });
    }
    ctx.restore();

    // Axis line
    ctx.strokeStyle = colAxis; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(mL, Math.round(mT + plotH) + 0.5); ctx.lineTo(mL + plotW, Math.round(mT + plotH) + 0.5); ctx.stroke();

    layout = { mL: mL, mT: mT, plotW: plotW, plotH: plotH, xMin: xMin, xMax: xMax, slotW: slotW, active: active };
    if (hoverX != null) showTooltip();
  }

  // ---------- Tooltip ----------
  var lastMouse = { x: 0, y: 0 };
  function hideTooltip() { tooltip.style.opacity = 0; }

  function showTooltip() {
    if (!layout || hoverX == null) return hideTooltip();
    var html = '<div class="t-head">Result: ' + hoverX + '</div>';
    var any = false;
    layout.active.forEach(function (s) {
      var d = s.dist;
      if (hoverX < d.min || hoverX > d.max) return;
      any = true;
      var i = hoverX - d.min;
      html += '<div class="t-row"><span class="dot" style="background:' + colourForSeries(s) + '"></span>' +
              d.label +
              '<span class="t-val">' + fmtPct(d.probs[i]) +
              '<span class="t-sub">(≥ ' + fmtPct(d.atLeast[i]) + ')</span></span></div>';
    });
    if (!any) html += '<div style="color:var(--muted)">Not possible for any set shown</div>';
    tooltip.innerHTML = html;
    tooltip.style.opacity = 1;
    var tw = tooltip.offsetWidth, th = tooltip.offsetHeight;
    var left = lastMouse.x + 14, top = lastMouse.y - th - 10;
    if (left + tw > wrap.clientWidth) left = lastMouse.x - tw - 14;
    if (left < 0) left = 0;
    if (top < 0) top = lastMouse.y + 16;
    tooltip.style.left = left + "px"; tooltip.style.top = top + "px";
  }

  function onPointer(e) {
    var rect = canvas.getBoundingClientRect();
    var mx = e.clientX - rect.left, my = e.clientY - rect.top;
    lastMouse = { x: mx, y: my };
    var newX = null;
    if (layout && mx >= layout.mL && mx <= layout.mL + layout.plotW && my >= layout.mT - 10 && my <= layout.mT + layout.plotH + 30) {
      newX = layout.xMin + Math.floor((mx - layout.mL) / layout.slotW);
      if (newX > layout.xMax) newX = layout.xMax;
    }
    if (newX !== hoverX) { hoverX = newX; render(); }
    if (hoverX == null) hideTooltip(); else showTooltip();
  }
  canvas.addEventListener("pointermove", onPointer);
  canvas.addEventListener("pointerdown", onPointer);
  canvas.addEventListener("pointerleave", function () { hoverX = null; hideTooltip(); render(); });

  // ---------- Chart mode ----------
  document.querySelectorAll(".seg button").forEach(function (b) {
    b.addEventListener("click", function () {
      mode = b.dataset.mode;
      document.querySelectorAll(".seg button").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      try { localStorage.setItem("chartMode", mode); } catch (e) {}
      render();
    });
  });
  try {
    var savedMode = localStorage.getItem("chartMode");
    if (savedMode === "bar" || savedMode === "line") {
      mode = savedMode;
      document.querySelectorAll(".seg button").forEach(function (o) { o.setAttribute("aria-pressed", o.dataset.mode === mode ? "true" : "false"); });
    }
  } catch (e) {}

  // ---------- Theme ----------
  var themeBtn = document.getElementById("themeToggle");
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function applyTheme(t) {
    document.documentElement.dataset.theme = t;
    themeBtn.innerHTML = t === "dark" ? "<span aria-hidden='true'>☀️</span> Light mode" : "<span aria-hidden='true'>🌙</span> Dark mode";
    series.forEach(paintRow);
    render();
  }
  themeBtn.addEventListener("click", function () {
    var t = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", t); } catch (e) {}
    applyTheme(t);
  });
  // Follow system changes unless the user has chosen a theme explicitly
  if (mq) {
    var onSys = function (e) {
      var saved = null;
      try { saved = localStorage.getItem("theme"); } catch (err) {}
      if (!saved) applyTheme(e.matches ? "dark" : "light");
    };
    if (mq.addEventListener) mq.addEventListener("change", onSys); else if (mq.addListener) mq.addListener(onSys);
  }

  // ---------- Init ----------
  var initial = loadHash() || ["2d6"];
  initial.forEach(function (t) { addRow(t, false); });
  applyTheme(document.documentElement.dataset.theme);

  if (window.ResizeObserver) new ResizeObserver(function () { render(); }).observe(wrap);
  else window.addEventListener("resize", render);
})();
