(() => {
  "use strict";

  /* ---------- tiny syntax highlighter ---------- */
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const mk = (list, flags) => ({
    re: new RegExp(list.map((r) => `(${r[0]})`).join("|"), flags),
    cls: list.map((r) => r[1]),
  });

  const STR = '"(?:[^"\\\\\\n]|\\\\.)*"';
  const rules = {
    sh: mk([
      ["#[^\\n]*", "c"],
      [`${STR}|'[^'\\n]*'`, "s"],
      ["^\\$(?= )", "p"],
      ["\\$(?:\\?|[A-Za-z_]\\w*)", "var"],
      ["(?<=version )(?:read|check|diff)\\b", "sub"],
      ["\\b(?:dotnet version|dotnet-version|dotnet tool|dotnet|git|npm|jq|echo|cd)\\b", "cmd"],
      ["(?<![\\w-])--?[A-Za-z?][\\w-]*", "flag"],
    ], "gm"),
    term: mk([
      ["^#.*$", "c"],
      ["^\\|[-|]+\\|$", "dim"],
      ["\\|", "dim"],
      ["\\b(?:Ok|Bumped)\\b", "ok"],
      ["\\bBumpRequired\\b", "bad"],
      ["\\bNewProject\\b", "info"],
      ["\\bDependenciesChanged\\b", "warn"],
      ["^Error:.*$", "bad"],
      ["\\(new\\)", "dim"],
      ["^(?:diff|index|---|\\+\\+\\+) .*$", "hd"],
      ["^@@.*$", "hunk"],
      ["^\\+.*$", "add"],
      ["^-.*$", "del"],
      [`${STR}(?=\\s*:)`, "key"],
      [STR, "s"],
      ["\\b(?:true|false|null)\\b", "k"],
    ], "g"),
    help: mk([
      ["^(?:Description|Usage|Options|Commands):$", "hd"],
      ["\\[default: [^\\]\\n]*\\]", "dim"],
      ["<[^>\\n]+>", "arg"],
      ["\\[(?:command|options)\\]", "arg"],
      ["(?<![\\w-])--?[A-Za-z?][\\w-]*", "flag"],
      ["(?<=^  )(?:read|check|diff)(?= )", "sub"],
      ["^  dotnet-version", "cmd"],
    ], "gm"),
    json: mk([
      ["\\/\\/[^\\n]*", "c"],
      [`${STR}(?=\\s*:)`, "key"],
      [STR, "s"],
      ["\\b(?:true|false|null)\\b", "k"],
      ["-?\\b\\d+(?:\\.\\d+)?\\b", "n"],
    ], "g"),
    xml: mk([
      ["<!--[\\s\\S]*?-->", "c"],
      ["<\\/?[A-Za-z][\\w.-]*", "tag"],
      ["\\s[A-Za-z][\\w.:-]*(?==)", "attr"],
      ['"[^"\\n]*"', "s"],
      ["\\/?>", "tag"],
    ], "g"),
    yaml: mk([
      ["#[^\\n]*", "c"],
      ["\\$\\{\\{[^}\\n]*\\}\\}", "var"],
      ["^[ \\t]*(?:- )?[A-Za-z_][\\w-]*(?=:)", "key"],
      [`${STR}|'[^'\\n]*'`, "s"],
      ["\\b(?:true|false)\\b", "k"],
    ], "gm"),
  };

  function run(code, lang) {
    const r = rules[lang];
    if (!r) return esc(code);
    r.re.lastIndex = 0;
    let out = "", last = 0, m;
    while ((m = r.re.exec(code))) {
      if (m[0] === "") { r.re.lastIndex++; continue; }
      out += esc(code.slice(last, m.index));
      let i = 1;
      while (i < m.length && m[i] === undefined) i++;
      out += `<span class="tk-${r.cls[i - 1]}">${esc(m[0])}</span>`;
      last = m.index + m[0].length;
    }
    return out + esc(code.slice(last));
  }

  // "term" blocks mix prompt lines (shell highlighting) with command output
  function highlight(code, lang) {
    if (lang !== "term") return run(code, lang);
    return code
      .split("\n")
      .map((line) => (line.startsWith("$ ") ? run(line, "sh") : run(line, "term")))
      .join("\n");
  }

  const sources = new WeakMap();
  document.querySelectorAll(".code[data-lang]").forEach((el) => {
    const src = el.querySelector("script[type='text/plain']");
    if (!src) return;
    const code = src.textContent.replace(/^\n/, "").replace(/\s+$/, "");
    sources.set(el, code);
    el.innerHTML = `<pre tabindex="0"><code>${highlight(code, el.dataset.lang)}</code></pre>`;
  });

  /* ---------- copy buttons ---------- */
  const flash = (btn, text) => {
    const old = btn.dataset.label || btn.textContent;
    btn.dataset.label = old;
    btn.textContent = text;
    setTimeout(() => (btn.textContent = old), 1500);
  };
  const toClipboard = async (btn, text) => {
    try { await navigator.clipboard.writeText(text); flash(btn, "COPIED"); }
    catch { flash(btn, "CTRL+C"); }
  };
  document.querySelectorAll("[data-copy]").forEach((btn) =>
    btn.addEventListener("click", () => toClipboard(btn, document.querySelector(btn.dataset.copy)?.textContent ?? "")));
  document.querySelectorAll("[data-copy-code]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const code = btn.closest(".win")?.querySelector(".code");
      let text = (code && sources.get(code)) || "";
      if (btn.dataset.copyCode === "cmds")
        text = text.split("\n").filter((l) => l.startsWith("$ ")).map((l) => l.slice(2)).join("\n");
      toClipboard(btn, text);
    }));

  /* ---------- content tabs ---------- */
  document.querySelectorAll("[data-tabs]").forEach((group) => {
    const buttons = [...group.querySelectorAll("[data-tab]")];
    buttons.forEach((b) =>
      b.addEventListener("click", () => {
        buttons.forEach((x) => {
          const on = x === b;
          x.classList.toggle("active", on);
          x.setAttribute("aria-selected", on);
          document.getElementById(x.dataset.tab)?.classList.toggle("active", on);
        });
      }));
  });

  /* ---------- hero terminal ---------- */
  const demo = document.getElementById("demo");
  if (demo) {
    const out = demo.querySelector("#demo-out");
    const bar = demo.querySelector(".tabbar");
    const pre = out.closest("pre");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scenes = [...demo.querySelectorAll("script[data-scene]")].map((s) => ({
      name: s.dataset.scene,
      lines: s.textContent.replace(/^\n/, "").replace(/\s+$/, "").split("\n"),
    }));
    const CUR = '<span class="cursor"></span>';
    const tabs = scenes.map((s, i) => {
      const b = document.createElement("button");
      b.className = "tab";
      b.type = "button";
      b.textContent = s.name;
      b.addEventListener("click", () => { auto = false; show(i); });
      bar.appendChild(b);
      return b;
    });

    let cur = 0, token = 0, auto = !reduced, visible = true, looping = false;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const mark = (i) => { cur = i; tabs.forEach((t, k) => t.classList.toggle("active", k === i)); pre.scrollTop = 0; pre.scrollLeft = 0; };
    const show = (i) => { token++; mark(i); out.innerHTML = highlight(scenes[i].lines.join("\n"), "term"); };

    async function play(i) {
      const my = ++token;
      mark(i);
      let text = "";
      for (const line of scenes[i].lines) {
        if (line.startsWith("$ ")) {
          for (let c = 0; c <= line.length; c++) {
            if (my !== token) return false;
            out.innerHTML = highlight(text + line.slice(0, c), "term") + CUR;
            await sleep(c < 3 ? 260 : 20);
          }
          text += line + "\n";
          await sleep(340);
        } else {
          if (my !== token) return false;
          text += line + "\n";
          out.innerHTML = highlight(text.replace(/\n$/, ""), "term") + CUR;
          await sleep(60);
        }
      }
      return my === token;
    }

    async function loop() {
      if (looping) return;
      looping = true;
      while (auto) {
        while (auto && (!visible || document.visibilityState !== "visible")) await sleep(400);
        if (!auto) break;
        if (!(await play(cur))) break;
        const my = token;
        await sleep(4200);
        if (!auto || my !== token) break;
        cur = (cur + 1) % scenes.length;
      }
      looping = false;
    }

    show(0);
    if (auto) {
      new IntersectionObserver((e) => { visible = e[0].isIntersecting; }, { threshold: 0.2 }).observe(demo);
      loop();
    }
  }

  /* ---------- toc scrollspy ---------- */
  const links = [...document.querySelectorAll(".toc a[href^='#']")];
  const byId = new Map(links.map((a) => [a.getAttribute("href").slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((l) => l.classList.toggle("on", l === byId.get(en.target.id)));
      const a = byId.get(en.target.id);
      const list = a?.closest("ol");
      if (a && list && list.scrollWidth > list.clientWidth) {
        const left = a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2;
        list.scrollTo({ left, behavior: "auto" });
      }
    });
  }, { rootMargin: "-30% 0px -65% 0px" });
  byId.forEach((_, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });

  /* ---------- reveal on scroll ---------- */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: 0.08 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
})();
