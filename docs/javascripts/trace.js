/* Step-through code traces (hooks/traces.py records the steps at build time;
   styles: viz.css, ".trace"). Two modes:

   walk      Back / Next through the run. The current line is highlighted, the
             variables panel keeps each variable's earlier values crossed out,
             the way a trace is written on paper, and a sentence says what the
             line just did.
   practice  The same run, but before each new value is shown the reader types
             it (or answers whether a condition is true). Two misses unlock
             "Show answer".

   Data on each .trace element (data-trace, JSON):
     { mode, title, watch?, array?, pointers?, range?,
       versions: [{ code: [line, ...], call, out: [text, ...], steps: [...] }] }
   A step: { k: "line" | "call" | "ret", l: line number,
             fr: [[label, {name: value}], ...]   the call stack AFTER the step, outermost first
             o: how many outputs exist after the step,
             c?: condition result, t?: "if" | "while", end?: a for loop ran out,
             ret?: value returned, who?: label of the call that returned } */
(function () {
  "use strict";
  var seq = 0;

  function h(tag, attrs, parent, text) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (text !== undefined) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function fmt(v) {
    if (v === null || v === undefined) return "None";
    if (v === true) return "True";
    if (v === false) return "False";
    if (typeof v === "string") return '"' + v + '"';
    if (Array.isArray(v)) return "[" + v.map(fmt).join(", ") + "]";
    if (v.__dict__) return "{" + v.__dict__.map(function (p) { return fmt(p[0]) + ": " + fmt(p[1]); }).join(", ") + "}";
    if (v.__set__) return "{" + v.__set__.map(fmt).join(", ") + "}";
    if (v.__repr__) return v.__repr__;
    return String(v);
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function tokens(s) { return s.split(/[\s,\[\]()]+/).filter(Boolean).map(function (t) { return t.replace(/^["']|["']$/g, "").toLowerCase(); }); }
  function matches(input, value) {
    var s = input.trim();
    if (!s) return false;
    if (Array.isArray(value)) {
      var got = tokens(s), want = tokens(fmt(value));
      return got.length === want.length && got.every(function (t, i) { return t === want[i]; });
    }
    if (typeof value === "number") return /^-?\d+(\.\d+)?$/.test(s.replace("−", "-")) && parseFloat(s.replace("−", "-")) === value;
    if (typeof value === "boolean") return (value ? /^(true|t|yes|y)$/i : /^(false|f|no|n)$/i).test(s);
    if (value === null) return /^(none|null|nothing)$/i.test(s);
    return tokens(s).join(" ") === tokens(fmt(value)).join(" ");
  }
  // The condition's text, from the line as shown: "while k <= 7" -> "k <= 7".
  function condText(line) {
    return line.trim().replace(/^(while|else if|elif|if)\s+/, "").replace(/:\s*$/, "");
  }

  function build(root) {
    var data;
    try { data = JSON.parse(root.getAttribute("data-trace")); } catch (e) { return; }
    var practice = data.mode === "practice";
    var id = "trace" + (++seq);
    var v = 0, i = -1, revealed = true, misses = 0, firstTry = 0, asked = 0, missedThis = false;
    var ver, steps, deep;

    root.textContent = "";
    root.classList.add("trace-ready");
    root.setAttribute("role", "group");
    root.setAttribute("aria-labelledby", id + "-t");
    var head = h("div", { class: "trace-head" }, root);
    h("span", { class: "trace-kind" }, head, practice ? "Trace it yourself" : "Walkthrough");
    h("strong", { class: "trace-title", id: id + "-t" }, head, data.title || (practice ? "Trace this code" : "Step through this code"));
    var count = h("span", { class: "trace-count" }, head);

    var body = h("div", { class: "trace-body" }, root);
    var codeWrap = h("div", { class: "trace-codewrap", tabindex: "0", role: "group", "aria-label": "Code" }, body);
    var code = h("div", { class: "trace-code", role: "list" }, codeWrap);
    var side = h("div", { class: "trace-side" }, body);
    var cells = h("div", { class: "trace-cells", hidden: "" }, side);
    var vars = h("div", { class: "trace-vars" }, side);
    var outRow = h("div", { class: "trace-out" }, side);

    var say = h("div", { class: "trace-say", "aria-live": "polite" }, root);
    var form = h("form", { class: "trace-ask", hidden: "", novalidate: "" }, root);
    var bar = h("div", { class: "trace-bar" }, root);
    var back = h("button", { type: "button", class: "trace-btn" }, bar, "Back");
    var next = h("button", { type: "button", class: "trace-btn trace-primary" }, bar, "Start");
    var again = h("button", { type: "button", class: "trace-btn" }, bar, "Start over");
    var other = data.versions.length > 1 ? h("button", { type: "button", class: "trace-btn trace-other" }, bar, "Try other numbers") : null;
    if (practice) back.hidden = true;

    function load() {
      ver = data.versions[v]; steps = ver.steps;
      deep = steps.some(function (s) { return s.fr.length > 1; });
      code.textContent = "";
      ver.code.forEach(function (line, n) {
        var li = h("div", { class: "trace-line", role: "listitem", "data-line": n + 1 }, code);
        h("span", { class: "trace-mark", "aria-hidden": "true" }, li, "▶");
        h("code", {}, li, line || " ");
      });
      // Long lines or an array need the full width: the panel goes under the code.
      var longest = ver.code.reduce(function (m, l) { return Math.max(m, l.length); }, 0);
      root.classList.toggle("trace-stack", longest > 36 || !!data.array);
      i = -1; revealed = true; firstTry = 0; asked = 0;
      draw();
    }

    // The frame a line step ran in, after and before it.
    function frameOf(n) {
      if (n < 0) return null;
      var s = steps[n];
      if (s.k !== "line" || "ret" in s) return null;
      return s.fr[s.fr.length - 1] || null;
    }
    function varsBefore(n) {
      var cur = frameOf(n); if (!cur) return {};
      var p = n > 0 ? steps[n - 1] : null; if (!p) return {};
      var f = p.fr[steps[n].fr.length - 1];
      return f && f[0] === cur[0] ? f[1] : {};
    }
    function changes(n) {
      var cur = frameOf(n); if (!cur) return [];
      var before = varsBefore(n), list = [];
      Object.keys(cur[1]).forEach(function (name) {
        if (data.watch && data.watch.indexOf(name) < 0 && name !== data.array) return;
        if (!(name in before)) list.push({ name: name, to: cur[1][name], fresh: true });
        else if (!same(before[name], cur[1][name])) list.push({ name: name, from: before[name], to: cur[1][name] });
      });
      return list;
    }
    function outputsOf(n) {
      var from = n > 0 ? steps[n - 1].o : 0;
      return ver.out.slice(from, steps[n].o);
    }

    function explain(n) {
      var s = steps[n], line = ver.code[s.l - 1] || "", parts = [];
      if (s.k === "call") {
        var top = s.fr[s.fr.length - 1];
        var args = Object.keys(top[1]).map(function (k) { return k + " = " + fmt(top[1][k]); }).join(", ");
        parts.push(top[0] + " starts" + (args ? ", with " + args : "") + ".");
        if (s.fr.length > 1) parts.push(s.fr[s.fr.length - 2][0] + " waits for its answer.");
        return parts.join(" ");
      }
      if (s.k === "ret") {
        return s.who + " has the answer it was waiting for. It returns " + fmt(s.ret) +
          (s.fr.length ? " to " + s.fr[s.fr.length - 1][0] + "." : ".");
      }
      if ("c" in s) {
        var c = condText(line);
        if (s.t === "while") parts.push(c + " is " + (s.c ? "true, so the loop body runs." : "false, so the loop ends."));
        else parts.push(c + " is " + (s.c ? "true, so the lines indented under it run." : "false, so the lines indented under it are skipped."));
      }
      if (s.end) parts.push("No values are left, so the loop ends.");
      changes(n).forEach(function (ch) {
        if (ch.fresh) parts.push(ch.name + " starts at " + fmt(ch.to) + ".");
        else if (Array.isArray(ch.to)) parts.push(ch.name + " is now " + fmt(ch.to) + ".");
        else parts.push(ch.name + " changes from " + fmt(ch.from) + " to " + fmt(ch.to) + ".");
      });
      outputsOf(n).forEach(function (o) { parts.push("Outputs " + o + "."); });
      if ("ret" in s) parts.push(s.ret === null ? s.who + " is finished." : s.who + " returns " + fmt(s.ret) + (s.fr.length ? " to " + s.fr[s.fr.length - 1][0] + "." : "."));
      if (/^\s*break\s*$/.test(line)) parts.push("break leaves the loop right away.");
      if (/^\s*continue\s*$/.test(line)) parts.push("continue skips the rest of this pass.");
      if (!parts.length) {
        var nx = steps[n + 1];
        if (nx && nx.k === "call") parts.push("This line needs " + nx.fr[nx.fr.length - 1][0] + ", so it makes that call and waits.");
        else parts.push("This line runs. No variable changes.");
      }
      return parts.join(" ");
    }

    // What practice mode asks before showing step n.
    function questions(n) {
      var s = steps[n], line = ver.code[s.l - 1] || "", qs = [];
      if (s.k === "call") return qs;
      if (s.k === "ret") { qs.push({ label: "What does " + s.who + " return?", value: s.ret }); return qs; }
      if ("c" in s) qs.push({ label: "Is " + condText(line) + " true?", value: s.c, yesno: true });
      if (!/^\s*\w+\s*=\s*-?[\d.]+\s*$/.test(line)) {
        changes(n).forEach(function (ch) {
          qs.push({ label: ch.name + " =", value: ch.to, prefill: Array.isArray(ch.from) ? ch.from.join(" ") : "", name: ch.name });
        });
      }
      outputsOf(n).forEach(function (o) { qs.push({ label: "This line outputs", value: o, text: true }); });
      if ("ret" in s && s.ret !== null) qs.push({ label: "What does " + s.who + " return?", value: s.ret });
      return qs;
    }

    function drawVars(n) {
      vars.textContent = ""; cells.textContent = ""; cells.hidden = true; outRow.textContent = "";
      var frames = n >= 0 ? steps[n].fr : [];
      var names = [];
      if (deep) {
        h("div", { class: "trace-label" }, vars, "Call stack (the top call is running)");
        if (!frames.length) h("p", { class: "trace-empty" }, vars, n < 0 ? "No calls yet." : "Every call has returned.");
        frames.slice().reverse().forEach(function (f, k) {
          var box = h("div", { class: "trace-frame" + (k === 0 ? " is-top" : "") }, vars);
          h("strong", {}, box, f[0]);
          h("span", { class: "trace-frame-vars" }, box, Object.keys(f[1]).map(function (key) { return key + " = " + fmt(f[1][key]); }).join(", "));
          h("span", { class: "trace-frame-state" }, box, k === 0 ? "running" : "waiting");
        });
      } else {
        // Every variable the run ever has, so rows don't jump around.
        steps.forEach(function (s) { s.fr.forEach(function (f) { Object.keys(f[1]).forEach(function (k) { if (names.indexOf(k) < 0) names.push(k); }); }); });
        if (data.watch) names = data.watch.filter(function (k) { return names.indexOf(k) >= 0; });
        names = names.filter(function (k) { return k !== data.array; });
        h("div", { class: "trace-label" }, vars, "Variables");
        var table = h("table", { class: "trace-table" }, vars);
        var hr = h("tr", {}, h("thead", {}, table));
        h("th", { scope: "col" }, hr, "Name"); h("th", { scope: "col" }, hr, "Earlier values"); h("th", { scope: "col" }, hr, "Now");
        var tb = h("tbody", {}, table);
        names.forEach(function (name) {
          var hist = [];
          for (var k = 0; k <= n; k++) {
            var f = steps[k].fr[0];
            if (f && name in f[1] && (!hist.length || !same(hist[hist.length - 1], f[1][name]))) hist.push(f[1][name]);
          }
          var now = hist.pop();
          var changed = n >= 0 && changes(n).some(function (c) { return c.name === name; });
          var tr = h("tr", changed ? { class: "is-changed" } : {}, tb);
          h("th", { scope: "row" }, tr, name);
          var old = h("td", { class: "trace-old" }, tr);
          hist.slice(-6).forEach(function (x) { h("s", {}, old, fmt(x)); old.appendChild(document.createTextNode(" ")); });
          h("td", { class: "trace-now" }, tr, now === undefined ? "–" : fmt(now));
        });
      }
      // The array as a row of cells, with index variables pointing at them.
      if (data.array && frames.length) {
        var topVars = frames[frames.length - 1][1], arr = topVars[data.array];
        var prev = n > 0 && steps[n - 1].fr.length ? steps[n - 1].fr[steps[n - 1].fr.length - 1][1][data.array] : null;
        if (Array.isArray(arr)) {
          cells.hidden = false;
          h("div", { class: "trace-label" }, cells, data.array);
          var row = h("div", { class: "trace-cellrow", role: "img", "aria-label": data.array + " is " + fmt(arr) }, cells);
          var lo = data.range ? topVars[data.range[0]] : null, hi = data.range ? topVars[data.range[1]] : null;
          arr.forEach(function (val, idx) {
            var cls = "trace-cell";
            if (Array.isArray(prev) && prev.length === arr.length && !same(prev[idx], val)) cls += " is-changed";
            if (typeof lo === "number" && typeof hi === "number" && (idx < lo || idx > hi)) cls += " is-out";
            var c = h("div", { class: cls }, row);
            h("span", { class: "trace-idx" }, c, String(idx));
            h("span", { class: "trace-val" }, c, fmt(val));
            var here = (data.pointers || []).filter(function (p) { return topVars[p] === idx; });
            h("span", { class: "trace-ptr" }, c, here.join(" "));
          });
        }
      }
      var outs = n >= 0 ? ver.out.slice(0, steps[n].o) : [];
      if (ver.out.length) {
        h("span", { class: "trace-label" }, outRow, "Output");
        h("span", { class: "trace-outval" }, outRow, outs.length ? outs.join("  ") : "nothing yet");
      }
    }

    function draw() {
      var done = i >= steps.length - 1 && revealed;
      Array.prototype.forEach.call(code.children, function (li) {
        var on = i >= 0 && Number(li.getAttribute("data-line")) === steps[i].l;
        li.classList.toggle("is-current", on);
        if (on) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
        if (on && li.scrollIntoView && codeWrap.scrollHeight > codeWrap.clientHeight) {
          codeWrap.scrollTop = Math.max(0, li.offsetTop - codeWrap.clientHeight / 2);
        }
      });
      count.textContent = i < 0 ? steps.length + " steps" : "Step " + (i + 1) + " of " + steps.length;
      drawVars(revealed ? i : i - 1);
      form.hidden = true; form.textContent = "";
      if (i < 0) {
        say.textContent = (ver.call ? "The call is " + ver.call + ". " : "") +
          (practice ? "Press Start. Before each new value appears, you'll work it out." : "Press Start to run the first line.");
      } else if (revealed) {
        say.textContent = "Line " + steps[i].l + ": " + explain(i) +
          (done && practice && asked ? " Done: " + firstTry + " of " + asked + " right on the first try." : done ? " That's the end of the run." : "");
      }
      back.disabled = i < 0;
      next.hidden = done || !revealed;
      next.textContent = i < 0 ? "Start" : "Next";
      again.hidden = i < 0;
    }

    function ask() {
      var qs = questions(i);
      if (!qs.length) { revealed = true; draw(); return; }
      revealed = false; misses = 0; missedThis = false; asked += 1;
      draw();
      say.textContent = "Line " + steps[i].l + " runs next. Work out what it does.";
      form.hidden = false;
      var inputs = [];
      qs.forEach(function (q, k) {
        var row = h("div", { class: "trace-q" }, form);
        if (q.yesno) {
          var fs = h("fieldset", {}, row);
          h("legend", {}, fs, q.label);
          ["True", "False"].forEach(function (name) {
            var lab = h("label", { class: "trace-choice" }, fs);
            var r = h("input", { type: "radio", name: id + "-q" + k, value: name }, lab);
            lab.appendChild(document.createTextNode(" " + name));
            inputs.push({ q: q, el: r, radio: true });
          });
        } else {
          var lid = id + "-i" + k;
          h("label", { for: lid }, row, q.label);
          var inp = h("input", { type: "text", id: lid, autocomplete: "off", autocapitalize: "off", spellcheck: "false", inputmode: typeof q.value === "number" ? "text" : "text" }, row);
          if (q.prefill) inp.value = q.prefill;
          inputs.push({ q: q, el: inp });
        }
      });
      var actions = h("div", { class: "trace-q-actions" }, form);
      h("button", { type: "submit", class: "trace-btn trace-primary" }, actions, "Check");
      var show = h("button", { type: "button", class: "trace-btn", hidden: "" }, actions, "Show answer");
      var note = h("span", { class: "trace-note", role: "status" }, actions);
      function finish(ok) {
        if (ok && !missedThis) firstTry += 1;
        revealed = true; draw();
        say.textContent = (ok ? "Correct. " : "") + say.textContent;
        (next.hidden ? again : next).focus();
      }
      form.onsubmit = function (e) {
        e.preventDefault();
        var allOk = true, groups = {};
        inputs.forEach(function (it) {
          if (it.radio) {
            var g = groups[it.el.name] = groups[it.el.name] || { q: it.q, picked: null };
            if (it.el.checked) g.picked = it.el.value;
          } else {
            var ok = it.q.text ? tokens(it.el.value).join(" ") === tokens(String(it.q.value)).join(" ") && it.el.value.trim() !== "" : matches(it.el.value, it.q.value);
            it.el.classList.toggle("is-wrong", !ok);
            it.el.setAttribute("aria-invalid", ok ? "false" : "true");
            if (!ok) allOk = false;
          }
        });
        Object.keys(groups).forEach(function (name) {
          var g = groups[name];
          if (g.picked === null || (g.picked === "True") !== g.q.value) allOk = false;
        });
        if (allOk) { finish(true); return; }
        misses += 1; missedThis = true;
        note.textContent = misses > 1 ? "Still not right. Use the values in the panel, or show the answer." : "Not yet. Run the line using the values in the panel.";
        if (misses > 1) show.hidden = false;
      };
      show.onclick = function () { finish(false); };
      var first = form.querySelector("input");
      if (first) { first.focus(); if (first.select && first.type === "text") first.select(); }
    }

    next.onclick = function () {
      if (i >= steps.length - 1) return;
      i += 1;
      if (practice) ask(); else draw();
    };
    back.onclick = function () { if (i >= 0) { i -= 1; revealed = true; draw(); } };
    again.onclick = function () { i = -1; revealed = true; firstTry = 0; asked = 0; draw(); next.focus(); };
    if (other) other.onclick = function () { v = (v + 1) % data.versions.length; load(); next.focus(); };
    root.addEventListener("keydown", function (e) {
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowRight" && !next.hidden) { e.preventDefault(); next.click(); }
      if (e.key === "ArrowLeft" && !back.hidden && !back.disabled) { e.preventDefault(); back.click(); }
    });
    load();
  }

  document.querySelectorAll(".trace[data-trace]").forEach(function (root) {
    try { build(root); } catch (e) { if (window.console) console.error("trace", e); }
  });
})();
