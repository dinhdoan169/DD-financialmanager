(function () {
  "use strict";

  const CFG = window.APP_CONFIG;
  const $ = (id) => document.getElementById(id);
  const state = { model: null, demo: false, view: "overview", loading: false, lastError: null };

  // ---------- Formatting ----------
  const nf2 = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  const nf0 = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
  const pf = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 1 });
  const MINUS = "−";
  function short(v, signed) {
    const sign = v < 0 ? MINUS : signed && v > 0 ? "+" : "";
    const a = Math.abs(v);
    if (a >= 1e9) return sign + nf2.format(a / 1e9) + " tỷ";
    if (a >= 1e6) return sign + nf0.format(a / 1e6) + " tr";
    return sign + nf0.format(a);
  }
  const full = (v) => (v < 0 ? MINUS : "") + nf0.format(Math.abs(Math.round(v))) + " ₫";
  const pct = (a, b) => (b ? pf.format(a / b) : "–");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const timeStr = (t) => new Date(t).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const dateStr = (t) => new Date(t).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });

  // ---------- Tooltip (hover on desktop, tap on phone) ----------
  const tip = $("tooltip");
  let tipOwner = null, tipY = 0;
  function placeTip(x, y) {
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let left = x + 12, top = y + 12;
    if (left + w > innerWidth - 8) left = Math.max(8, x - w - 12);
    if (top + h > innerHeight - 8) top = Math.max(8, y - h - 12);
    tip.style.left = left + "px"; tip.style.top = top + "px";
  }
  function bindTip(el, html) {
    el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { tip.innerHTML = html; tip.hidden = false; tipOwner = el; } });
    el.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") placeTip(e.clientX, e.clientY); });
    el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideTip(); });
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.pointerType !== "mouse" && tipOwner === el && !tip.hidden) return hideTip();
      tip.innerHTML = html; tip.hidden = false; tipOwner = el; tipY = scrollY; placeTip(e.clientX, e.clientY);
    });
  }
  function hideTip() { tip.hidden = true; tipOwner = null; }
  document.addEventListener("click", hideTip);
  addEventListener("scroll", () => { if (Math.abs(scrollY - tipY) > 12) hideTip(); }, { passive: true });

  // ---------- Derived data ----------
  const GROUPS = [
    { id: "deposit", name: "Tiền gửi", color: "--s1" },
    { id: "fund", name: "Quỹ mở", color: "--s2" },
    { id: "stock", name: "Chứng khoán", color: "--s3" },
    { id: "gold", name: "Vàng", color: "--s4", darkInk: true },
    { id: "crypto", name: "Crypto", color: "--s5" },
    { id: "other", name: "Khác", color: "--other" }
  ];
  const DEBT_COLORS = ["--s6", "--s7", "--s8"];

  function derive(m) {
    const of = (k) => m.sections.filter((s) => s.kind === k);
    const items = (k) => of(k).flatMap((s) => s.items);
    const invest = items("invest");
    const lend = items("lend");
    const debts = items("debt");
    const cards = items("card");
    const assetGroups = GROUPS.map((g) => {
      const its = invest.filter((i) => i.group === g.id);
      return { ...g, items: its, v: its.reduce((a, i) => a + i.value, 0) };
    });
    const lendTotal = lend.reduce((a, i) => a + i.value, 0);
    if (lendTotal > 0) assetGroups.push({ id: "lend", name: "Cho vay", color: "--s6", items: lend, v: lendTotal });

    let debtSegs = debts.concat(cards).filter((d) => d.value > 0).map((d) => ({ name: d.name, v: d.value, items: [d] }));
    if (debtSegs.length > 3) {
      const rest = debtSegs.slice(2);
      debtSegs = debtSegs.slice(0, 2).concat([{ name: "Khoản khác", v: rest.reduce((a, d) => a + d.v, 0), items: rest.flatMap((r) => r.items), other: true }]);
    }
    debtSegs.forEach((d, i) => { d.color = d.other ? "--other" : DEBT_COLORS[i]; });

    return {
      invest, lend, debts, cards,
      investTotal: of("invest").reduce((a, s) => a + s.total, 0),
      lendTotal,
      debtTotal: of("debt").reduce((a, s) => a + s.total, 0),
      cardTotal: of("card").reduce((a, s) => a + s.total, 0),
      assetGroups: assetGroups.filter((g) => g.v > 0),
      debtSegs
    };
  }

  // ---------- Pieces ----------
  function stackHTML(segs, maxV) {
    return segs.map((s, i) => {
      const label = s.v / maxV > 0.1 ? `<span>${short(s.v)}</span>` : "";
      return `<div class="seg ${s.darkInk ? "dark-ink" : ""}" data-i="${i}" style="flex:${s.v} 1 0;background:var(${s.color})">${label}</div>`;
    }).join("");
  }
  function fitLabels(root) {
    if (!root) return;
    root.querySelectorAll(".seg span, .gap-seg span").forEach((sp) => {
      sp.style.visibility = "";
      if (sp.scrollWidth > sp.parentElement.clientWidth - 6) sp.style.visibility = "hidden";
    });
  }
  function segTip(s, total, word) {
    const lines = s.items.length > 1 ? s.items.map((it) => `<div class="muted">${esc(it.name)}: ${short(it.value)}</div>`).join("") : "";
    return `<strong>${esc(s.name)}</strong>${full(s.v)}<div class="muted">${pct(s.v, total)} ${word}</div>${lines}`;
  }
  function legendHTML(segs) {
    return segs.map((s) => `<span><i style="background:var(${s.color})"></i>${esc(s.name)}</span>`).join("");
  }
  function ticksHTML(maxV) {
    const step = maxV > 6e9 ? 2e9 : maxV > 2.5e9 ? 1e9 : maxV > 1e9 ? 5e8 : 2e8;
    const out = [];
    for (let t = 0; t <= maxV + 1; t += step) out.push(t);
    return out.map((t) => `<span style="left:${(t / maxV) * 100}%">${t === 0 ? "0" : t >= 1e9 ? nf2.format(t / 1e9).replace(/,00$/, "") + " tỷ" : nf0.format(t / 1e6) + " tr"}</span>`).join("");
  }
  function barList(items, total, colorFn) {
    const sorted = [...items].sort((a, b) => b.value - a.value);
    const top = sorted.length ? Math.max(sorted[0].value, 1) : 1;
    return `<div class="bar-list">` + sorted.map((it) => `
      <div class="bl-row">
        <div class="bl-name"><i style="background:var(${colorFn(it)})"></i><span>${esc(it.name)}</span></div>
        <div class="bl-val">${short(it.value)}<small>${pct(it.value, total)}</small></div>
        <div class="bl-track"><div class="bl-bar" style="width:${Math.max(0, (it.value / top) * 100)}%;background:var(${colorFn(it)})"></div></div>
      </div>`).join("") + `</div>`;
  }
  const groupColor = (it) => (GROUPS.find((g) => g.id === it.group) || GROUPS[5]).color;

  // ---------- Views ----------
  function renderOverview(m, d) {
    const el = $("view-overview");
    const maxV = Math.max(m.totalAsset, m.totalDebt, 1);
    const deficit = m.totalDebt - m.totalAsset;
    const good = m.diff != null && m.diff >= 0;
    const chip = m.target
      ? `<span class="chip ${good ? "good" : "bad"}">${good ? "▲" : "▼"} ${short(m.diff, true)} <small>so với mục tiêu</small></span>`
      : "";

    const assetTrack = deficit > 0
      ? `<div style="display:flex;height:100%">
           <div class="stack" style="flex:${m.totalAsset} 1 0">${stackHTML(d.assetGroups, maxV)}</div>
           <div class="gap-seg" style="flex:${deficit} 1 0"><span>Thiếu ${short(deficit)}</span></div>
         </div>`
      : `<div class="stack" style="width:${(m.totalAsset / maxV) * 100}%">${stackHTML(d.assetGroups, maxV)}</div>`;

    el.innerHTML = `
      <div class="card hero">
        <p class="label">Balance · tài sản ròng${m.note ? " · " + esc(m.note) : ""}</p>
        <p class="big">${short(m.balance)}</p>
        <p class="meta">${full(m.balance)}</p>
        ${chip}
      </div>
      <div class="tiles">
        <div class="tile"><p class="label">Tổng tài sản</p><p class="val">${short(m.totalAsset)}</p><p class="meta">${d.invest.length} khoản · Cho vay ${short(d.lendTotal)}</p></div>
        <div class="tile"><p class="label">Tổng nợ</p><p class="val">${short(m.totalDebt)}</p><p class="meta">Nợ / tài sản ${pct(m.totalDebt, m.totalAsset)}</p></div>
      </div>
      <div class="card">
        <h2>Tài sản và Nợ</h2>
        <p class="card-sub">Chạm vào từng phần để xem chi tiết. Phần gạch chéo là khoảng tài sản còn thiếu so với nợ.</p>
        <div class="balance-chart">
          <div>
            <div class="brow-label"><strong>Tài sản</strong><span>${short(m.totalAsset)}</span></div>
            <div class="track" id="assetTrack">${assetTrack}</div>
          </div>
          <div>
            <div class="brow-label"><strong>Nợ</strong><span>${short(m.totalDebt)}</span></div>
            <div class="track"><div class="stack" id="debtStack" style="width:${(m.totalDebt / maxV) * 100}%">${stackHTML(d.debtSegs, maxV)}</div></div>
          </div>
          <div class="axis-ticks">${ticksHTML(maxV)}</div>
        </div>
        <div class="legend">${legendHTML(d.assetGroups)}</div>
        <div class="legend" style="margin-top:6px">${legendHTML(d.debtSegs)}</div>
      </div>
      ${m.target ? targetCard(m) : ""}`;

    el.querySelectorAll("#assetTrack .seg").forEach((s) => bindTip(s, segTip(d.assetGroups[+s.dataset.i], m.totalAsset, "tổng tài sản")));
    el.querySelectorAll("#debtStack .seg").forEach((s) => bindTip(s, segTip(d.debtSegs[+s.dataset.i], m.totalDebt, "tổng nợ")));
    const gap = el.querySelector(".gap-seg");
    if (gap) bindTip(gap, `<strong>Thiếu hụt</strong>${full(deficit)}<div class="muted">Nợ vượt tài sản</div>`);
  }

  function targetCard(m) {
    const t = m.target.value, b = m.balance;
    const lo = Math.min(b, t, 0), hi = Math.max(b, t, 0);
    const pad = (hi - lo) * 0.1 || 1e8;
    const d0 = lo - pad, d1 = hi + pad * 0.6;
    const x = (v) => ((v - d0) / (d1 - d0)) * 100;
    const good = m.diff >= 0;
    const left = Math.min(x(b), x(t)), width = Math.abs(x(b) - x(t));
    return `
      <div class="card">
        <h2>Tiến độ mục tiêu: ${esc(m.target.label)}</h2>
        <p class="card-sub">Balance mục tiêu ${short(t)}${m.target.note ? " · " + esc(m.target.note) : ""}</p>
        <div class="bullet-labels"><div style="left:${x(t)}%;bottom:0"><strong>${short(t)}</strong>Mục tiêu</div></div>
        <div class="bullet-track">
          <div class="bullet-line"></div>
          <div style="position:absolute;top:12px;height:4px;left:${left}%;width:${width}%;background:var(${good ? "--good" : "--critical"});border-radius:2px"></div>
          <div class="bullet-zero" style="left:${x(0)}%"></div>
          <div class="bullet-mark" style="left:${x(t)}%"><div class="dot" style="background:var(--surface-1)"></div></div>
          <div class="bullet-mark" style="left:${x(b)}%"><div class="dot" style="background:var(--bar)"></div></div>
        </div>
        <div class="bullet-labels">
          <div style="left:${x(b)}%;top:4px"><strong>${short(b)}</strong>Hiện tại</div>
          <div class="edge-r" style="left:${x(0)}%;top:4px">0</div>
        </div>
        <p class="note">${good
          ? `Đang <strong>vượt mục tiêu ${short(m.diff)}</strong>.`
          : `Còn <strong>thiếu ${short(-m.diff)}</strong> so với mục tiêu.`}${b < 0 ? ` Cần thêm <strong>${short(-b)}</strong> để Balance về 0.` : ""}</p>
      </div>`;
  }

  function renderAssets(m, d) {
    const el = $("view-assets");
    const maxV = Math.max(m.totalAsset, 1);
    const lendList = d.lend.length
      ? `<div class="card"><h2>Cho vay</h2><p class="card-sub">Tổng ${short(d.lendTotal)}</p>${barList(d.lend, d.lendTotal, () => "--s6")}</div>`
      : "";
    el.innerHTML = `
      <div class="card">
        <h2>Phân bổ tài sản</h2>
        <p class="card-sub">Tổng ${short(m.totalAsset)} · theo loại tài sản</p>
        <div class="track" id="allocTrack"><div class="stack">${stackHTML(d.assetGroups, maxV)}</div></div>
        <div class="kv" style="margin-top:10px">
          ${d.assetGroups.map((g) => `<div class="kv-row"><span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;margin-right:8px;background:var(${g.color})"></i>${esc(g.name)}</span><span class="v">${short(g.v)} <small style="font-weight:400;color:var(--text-secondary)">${pct(g.v, m.totalAsset)}</small></span></div>`).join("")}
        </div>
      </div>
      <div class="card">
        <h2>Tài khoản đầu tư</h2>
        <p class="card-sub">Tổng ${short(d.investTotal)} · sắp xếp theo giá trị</p>
        ${barList(d.invest, d.investTotal, groupColor)}
      </div>
      ${lendList}`;
    el.querySelectorAll("#allocTrack .seg").forEach((s) => bindTip(s, segTip(d.assetGroups[+s.dataset.i], m.totalAsset, "tổng tài sản")));
  }

  function renderDebts(m, d) {
    const el = $("view-debts");
    const all = d.debts.concat(d.cards);
    const colorOf = (it) => { const seg = d.debtSegs.find((s) => s.items.includes(it)); return seg ? seg.color : "--other"; };
    el.innerHTML = `
      <div class="tiles">
        <div class="tile"><p class="label">Nợ dài hạn</p><p class="val">${short(d.debtTotal)}</p><p class="meta">${d.debts.length} khoản</p></div>
        <div class="tile"><p class="label">Nợ thẻ tín dụng</p><p class="val">${short(d.cardTotal)}</p><p class="meta">${d.cards.length ? d.cards.length + " thẻ" : "Chưa có khoản nào"}</p></div>
      </div>
      <div class="card">
        <h2>Các khoản nợ</h2>
        <p class="card-sub">Tổng ${short(m.totalDebt)} · Nợ / tài sản ${pct(m.totalDebt, m.totalAsset)}</p>
        ${all.length ? barList(all, m.totalDebt, colorOf) : `<p class="note">Không có khoản nợ nào.</p>`}
      </div>
      ${leverage(m, d)}`;
  }

  function leverage(m, d) {
    const loan = d.debts.find((x) => /vay để gửi/i.test(x.name));
    const dep = d.invest.find((x) => /tiền gửi bank/i.test(x.name)) || d.invest.find((x) => x.group === "deposit");
    if (!loan || !dep) return "";
    const gap = dep.value - loan.value;
    return `
      <div class="card">
        <h2>Vay để gửi tiết kiệm</h2>
        <p class="card-sub">Khoản vay dùng để gửi ngân hàng</p>
        <div class="kv">
          <div class="kv-row"><span>${esc(loan.name)} (nợ)</span><span class="v">${short(loan.value)}</span></div>
          <div class="kv-row"><span>${esc(dep.name)} (tài sản)</span><span class="v">${short(dep.value)}</span></div>
          <div class="kv-row total"><span>Chênh lệch</span><span class="v delta ${gap >= 0 ? "good" : "bad"}">${short(gap, true)}</span></div>
        </div>
        <p class="note">Chiếm <strong>${pct(loan.value, m.totalDebt)}</strong> tổng nợ. Không tính khoản này, nợ còn <strong>${short(m.totalDebt - loan.value)}</strong>.</p>
      </div>`;
  }

  function renderData(m) {
    const el = $("view-data");
    const rows = (list) => list.map((it) => `<div class="kv-row"><span>${esc(it.name)}</span><span class="v">${full(it.value)}</span></div>`).join("");
    el.innerHTML = `
      <div class="card">
        <div class="kv">
          <div class="kv-head"><span>Tổng hợp</span></div>
          ${m.kv.map((k) => `<div class="kv-row"><span>${esc(k.label)}</span><span class="v">${full(k.value)}</span></div>`).join("")}
          ${m.sections.map((s) => `
            <div class="kv-head"><span>${esc(s.title)}</span><span>${full(s.total)}</span></div>
            ${s.items.length ? rows(s.items) : `<div class="kv-row"><span style="color:var(--text-secondary)">Chưa có khoản nào</span></div>`}`).join("")}
        </div>
      </div>
      <p class="note" style="padding:0 4px">${state.demo ? "Đây là dữ liệu mẫu (số giả)." : `Đọc trực tiếp từ tab “${esc(Sheet.getSettings().tab)}” lúc ${timeStr(m.fetchedAt)} ngày ${dateStr(m.fetchedAt)}.`}</p>`;
  }

  function render() {
    const m = state.model;
    if (!m) return;
    const d = derive(m);
    renderOverview(m, d);
    renderAssets(m, d);
    renderDebts(m, d);
    renderData(m);
    updateStatus();
    requestAnimationFrame(() => fitLabels($("view-" + state.view)));
  }

  // ---------- Status / banner ----------
  function updateStatus() {
    const el = $("syncStatus");
    if (state.loading) { el.textContent = "Đang đồng bộ…"; return; }
    if (state.demo) { el.innerHTML = `<span class="dot off"></span>Dữ liệu mẫu`; return; }
    if (!state.model) { el.textContent = ""; return; }
    const age = Date.now() - state.model.fetchedAt;
    const live = !state.lastError && Sheet.getToken() && age < (CFG.REFRESH_SECONDS * 2 + 30) * 1000;
    el.innerHTML = `<span class="dot ${live ? "" : "off"}"></span>${live ? "Đồng bộ" : "Lần cuối"} ${timeStr(state.model.fetchedAt)}${age > 864e5 ? " " + dateStr(state.model.fetchedAt) : ""}`;
  }
  function banner(html, action) {
    const b = $("banner");
    if (!html) { b.hidden = true; b.innerHTML = ""; return; }
    b.innerHTML = `<p>${html}</p>` + (action ? `<button class="btn small primary" type="button">${action.label}</button>` : "");
    if (action) b.querySelector("button").addEventListener("click", action.run);
    b.hidden = false;
  }
  const loginAction = { label: "Đăng nhập", run: () => Sheet.startLogin(false) };
  const settingsAction = { label: "Kết nối", run: () => openSettings() };
  const EXPIRED = "Phiên đăng nhập Google đã hết hạn. Đăng nhập lại để lấy số mới nhất.";

  // ---------- Data flow ----------
  async function refresh() {
    if (state.demo || state.loading) return;
    if (!Sheet.getToken()) { banner(EXPIRED, loginAction); updateStatus(); return; }
    state.loading = true; $("refreshBtn").classList.add("spin"); updateStatus();
    try {
      state.model = await Sheet.load();
      state.lastError = null;
      banner(null);
      render();
    } catch (e) {
      state.lastError = e;
      if (e instanceof Sheet.AuthError) banner(EXPIRED, loginAction);
      else if (!navigator.onLine) banner("Đang ngoại tuyến. Hiển thị dữ liệu lần đồng bộ gần nhất.");
      else banner("Không đọc được Google Sheet: " + esc(e.message || e) + ". Kiểm tra link sheet, tên tab và quyền truy cập.", settingsAction);
    } finally {
      state.loading = false; $("refreshBtn").classList.remove("spin"); updateStatus();
    }
  }

  function showDemo() {
    state.demo = true;
    state.model = Object.assign(Sheet.parse(window.DEMO_ROWS), { fetchedAt: Date.now() });
    render();
    banner("Đang hiển thị <strong>dữ liệu mẫu</strong>. Kết nối Google Sheet để xem số thật, tự cập nhật liên tục.", settingsAction);
  }

  // ---------- Tabs ----------
  const TITLES = { overview: "Tổng quan", assets: "Tài sản", debts: "Nợ", data: "Dữ liệu" };
  function setView(v) {
    if (!TITLES[v]) v = "overview";
    state.view = v;
    document.querySelectorAll(".view").forEach((el) => { el.hidden = el.dataset.view !== v; });
    document.querySelectorAll(".tabbar button").forEach((b) => {
      if (b.dataset.tab === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    $("viewTitle").textContent = TITLES[v];
    sessionStorage.setItem("mfp.view", v);
    scrollTo(0, 0);
    requestAnimationFrame(() => fitLabels($("view-" + v)));
  }
  document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.tab)));

  // ---------- Theme ----------
  function applyTheme(pref) {
    if (pref === "light" || pref === "dark") document.documentElement.dataset.theme = pref;
    else delete document.documentElement.dataset.theme;
    document.querySelectorAll("[data-theme-opt]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeOpt === (pref || "auto"))));
    const dark = pref === "dark" || (pref !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.querySelectorAll('meta[name="theme-color"]').forEach((mt) => mt.setAttribute("content", dark ? "#0b0b0b" : "#f4f4f5"));
  }
  document.querySelectorAll("[data-theme-opt]").forEach((b) => b.addEventListener("click", () => {
    localStorage.setItem("mfp.theme", b.dataset.themeOpt);
    applyTheme(b.dataset.themeOpt);
  }));

  // ---------- Settings ----------
  const dlg = $("settings");
  function openSettings() {
    const s = Sheet.getSettings();
    const f = $("settingsForm");
    f.sheet.value = s.sheetId ? `https://docs.google.com/spreadsheets/d/${s.sheetId}/edit` : "";
    f.tab.value = s.tab;
    f.clientId.value = s.clientId;
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
  }
  $("settingsBtn").addEventListener("click", openSettings);
  $("settingsForm").addEventListener("submit", (e) => {
    if (!e.submitter || e.submitter.value !== "save") return;
    const f = e.target;
    const next = { sheetId: Sheet.parseSheetId(f.sheet.value), tab: f.tab.value.trim() || CFG.SHEET_TAB, clientId: f.clientId.value.trim() };
    const prev = Sheet.getSettings();
    Sheet.saveSettings(next);
    if (!next.sheetId || !next.clientId) return;
    if (prev.sheetId !== next.sheetId || prev.tab !== next.tab) localStorage.removeItem("mfp.cache");
    if (Sheet.getToken() && prev.clientId === next.clientId) { state.demo = false; banner(null); refresh(); }
    else Sheet.startLogin(false);
  });
  $("logoutBtn").addEventListener("click", () => { Sheet.logout(); location.reload(); });
  $("refreshBtn").addEventListener("click", () => (state.demo ? openSettings() : refresh()));

  // ---------- Boot ----------
  applyTheme(localStorage.getItem("mfp.theme") || "auto");
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme(localStorage.getItem("mfp.theme") || "auto"));
  setView(sessionStorage.getItem("mfp.view") || "overview");
  addEventListener("resize", () => fitLabels($("view-" + state.view)));

  const redirect = Sheet.consumeRedirect();
  if (redirect && redirect.ok) sessionStorage.removeItem("mfp.silent");

  if (!Sheet.isConfigured()) {
    showDemo();
  } else {
    state.model = Sheet.cached();
    if (state.model) render();
    if (Sheet.getToken()) {
      refresh();
    } else if (Sheet.wasAuthed() && !redirect && !sessionStorage.getItem("mfp.silent")) {
      // Gia hạn phiên ngầm (không hỏi lại) khi mở app
      sessionStorage.setItem("mfp.silent", "1");
      Sheet.startLogin(true);
    } else {
      const soft = !redirect || ["interaction_required", "login_required", "consent_required", "account_selection_required"].includes(redirect.error);
      banner(soft ? (state.model ? EXPIRED : "Đăng nhập Google để đọc dữ liệu từ sheet của bạn.") : "Đăng nhập không thành công (" + esc(redirect.error) + ").", loginAction);
      if (!state.model) {
        $("view-overview").innerHTML = `<div class="card onboard"><h2>Chưa có dữ liệu</h2><p>Đăng nhập bằng tài khoản Google có quyền xem sheet.</p><button class="btn primary" id="obLogin" type="button">Đăng nhập Google</button></div>`;
        $("obLogin").addEventListener("click", () => Sheet.startLogin(false));
      }
    }
  }

  // Tự cập nhật: định kỳ khi app đang mở, và ngay khi quay lại app
  setInterval(() => {
    if (document.visibilityState === "visible" && !state.demo && Sheet.isConfigured() && Sheet.getToken()) refresh();
    else updateStatus();
  }, CFG.REFRESH_SECONDS * 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || state.demo || !Sheet.isConfigured()) return;
    if (!Sheet.getToken() && Sheet.wasAuthed()) { sessionStorage.removeItem("mfp.silent"); sessionStorage.setItem("mfp.silent", "1"); return Sheet.startLogin(true); }
    if (!state.model || Date.now() - (state.model.fetchedAt || 0) > 10000) refresh();
  });
  addEventListener("online", () => { if (!state.demo && Sheet.isConfigured()) refresh(); });
})();
