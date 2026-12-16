/**
 * Google Sheets: đăng nhập (OAuth implicit redirect, chạy tốt trong PWA trên iOS/Android),
 * đọc tab Master Sheet và chuyển thành model cho dashboard.
 * Token và cache chỉ lưu trong localStorage trên máy người dùng.
 */
(function () {
  "use strict";
  const CFG = window.APP_CONFIG;
  const LS = {
    settings: "mfp.settings",
    token: "mfp.token",
    cache: "mfp.cache",
    authed: "mfp.authed"
  };

  // ---------- Settings ----------
  function getSettings() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(LS.settings)) || {}; } catch (e) {}
    return {
      clientId: s.clientId || CFG.GOOGLE_CLIENT_ID || "",
      sheetId: s.sheetId || CFG.SHEET_ID || "",
      tab: s.tab || CFG.SHEET_TAB
    };
  }
  function saveSettings(s) { localStorage.setItem(LS.settings, JSON.stringify(s)); }
  function parseSheetId(input) {
    const m = String(input || "").match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
    return m ? m[1] : String(input || "").trim();
  }
  const isConfigured = () => { const s = getSettings(); return !!(s.clientId && s.sheetId); };

  // ---------- Auth ----------
  const redirectUri = () => location.origin + location.pathname;

  function startLogin(silent) {
    const s = getSettings();
    const state = Math.random().toString(36).slice(2);
    sessionStorage.setItem("mfp.state", state);
    const p = new URLSearchParams({
      client_id: s.clientId,
      redirect_uri: redirectUri(),
      response_type: "token",
      scope: CFG.SCOPE,
      include_granted_scopes: "true",
      state
    });
    if (silent) p.set("prompt", "none");
    location.assign("https://accounts.google.com/o/oauth2/v2/auth?" + p.toString());
  }

  /** Đọc token trả về trên URL (#access_token=...) sau khi Google redirect lại. */
  function consumeRedirect() {
    if (!location.hash || location.hash.length < 2) return null;
    const h = new URLSearchParams(location.hash.slice(1));
    if (!h.has("access_token") && !h.has("error")) return null;
    history.replaceState(null, "", location.pathname + location.search);
    const expected = sessionStorage.getItem("mfp.state");
    if (h.get("state") !== expected) return { error: "state_mismatch" };
    if (h.has("error")) return { error: h.get("error") };
    const tok = { access_token: h.get("access_token"), exp: Date.now() + (Number(h.get("expires_in") || 3600) - 60) * 1000 };
    localStorage.setItem(LS.token, JSON.stringify(tok));
    localStorage.setItem(LS.authed, "1");
    return { ok: true };
  }

  function getToken() {
    try {
      const t = JSON.parse(localStorage.getItem(LS.token));
      if (t && t.access_token && t.exp > Date.now()) return t.access_token;
    } catch (e) {}
    return null;
  }
  const wasAuthed = () => localStorage.getItem(LS.authed) === "1";

  function logout() {
    const t = getToken();
    if (t) fetch("https://oauth2.googleapis.com/revoke?token=" + encodeURIComponent(t), { method: "POST" }).catch(() => {});
    [LS.token, LS.authed, LS.cache].forEach((k) => localStorage.removeItem(k));
  }

  // ---------- Fetch ----------
  class AuthError extends Error {}

  async function fetchRaw() {
    const s = getSettings();
    const token = getToken();
    if (!token) throw new AuthError("no_token");
    const range = encodeURIComponent(`'${s.tab}'!A1:Z200`);
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(s.sheetId)}/values/${range}?valueRenderOption=UNFORMATTED_VALUE`;
    const res = await fetch(url, { headers: { Authorization: "Bearer " + token }, cache: "no-store" });
    if (res.status === 401) { localStorage.removeItem(LS.token); throw new AuthError("expired"); }
    if (!res.ok) {
      let msg = res.status + "";
      try { msg = (await res.json()).error.message || msg; } catch (e) {}
      throw new Error(msg);
    }
    const json = await res.json();
    return json.values || [];
  }

  // ---------- Parse Master Sheet layout ----------
  const isNum = (v) => typeof v === "number" && isFinite(v);
  const str = (v) => (typeof v === "string" ? v.trim() : "");

  function groupOf(name) {
    const n = name.toLowerCase();
    if (/tiền gửi|tiết kiệm|deposit|saving/.test(n)) return "deposit";
    if (/vàng|gold/.test(n)) return "gold";
    if (/crypto|btc|eth|usdt/.test(n)) return "crypto";
    if (/tcbs|ssi|vps|vnd|cổ phiếu|chứng khoán|stock|dca/.test(n)) return "stock";
    if (/dcds|vcbf|bcf|quỹ|fund|etf/.test(n)) return "fund";
    return "other";
  }

  function kindOf(title) {
    const t = title.toLowerCase();
    if (/cho vay/.test(t)) return "lend";
    if (/nợ|dept|debt|vay/.test(t)) return /thẻ|card|td\b/.test(t) ? "card" : "debt";
    return "invest";
  }

  function parse(rows) {
    // Dòng tiêu đề các nhóm: dòng có "Tài khoản đầu tư" (mặc định dòng 5)
    let h = rows.findIndex((r) => r && r.some((c) => /tài khoản đầu tư/i.test(str(c))));
    if (h < 0) h = 4;
    const header = rows[h] || [];

    // Các cặp nhãn/giá trị phía trên dòng tiêu đề (Balance, Total Asset, End of 2026, ...)
    const kv = [];
    for (let r = 0; r < h; r++) {
      const row = rows[r] || [];
      for (let c = 0; c < row.length; c++) {
        if (str(row[c]) && isNum(row[c + 1])) kv.push({ label: str(row[c]), value: row[c + 1], note: str(row[c + 2]) });
      }
    }
    const pick = (re) => kv.find((k) => re.test(k.label));

    // Các nhóm: ô có chữ trên dòng tiêu đề, giá trị ở cột kế bên
    const sections = [];
    for (let c = 0; c < header.length; c++) {
      const title = str(header[c]);
      if (!title || isNum(header[c])) continue;
      const items = [];
      for (let r = h + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const name = str(row[c]);
        if (name && isNum(row[c + 1])) items.push({ name, value: row[c + 1], group: groupOf(name) });
      }
      const sumItems = items.reduce((a, it) => a + it.value, 0);
      sections.push({ title, kind: kindOf(title), total: isNum(header[c + 1]) ? header[c + 1] : sumItems, items });
    }

    const sumKind = (k) => sections.filter((s) => s.kind === k).reduce((a, s) => a + s.total, 0);
    const assetCalc = sumKind("invest") + sumKind("lend");
    const debtCalc = sumKind("debt") + sumKind("card");

    const asset = pick(/total asset|tổng tài sản/i);
    const debt = pick(/total de(p|b)t|tổng nợ/i);
    const bal = pick(/^balance|tài sản ròng/i);
    const target = pick(/end of|mục tiêu/i);
    const diff = pick(/^diff|chênh/i);

    const totalAsset = asset ? asset.value : assetCalc;
    const totalDebt = debt ? debt.value : debtCalc;
    const balance = bal ? bal.value : totalAsset - totalDebt;

    return {
      totalAsset, totalDebt, balance,
      target: target ? { label: target.label, value: target.value, note: target.note } : null,
      diff: diff ? diff.value : target ? balance - target.value : null,
      note: (target && target.note) || "",
      sections,
      kv
    };
  }

  async function load() {
    const rows = await fetchRaw();
    const model = parse(rows);
    model.fetchedAt = Date.now();
    localStorage.setItem(LS.cache, JSON.stringify(model));
    return model;
  }

  function cached() {
    try { return JSON.parse(localStorage.getItem(LS.cache)); } catch (e) { return null; }
  }

  window.Sheet = {
    getSettings, saveSettings, parseSheetId, isConfigured,
    startLogin, consumeRedirect, getToken, wasAuthed, logout,
    load, cached, parse, AuthError
  };
})();
