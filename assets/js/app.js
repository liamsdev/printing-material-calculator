/* UI layer: reads the form, calls KonsumsiCalc, renders results. */
(function () {
  "use strict";

  const { evaluate, orderRequirement, validate } = window.KonsumsiCalc;
  const $ = (id) => document.getElementById(id);

  // Form field id → calculator input name
  const FIELDS = {
    bw: "materialWidth",
    rl: "rollLength",
    mg: "margin",
    pw: "printWidth",
    pl: "printLength",
    gp: "gap",
    qty: "quantity",
    ws: "rejectPct",
  };
  const IDS = Object.keys(FIELDS);
  const ORIENT_LABEL = { normal: "Normal", rotated: "Diputar 90°" };
  const DEFAULTS = {};
  IDS.forEach((k) => (DEFAULTS[k] = $(k).value));

  let orientation = "auto";
  let last = null;

  // ---------- formatting ----------
  const fmt = (n, d = 0) =>
    Number.isFinite(n)
      ? n.toLocaleString("id-ID", { minimumFractionDigits: d, maximumFractionDigits: d })
      : "–";
  const r2 = (n) => Math.round(n * 100) / 100;
  const smart = (n) => (Number.isInteger(r2(n)) ? fmt(r2(n)) : fmt(n, 2));
  const pct = (n) => fmt(n * 100, 1) + "%";

  // ---------- storage (best effort) ----------
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  // ---------- read input ----------
  function readInput() {
    const v = {};
    IDS.forEach((id) => {
      const raw = parseFloat($(id).value);
      v[FIELDS[id]] = Number.isFinite(raw) && raw > 0 ? raw : 0;
      $(id).parentElement.classList.toggle("invalid", Number.isFinite(raw) && raw < 0);
    });
    return v;
  }

  // ---------- render ----------
  function render() {
    const input = readInput();
    const res = evaluate(input, orientation);
    const { normal, rotated, best, chosenKey, chosen: p, other } = res;
    const pickName = ORIENT_LABEL[chosenKey];
    const errors = validate(input, p);
    const ok = errors.length === 0;

    renderMessages(errors, res);

    // KPIs
    $("k-pm").textContent = ok ? smart(p.pcsPerMeter) : "–";
    $("k-pr").textContent = ok ? fmt(p.pcsPerRoll) : "–";
    $("k-pr-sub").textContent = `pcs / roll ${smart(input.rollLength)} m`;
    $("k-ac").textContent = ok ? fmt(p.across) : "–";
    $("k-ef").textContent = ok ? pct(p.efficiency) : "–";
    $("k-ef-sub").textContent = ok ? `sisa ${pct(1 - p.efficiency)}` : "terpakai";

    const order = orderRequirement(p.pcsPerMeter, input.quantity, input.rejectPct, input.rollLength);

    // Detail table
    const G = (t) => ({ group: t });
    const rows = [
      G("Susunan"),
      ["Arah cetakan dipakai", pickName],
      ["Ukuran (searah lebar × searah panjang bahan)", `${smart(p.acrossSize)} × ${smart(p.alongSize)} cm`],
      ["Lebar bahan terpakai / sisa", `${smart(p.usedWidth)} / ${smart(p.leftoverWidth)} cm`],
      G("Per meter"),
      ["Baris per meter (rata-rata)", smart(p.rowsPerMeter)],
      ["Konsumsi rata-rata", `${smart(p.pcsPerMeter)} pcs/m`, true],
      ["Potongan 1 meter utuh dapat", `${fmt(p.pcsInOneMeter)} pcs`],
      ["Kebutuhan bahan per pcs", p.pcsPerMeter > 0 ? `${fmt(100 / p.pcsPerMeter, 2)} cm` : "–"],
      G("Per roll"),
      ["Total baris dalam 1 roll", fmt(p.rowsPerRoll)],
      ["1 roll dapat", `${fmt(p.pcsPerRoll)} pcs`, true],
    ];
    if (input.quantity > 0) {
      rows.push(G("Order"));
      rows.push(["Jumlah order", `${fmt(order.quantity)} pcs`]);
      if (input.rejectPct > 0)
        rows.push([`Termasuk reject ${smart(input.rejectPct)}%`, `${fmt(order.piecesToPrint)} pcs`]);
      rows.push(["Kebutuhan bahan", Number.isFinite(order.meters) ? `${fmt(order.meters, 2)} m` : "–", true]);
      rows.push(["Kebutuhan roll", Number.isFinite(order.rolls) ? `${fmt(order.rolls, 2)} roll` : "–"]);
      if (Number.isFinite(order.rollsToPrepare))
        rows.push(["Roll yang perlu disiapkan", `${fmt(order.rollsToPrepare)} roll`]);
    }
    $("detail").innerHTML = rows
      .map((r) =>
        r.group
          ? `<tr class="grp"><td colspan="2">${r.group}</td></tr>`
          : `<tr${r[2] ? ' class="hl"' : ""}><td>${r[0]}</td><td>${r[1]}</td></tr>`
      )
      .join("");

    // Orientation comparison
    const box = (title, key, r) => `
      <div class="opt ${best === key ? "best" : ""}">
        <div class="t">${title}${best === key ? '<span class="tag">terbaik</span>' : ""}</div>
        <div class="v">${smart(r.pcsPerMeter)} pcs/m</div>
        <div class="hint">${fmt(r.across)} pcs melintang · ${fmt(r.pcsPerRoll)} pcs/roll · efisiensi ${pct(r.efficiency)}</div>
      </div>`;
    $("cmp").innerHTML =
      box(`Normal (${smart(input.printWidth)} cm melintang)`, "normal", normal) +
      box(`Diputar 90° (${smart(input.printLength)} cm melintang)`, "rotated", rotated);

    drawDiagram(input, p, ok);
    syncHash();

    last = { input, p, pickName, order, other };
  }

  function renderMessages(errors, res) {
    const notes = [];
    const { best, chosenKey, chosen, other } = res;
    if (errors.includes("missing"))
      notes.push(["warn", "Isi lebar bahan, lebar cetakan, dan panjang cetakan terlebih dahulu."]);
    else if (errors.includes("margin"))
      notes.push(["warn", "Margin terlalu besar: total margin kiri + kanan melebihi lebar bahan."]);
    else if (errors.includes("too-wide"))
      notes.push(["warn", "Cetakan lebih lebar dari bahan yang bisa dipakai, jadi tidak muat. Coba putar cetakan atau cek ukurannya."]);
    else if (orientation !== "auto") {
      if (other.pcsPerRoll > chosen.pcsPerRoll) {
        const alt = chosenKey === "normal" ? "diputar 90°" : "tidak diputar (Normal)";
        notes.push(["warn", `Jika cetakan ${alt}, 1 roll bisa dapat <b>${fmt(other.pcsPerRoll)} pcs</b> — lebih banyak ${fmt(other.pcsPerRoll - chosen.pcsPerRoll)} pcs.`]);
      }
    } else if (best) {
      notes.push(["ok", `Arah terbaik: <b>${ORIENT_LABEL[best]}</b>. Menghasilkan ${fmt(chosen.pcsPerRoll - other.pcsPerRoll)} pcs/roll lebih banyak dari arah sebaliknya.`]);
    } else {
      notes.push(["ok", "Kedua arah cetakan menghasilkan jumlah yang sama."]);
    }
    $("msg").innerHTML = notes.map((n) => `<div class="note ${n[0]}">${n[1]}</div>`).join("");
  }

  // ---------- diagram: 1 m of material seen from above ----------
  function drawDiagram(input, p, ok) {
    const W = input.materialWidth;
    const M = 100; // 1 metre in cm
    if (!ok || p.alongSize <= 0) {
      $("viz").innerHTML = '<div class="hint">Gambar belum bisa ditampilkan: cek input.</div>';
      return;
    }
    // Roll width runs left→right, roll length (1 m) runs top→bottom, like material leaving the printer.
    const maxW = 720, maxH = 340, pad = 34;
    const s = Math.min(maxW / W, maxH / M);
    const w = W * s, h = M * s;
    const parts = [];
    parts.push(`<svg viewBox="0 0 ${w + pad + 10} ${h + pad + 4}" role="img" aria-label="Susunan ${fmt(p.across)} pcs melintang pada 1 meter bahan" style="max-height:${maxH + 50}px">`);
    parts.push(`<g transform="translate(${pad},4)">`);
    parts.push(`<rect class="vz-sheet" x="0" y="0" width="${w}" height="${h}"/>`);
    if (input.margin > 0) parts.push(`<rect class="vz-scrap" x="0" y="0" width="${input.margin * s}" height="${h}"/>`);
    const right = W - input.margin - p.usedWidth;
    if (right > 1e-4) parts.push(`<rect class="vz-scrap" x="${(input.margin + p.usedWidth) * s}" y="0" width="${right * s}" height="${h}"/>`);

    const MAX_CELLS = 4000;
    let n = 0;
    for (let r = 0; r * p.pitch < M && n < MAX_CELLS; r++) {
      const y = r * p.pitch;
      const full = y + p.alongSize <= M + 1e-9;
      const rh = Math.min(p.alongSize, M - y);
      for (let c = 0; c < p.across && n < MAX_CELLS; c++, n++) {
        const x = input.margin + c * (p.acrossSize + input.gap);
        parts.push(`<rect class="vz-cell${full ? "" : " cut"}" x="${x * s}" y="${y * s}" width="${p.acrossSize * s}" height="${rh * s}"/>`);
      }
    }
    parts.push(`<text x="${w / 2}" y="${h + 20}" text-anchor="middle">← Lebar bahan ${smart(W)} cm →</text>`);
    parts.push(`<text x="-14" y="${h / 2}" text-anchor="middle" transform="rotate(-90 -14 ${h / 2})">1 meter panjang roll</text>`);
    parts.push(`</g></svg>`);
    $("viz").innerHTML = parts.join("");
  }

  // ---------- orientation toggle ----------
  function setOrientation(val, silent) {
    orientation = ["auto", "normal", "rotated"].includes(val) ? val : "auto";
    document.querySelectorAll("#orient button").forEach((b) =>
      b.setAttribute("aria-pressed", String(b.dataset.v === orientation))
    );
    if (!silent) render();
  }

  // ---------- shareable URL (#bw=150&rl=50&...) ----------
  function stateParams() {
    const q = new URLSearchParams();
    IDS.forEach((id) => q.set(id, $(id).value));
    q.set("o", orientation);
    return q.toString();
  }
  function syncHash() {
    try { history.replaceState(null, "", "#" + stateParams()); } catch (e) {}
  }
  function loadHash() {
    const h = location.hash.slice(1);
    if (!h) return;
    const q = new URLSearchParams(h);
    IDS.forEach((id) => {
      const v = q.get(id);
      if (v !== null && v !== "" && Number.isFinite(parseFloat(v))) $(id).value = v;
    });
    if (q.get("o")) setOrientation(q.get("o"), true);
  }

  // ---------- clipboard + toast ----------
  let toastTimer;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
  }
  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      toast(okMsg);
    } catch (e) {
      // Fallback for file:// or older browsers
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const done = document.execCommand && document.execCommand("copy");
      ta.remove();
      toast(done ? okMsg : "Gagal menyalin");
    }
  }

  function summaryText() {
    if (!last) return "";
    const { input: v, p, pickName, order } = last;
    return [
      "KONSUMSI BAHAN PRINTING",
      `Bahan: lebar ${smart(v.materialWidth)} cm, roll ${smart(v.rollLength)} m, margin ${smart(v.margin)} cm`,
      `Cetakan: ${smart(v.printWidth)} x ${smart(v.printLength)} cm, jarak ${smart(v.gap)} cm, arah ${pickName}`,
      `Melintang: ${fmt(p.across)} pcs/baris`,
      `Konsumsi: ${smart(p.pcsPerMeter)} pcs/meter`,
      `1 roll: ${fmt(p.pcsPerRoll)} pcs`,
      `Efisiensi bahan: ${pct(p.efficiency)}`,
      v.quantity > 0
        ? `Order ${fmt(v.quantity)} pcs${v.rejectPct > 0 ? ` (+${smart(v.rejectPct)}% reject)` : ""}: butuh ${fmt(order.meters, 2)} m = ${fmt(order.rolls, 2)} roll`
        : "",
    ].filter(Boolean).join("\n");
  }

  // ---------- theme ----------
  function currentTheme() {
    const t = document.documentElement.dataset.theme;
    if (t) return t;
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function setTheme(t) {
    document.documentElement.dataset.theme = t;
    store.set("kkb-theme", t);
  }

  // ---------- wire up ----------
  IDS.forEach((id) => $(id).addEventListener("input", render));
  document.querySelectorAll("#orient button").forEach((b) =>
    b.addEventListener("click", () => setOrientation(b.dataset.v))
  );
  $("reset").addEventListener("click", () => {
    IDS.forEach((id) => ($(id).value = DEFAULTS[id]));
    setOrientation("auto");
  });
  $("copy").addEventListener("click", () => copyText(summaryText(), "Ringkasan tersalin ✓"));
  $("shareLink").addEventListener("click", () =>
    copyText(location.href.split("#")[0] + "#" + stateParams(), "Link tersalin ✓")
  );

  // Always print in light colours.
  let themeBeforePrint = null;
  window.addEventListener("beforeprint", () => {
    themeBeforePrint = document.documentElement.dataset.theme || "";
    document.documentElement.dataset.theme = "light";
  });
  window.addEventListener("afterprint", () => {
    if (themeBeforePrint) document.documentElement.dataset.theme = themeBeforePrint;
    else delete document.documentElement.dataset.theme;
  });
  $("printBtn").addEventListener("click", () => window.print());

  $("themeBtn").addEventListener("click", () => setTheme(currentTheme() === "dark" ? "light" : "dark"));

  const guide = $("guide");
  if (store.get("kkb-guide") === "closed") guide.open = false;
  guide.addEventListener("toggle", () => store.set("kkb-guide", guide.open ? "open" : "closed"));
  $("toggleGuide").addEventListener("click", () => {
    guide.open = true;
    guide.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  loadHash();
  render();
})();
