/* PlateOverflow 1RM calculator. Runs only in the browser: nothing is sent or stored.
   Same math as the app (shared/.../domain/OneRmCalculator.kt, OneRmTable.kt):
   seven formulas, result rounded half-up to 0.01, median = 4th of 7 sorted,
   %1RM table 100…30 % step 5, reps by the inverse formulas. */
(function () {
  "use strict";
  var LANG = document.documentElement.lang === "uk" ? "uk" : "en";
  var T = {
    en: { kg: "kg", lb: "lb", approx: function (n) { return "≈ " + n + (n === 1 ? " rep" : " reps"); },
          over: "> 20 reps", none: "—", median: "Median", pct: function (p) { return p + "%"; },
          empty: "Enter the weight and reps of your set.",
          invalid: function (max) { return "Enter a weight from 0 to " + max + ", up to two decimal places."; },
          basisMedian: "The table is built from the median of seven formulas.",
          basisFormula: function (f) { return "The table is built from " + f + ". Tap “Median” to go back."; } },
    uk: { kg: "кг", lb: "lb", approx: function (n) { return "≈ " + n + " повт."; },
          over: "> 20 повт.", none: "—", median: "Медіана", pct: function (p) { return p + " %"; },
          empty: "Введіть вагу підходу й кількість повторень.",
          invalid: function (max) { return "Введіть вагу від 0 до " + max + ", до двох знаків після коми."; },
          basisMedian: "Таблицю побудовано від медіани семи формул.",
          basisFormula: function (f) { return "Таблицю побудовано за формулою " + f + ". «Медіана» — повернутися."; } }
  }[LANG];
  var NF = new Intl.NumberFormat(LANG === "uk" ? "uk-UA" : "en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var NF0 = new Intl.NumberFormat(LANG === "uk" ? "uk-UA" : "en-US", { maximumFractionDigits: 2 });
  var KG_PER_LB = 0.45359237;
  var MAX_KG = 900; // as in the app
  var MAX_H = { kg: 90000, lb: Math.floor(MAX_KG / KG_PER_LB * 100) };

  var FORMULAS = [
    { name: "Epley / Wendler", f: function (r) { return 1 + r / 30; },               inv: function (p) { return 30 * (100 / p - 1); } },
    { name: "Brzycki",         f: function (r) { return 36 / (37 - r); },             inv: function (p) { return 37 - 0.36 * p; } },
    { name: "Lombardi",        f: function (r) { return Math.pow(r, 0.10); },         inv: function (p) { return Math.pow(100 / p, 10); } },
    { name: "O'Conner",        f: function (r) { return 1 + 0.025 * r; },             inv: function (p) { return 40 * (100 / p - 1); } },
    { name: "Mayhew",          f: function (r) { return 100 / (52.2 + 41.9 * Math.exp(-0.055 * r)); },
                               inv: function (p) { return p > 52.2 ? -Math.log((p - 52.2) / 41.9) / 0.055 : null; } },
    { name: "Wathen",          f: function (r) { return 100 / (48.8 + 53.8 * Math.exp(-0.075 * r)); },
                               inv: function (p) { return p > 48.8 ? -Math.log((p - 48.8) / 53.8) / 0.075 : null; } },
    { name: "Lander",          f: function (r) { return 100 / (101.3 - 2.67123 * r); }, inv: function (p) { return (101.3 - p) / 2.67123; } }
  ];
  var PERCENTS = []; for (var p = 100; p >= 30; p -= 5) PERCENTS.push(p);

  function repsAt(formula, percent) {
    var r = formula.inv(percent);
    if (r === null || !isFinite(r)) return null;
    return Math.max(1, Math.floor(r + 1e-6));
  }
  function lowerMedian(a) { var s = a.slice().sort(function (x, y) { return x - y; }); return s[(s.length - 1) >> 1]; }
  /* "75", "75.5", "75,25", "102," -> hundredths (7525); anything else -> null */
  function parseH(s) {
    var m = /^\s*(\d{1,4})(?:[.,](\d{0,2}))?\s*$/.exec(s);
    if (!m) return null;
    return parseInt(m[1], 10) * 100 + (m[2] ? parseInt((m[2] + "00").slice(0, 2), 10) : 0);
  }
  function fmt(h) { return NF.format(h / 100); }
  /* half-up to hundredths, with the app's tolerance */
  function roundH(x) { return Math.floor(x * 100 + 0.5 + 1e-6); }

  var el = function (id) { return document.getElementById(id); };
  var weight = el("w"), repsIn = el("r"), out = el("out"), msg = el("msg");
  var basis = null; // null = median, else index in FORMULAS
  /* The weight is kept as an exact mass in kg, as in the app: switching kg / lb only converts
     what the field shows, so rounding doesn't build up when switching back and forth. */
  var massKg = null, bad = false, shownUnit = "kg";
  function readField() {
    var t = weight.value.trim();
    if (t === "") { massKg = null; bad = false; return; }
    var h = parseH(t);
    if (h === null) { massKg = null; bad = true; return; }
    massKg = shownUnit === "kg" ? h / 100 : h / 100 * KG_PER_LB;
    bad = massKg > MAX_KG + 1e-9;
  }
  function inUnit(kg, u) { return u === "kg" ? kg : kg / KG_PER_LB; }

  function unit() { return document.querySelector('input[name="u"]:checked').value; }
  function unitLabel() { return T[unit()]; }

  /* State lives in the address after "#" (never sent anywhere): it survives a reload and goes
     along with the language link, so switching language keeps the numbers. */
  var langLink = document.querySelector('.nav a[hreflang]');
  var langBase = langLink ? langLink.getAttribute("href").split("#")[0] : null;
  function saveState() {
    /* m = the exact mass in kg, so the numbers are the same after the move; w = raw text otherwise */
    var q = (massKg !== null && !bad ? "m=" + String(+massKg.toPrecision(12)) : "w=" + encodeURIComponent(weight.value.trim().replace(",", ".")))
      + "&u=" + unit() + "&r=" + (parseInt(repsIn.value, 10) || 1);
    if (basis !== null) q += "&b=" + basis;
    try { history.replaceState(null, "", "#" + q); } catch (e) { /* file:// in some browsers */ }
    if (langLink) langLink.setAttribute("href", langBase + "#" + q);
  }
  function loadState() {
    var h = location.hash.replace(/^#/, ""); if (!h) return false;
    var q = {}; h.split("&").forEach(function (kv) { var i = kv.indexOf("="); if (i > 0) q[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
    if (q.u === "kg" || q.u === "lb") document.querySelector('input[name="u"][value="' + q.u + '"]').checked = true;
    if (q.w !== undefined && /^\d{0,4}([.]\d{0,2})?$/.test(q.w)) weight.value = LANG === "uk" ? q.w.replace(".", ",") : q.w;
    var r = parseInt(q.r, 10); if (r >= 1 && r <= 20) repsIn.value = String(r);
    var b = parseInt(q.b, 10); if (b >= 0 && b < FORMULAS.length) basis = b;
    var m = parseFloat(q.m);
    if (q.m !== undefined && /^\d+(\.\d+)?(e-?\d+)?$/.test(q.m) && m > 0 && m <= MAX_KG + 1e-9) {
      massKg = m; bad = false;
      var v = String(Math.round(inUnit(m, unit()) * 100) / 100);
      weight.value = LANG === "uk" ? v.replace(".", ",") : v;
      return true;
    }
    return false;
  }
  function render() { draw(); saveState(); }
  function draw() {
    var reps = parseInt(repsIn.value, 10);
    var u = unit();
    el("high").hidden = !(reps >= 13);
    if (!bad && (massKg === null || massKg <= 0)) { out.hidden = true; msg.textContent = T.empty; return; }
    if (bad) { out.hidden = true; msg.textContent = T.invalid(NF0.format(MAX_H[u] / 100) + " " + unitLabel()); return; }
    var w = inUnit(massKg, u), H = roundH(w);
    msg.textContent = "";
    out.hidden = false;
    var est = FORMULAS.map(function (f) {
      return reps === 1 ? H : roundH(w * f.f(reps));
    });
    var median = lowerMedian(est);
    var base = basis === null ? median : est[basis];
    el("rm").textContent = fmt(base) + " " + unitLabel();
    el("rm-src").textContent = basis === null ? T.median : FORMULAS[basis].name;

    var list = el("formulas"); list.textContent = "";
    var all = [{ name: T.median, h: median, i: null }].concat(FORMULAS.map(function (f, i) { return { name: f.name, h: est[i], i: i }; }));
    all.forEach(function (x) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = x.i === null ? "fm median" : "fm";
      b.setAttribute("aria-pressed", String(x.i === basis));
      b.innerHTML = "<span></span><b></b>";
      b.firstChild.textContent = x.name;
      b.lastChild.textContent = fmt(x.h) + " " + unitLabel();
      b.addEventListener("click", function () { basis = x.i; render(); });
      list.appendChild(b);
    });
    el("basis").textContent = basis === null ? T.basisMedian : T.basisFormula(FORMULAS[basis].name);

    var tb = el("rows"); tb.textContent = "";
    PERCENTS.forEach(function (pc) {
      var rowH = Math.floor((base * pc + 50) / 100);
      var rr;
      if (basis !== null) {
        var n = repsAt(FORMULAS[basis], pc);
        rr = n === null ? T.none : n > 20 ? T.over : T.approx(n);
      } else {
        var counted = FORMULAS.map(function (f) { return repsAt(f, pc); }).filter(function (n) { return n !== null && n <= 20; });
        rr = counted.length ? T.approx(lowerMedian(counted)) : T.over;
      }
      var tr = document.createElement("tr");
      [T.pct(pc), fmt(rowH) + " " + unitLabel(), rr].forEach(function (t) {
        var td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
  }

  function step(d) {
    var v = parseInt(repsIn.value, 10) || 1;
    repsIn.value = String(Math.min(20, Math.max(1, v + d)));
    render();
  }
  el("minus").addEventListener("click", function () { step(-1); });
  el("plus").addEventListener("click", function () { step(1); });
  repsIn.addEventListener("input", function () {
    var v = parseInt(repsIn.value, 10);
    if (v > 20) repsIn.value = "20";
    render();
  });
  repsIn.addEventListener("blur", function () { step(0); });
  weight.addEventListener("input", function () { readField(); render(); });
  Array.prototype.forEach.call(document.querySelectorAll('input[name="u"]'), function (x) {
    x.addEventListener("change", function () {
      shownUnit = unit();
      if (massKg !== null && !bad) {
        var v = inUnit(massKg, shownUnit).toFixed(2);
        weight.value = LANG === "uk" ? v.replace(".", ",") : v;
      }
      render();
    });
  });
  var exact = loadState();
  shownUnit = unit();
  if (!exact) readField();
  document.getElementById("calc").hidden = false;
  render();
})();
