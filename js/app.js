import { store } from "./store.js";
import { STUDENT_NAME } from "./config.js";
import { SUBJECTS, ROADMAP, DEFAULT_SCHEDULE, EXAM_DATE } from "./roadmap.js";

// ================= Tiện ích =================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = n => String(n).padStart(2, "0");
const ds = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const today = () => ds(new Date());
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ds(d); };
const DOW = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const viDate = s => { const d = parse(s); return `${DOW[d.getDay()]}, ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`; };
const shortDate = s => { const d = parse(s); return `${d.getDate()}/${d.getMonth() + 1}`; };
const fmtTime = iso => { if (!iso) return ""; const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())} ${d.getDate()}/${d.getMonth() + 1}`; };
const num = x => (Math.round(x * 100) / 100).toString().replace(".", ",");
const subjPill = s => `<span class="pill ${s}">${esc(SUBJECTS[s]?.name || s)}</span>`;
const math = el => { try { window.renderMathInElement?.(el, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false }); } catch { } };
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }, del(k) { try { localStorage.removeItem(k); } catch { } } };
const app = () => $("#app");
const dlg = (html) => { $("#dlgBody").innerHTML = html + `<div class="mt"><button class="btn ghost" onclick="document.getElementById('dlg').close()">Đóng</button></div>`; math($("#dlgBody")); $("#dlg").showModal(); };
window.__zoom = src => dlg(`<img src="${src}" style="width:100%">`);

// ================= Trạng thái =================
const S = { cfg: null, lessons: [], progress: {}, days: {}, wrong: [], role: null };
const DEFAULT_CFG = { startDate: "2026-11-30", schedule: DEFAULT_SCHEDULE, pauses: [], ntfyTopic: "" };

async function loadCore() {
  const cfg = await store.get("config", "main");
  S.cfg = { ...DEFAULT_CFG, ...(cfg || {}) };
  S.lessons = (await store.list("lessons")).sort((a, b) => (a.subject + String(a.order).padStart(4, "0")).localeCompare(b.subject + String(b.order).padStart(4, "0")));
  S.progress = {};
  for (const p of await store.list("progress")) S.progress[p.id] = new Set(p.done || []);
  for (const k of Object.keys(SUBJECTS)) S.progress[k] ||= new Set();
  S.days = {};
  for (const d of await store.list("days")) S.days[d.id] = d;
  S.wrong = await store.list("wrong");
}

const subjectOf = date => {
  if (date < S.cfg.startDate) return null;
  if ((S.cfg.pauses || []).some(p => date >= p.from && date <= p.to)) return null;
  return S.cfg.schedule[parse(date).getDay()] || null;
};
const pauseOf = date => (S.cfg.pauses || []).find(p => date >= p.from && date <= p.to);
const isDone = date => S.days[date]?.status === "done";
const nextLesson = subj => S.lessons.filter(l => l.subject === subj && !S.progress[subj].has(l.id)).sort((a, b) => a.order - b.order)[0] || null;
const lessonById = id => S.lessons.find(l => l.id === id);

function missedDates(lookback = 21) {
  const out = []; const t = today();
  let d = addDays(t, -lookback); if (d < S.cfg.startDate) d = S.cfg.startDate;
  for (; d < t; d = addDays(d, 1)) if (subjectOf(d) && !isDone(d)) out.push(d);
  return out;
}
function streak() {
  let n = 0; let d = today();
  if (!(subjectOf(d) && isDone(d))) d = addDays(d, -1);
  for (let i = 0; i < 400 && d >= S.cfg.startDate; i++, d = addDays(d, -1)) {
    if (!subjectOf(d)) continue;
    if (isDone(d) && !S.days[d].madeUp) n++; else break;
  }
  return n;
}
const daysToExam = () => Math.ceil((parse(EXAM_DATE) - parse(today())) / 864e5);

async function notify(msg, tags = "books") {
  const t = (S.cfg.ntfyTopic || "").trim(); if (!t) return;
  try { await fetch("https://ntfy.sh/" + encodeURIComponent(t), { method: "POST", body: msg, headers: { Title: "Hoc tap - " + STUDENT_NAME, Tags: tags } }); } catch { }
}

// ================= Khởi động =================
async function boot() {
  try { await store.init(); } catch (e) { app().innerHTML = `<div class="role"><div class="banner bad">Không kết nối được máy chủ: ${esc(e.message)}</div></div>`; return; }
  if (store.mode === "demo") await seedIfEmpty();
  const role = LS.get("role", null);
  if (role === "student") return enterStudent();
  if (role === "admin") return enterAdmin();
  renderRole();
}

async function seedIfEmpty(force = false) {
  const have = new Set((await store.list("lessons")).map(l => l.id));
  let idx = []; try { idx = await (await fetch("packs/index.json", { cache: "no-store" })).json(); } catch { }
  let added = 0;
  for (const f of idx) {
    let pack; try { pack = await (await fetch("packs/" + f, { cache: "no-store" })).json(); } catch { continue; }
    for (const l of pack.lessons || []) if (force || !have.has(l.id)) { await store.set("lessons", l.id, l, false); added++; }
  }
  return added;
}

function renderRole() {
  app().innerHTML = `<div class="role">
    <div class="logo" style="justify-content:center;font-size:22px"><i>📘</i> Góc học tập của ${esc(STUDENT_NAME)}</div>
    <p class="center muted">Mỗi tối một môn. Học đều, thi chắc.</p>
    ${store.mode === "demo" ? `<div class="banner warn small">Đang chạy CHẾ ĐỘ THỬ: dữ liệu chỉ lưu trên trình duyệt này.</div>` : ""}
    <button class="btn" id="bS">Em là ${esc(STUDENT_NAME)} – vào học</button>
    <button class="btn ghost" id="bA">Anh – quản lý</button></div>`;
  $("#bS").onclick = () => { LS.set("role", "student"); enterStudent(); };
  $("#bA").onclick = () => { LS.set("role", "admin"); enterAdmin(); };
}

// ================= HỌC SINH =================
let studentTab = "today";
async function enterStudent() {
  S.role = "student";
  app().innerHTML = `<div class="role center muted">Đang tải…</div>`;
  try { await store.signInStudent(); await loadCore(); }
  catch (e) { app().innerHTML = `<div class="role"><div class="banner bad">Lỗi: ${esc(e.message)}</div></div>`; return; }
  const doing = Object.values(S.days).find(d => d.status === "doing" && LS.get("active", null)?.date === d.id);
  if (doing) return startSession(doing.id, doing.subject, !!doing.madeUp);
  renderStudent();
}

function shell(tabs, active, body, who) {
  return `<header class="top"><div class="logo"><i>📘</i> Học cùng ${esc(STUDENT_NAME)}</div>
    <div class="row small muted">${who}</div></header>
    <nav class="tabs">${tabs.map(([k, v]) => `<button class="tab ${k === active ? "on" : ""}" data-tab="${k}">${v}</button>`).join("")}</nav>
    <main class="wrap">${body}</main>`;
}

function renderStudent() {
  const tabs = [["today", "Hôm nay"], ["road", "Lộ trình"], ["hist", "Kết quả của em"]];
  let body = "";
  if (studentTab === "today") body = studentToday();
  if (studentTab === "road") body = roadmapView();
  if (studentTab === "hist") body = `<div id="hist" class="card muted">Đang tải…</div>`;
  app().innerHTML = shell(tabs, studentTab, body, `<a href="#" id="sw">Đổi người dùng</a>`);
  $$(".tab").forEach(b => b.onclick = () => { studentTab = b.dataset.tab; renderStudent(); });
  $("#sw").onclick = e => { e.preventDefault(); LS.del("role"); renderRole(); };
  $$("[data-start]").forEach(b => b.onclick = () => startSession(b.dataset.start, b.dataset.subj, b.dataset.made === "1"));
  $$("[data-upload]").forEach(inp => inp.onchange = () => uploadEssay(inp));
  if (studentTab === "hist") studentHistory();
  math(app());
}

function lessonCard(l, poolN, date, subj, made) {
  const isTest = l?.kind === "test";
  const qn = l ? l.questions.length : 0;
  return `<div class="row" style="justify-content:space-between"><div>${subjPill(subj)} ${isTest ? '<span class="pill bad">KIỂM TRA ĐỊNH KÌ</span>' : ""}</div>
    <span class="muted small">${l ? `${l.timeLimitMin} phút` : ""}</span></div>
    <h2 style="margin-top:8px">${l ? esc(l.title) : "Ôn lại các câu sai"}</h2>
    ${l ? `<div class="muted small">${esc(l.chapter || "")}</div>` : ""}
    <p class="muted">${qn} câu${poolN ? ` + <b>${poolN} câu sai lần trước</b>` : ""}${l?.essays?.length ? ` + ${l.essays.length} bài tự luận (chụp ảnh nộp)` : ""}</p>
    ${isTest ? `<div class="banner warn small">Bài kiểm tra bắt buộc <b>bật camera</b> và <b>toàn màn hình</b>. Thoát toàn màn hình, chuyển tab hoặc tắt camera đều bị ghi là gian lận và báo cho anh. Vi phạm 3 lần thì bài tự nộp.</div>` : ""}
    ${l?.remember ? `<details class="remember"><summary>Cần nhớ trước khi làm</summary><div>${l.remember}</div></details>` : ""}
    <button class="btn" data-start="${date}" data-subj="${subj}" data-made="${made ? 1 : 0}">${made ? "Làm bù ngay" : "Bắt đầu làm bài"}</button>`;
}

function studentToday() {
  const t = today(); const subj = subjectOf(t); const day = S.days[t];
  const st = streak(); const missed = missedDates();
  let main = "";
  if (!subj) {
    const p = pauseOf(t);
    main = `<div class="card"><h2>Hôm nay nghỉ 🎉</h2><p class="muted">${p ? esc(p.reason || "Anh cho nghỉ") : (t < S.cfg.startDate ? "Lộ trình bắt đầu từ " + viDate(S.cfg.startDate) : "Chủ nhật nghỉ ngơi, mai học tiếp.")}</p></div>`;
  } else if (day?.status === "done") {
    const l = lessonById(day.lessonId);
    const needPhoto = (l?.essays?.length || 0) > 0;
    main = `<div class="card"><div class="row">${subjPill(subj)}<span class="pill ok">Đã nộp</span></div>
      <h2 style="margin-top:8px">Hôm nay em được <span style="color:var(--brand)">${num(day.score10)}/10</span></h2>
      <p class="muted">${esc(l?.title || "Ôn câu sai")}. Câu sai sẽ quay lại ở buổi ${esc(SUBJECTS[subj].name)} sau.</p>
      ${needPhoto ? essayBlock(l, t, day) : ""}
      <button class="btn ghost sm" id="seeRes">Xem lại bài làm</button></div>`;
    setTimeout(() => { const b = $("#seeRes"); if (b) b.onclick = () => showAttemptOf(t); }, 0);
  } else {
    const l = day?.lessonId ? lessonById(day.lessonId) : nextLesson(subj);
    const poolN = l?.kind === "test" ? 0 : Math.min(5, S.wrong.filter(w => w.subject === subj).length);
    main = `<div class="card">${(!l && !poolN) ? `<h2>Chưa có bài mới môn ${esc(SUBJECTS[subj].name)}</h2><p class="muted">Em nhắn anh soạn thêm bài nhé. Hôm nay vẫn tính là đã học.</p>` : lessonCard(l, poolN, t, subj, false)}</div>`;
  }
  const debts = missed.length ? `<div class="card"><h3>Bài còn nợ (${missed.length})</h3><p class="muted small">Ngày bỏ học hiện đỏ trên bảng của anh. Làm bù để xoá nợ.</p>
    <table>${missed.map(d => `<tr><td>${viDate(d)}</td><td>${subjPill(subjectOf(d))}</td><td style="text-align:right"><button class="btn sm" data-start="${d}" data-subj="${subjectOf(d)}" data-made="1">Làm bù</button></td></tr>`).join("")}</table></div>` : "";
  // các ngày chưa có ảnh tự luận
  const noPhoto = Object.values(S.days).filter(d => d.status === "done" && d.id !== t && (lessonById(d.lessonId)?.essays?.length || 0) > 0 && !(d.photos > 0)).slice(-5);
  const photoDebt = noPhoto.length ? `<div class="card"><h3>Chưa nộp ảnh tự luận</h3>${noPhoto.map(d => `<div class="mt">${viDate(d.id)} – ${esc(lessonById(d.lessonId)?.title || "")}${essayBlock(lessonById(d.lessonId), d.id, d)}</div>`).join("")}</div>` : "";
  return `<div class="grid g4" style="margin-bottom:14px">
      <div class="stat"><b>${st} 🔥</b><span>ngày học liên tục</span></div>
      <div class="stat"><b>${missed.length}</b><span>buổi đang nợ</span></div>
      <div class="stat"><b>${S.wrong.length}</b><span>câu sai cần làm lại</span></div>
      <div class="stat"><b>${daysToExam()}</b><span>ngày đến kì thi tốt nghiệp</span></div></div>
    <p class="muted">${viDate(t)}</p>${main}${debts}${photoDebt}`;
}

function essayBlock(l, date, day) {
  if (!l?.essays?.length) return "";
  return `<div class="remember"><b>Tự luận – làm ra vở, chụp ảnh nộp</b>
    ${l.essays.map((e, i) => `<div class="mt"><b>Bài ${i + 1}.</b> ${e.prompt}</div>`).join("")}
    <div class="mt small muted">Đã nộp: ${day?.photos || 0} ảnh</div>
    <label class="btn sm mt" style="display:inline-block">Chọn ảnh bài làm<input type="file" accept="image/*" multiple hidden data-upload="${date}" data-lesson="${l.id}"></label></div>`;
}

async function compressImage(file, maxW = 1600) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  let q = 0.72, w = Math.min(maxW, img.width);
  for (let k = 0; k < 6; k++) {
    const c = document.createElement("canvas"); c.width = w; c.height = Math.round(img.height * w / img.width);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", q);
    if (url.length < 900000) return url;
    q -= 0.1; w = Math.round(w * 0.85);
  }
  throw new Error("Ảnh quá lớn");
}

async function uploadEssay(inp) {
  const date = inp.dataset.upload, lessonId = inp.dataset.lesson;
  const files = [...inp.files]; if (!files.length) return;
  inp.closest("label").textContent = "Đang tải ảnh lên…";
  let n = S.days[date]?.photos || 0;
  for (const f of files) {
    try {
      const image = await compressImage(f);
      await store.add("submissions", { date, lessonId, subject: lessonById(lessonId)?.subject || "", image, createdAt: new Date().toISOString(), graded: false });
      n++;
    } catch (e) { alert("Không tải được ảnh: " + e.message); }
  }
  await store.set("days", date, { photos: n });
  S.days[date] = { ...(S.days[date] || {}), photos: n };
  notify(`${STUDENT_NAME} vừa nộp ${files.length} ảnh tự luận (${shortDate(date)}).`, "camera");
  renderStudent();
}

// ---------- Làm bài ----------
let RUN = null; // phiên đang làm

async function startSession(date, subj, madeUp) {
  let day = S.days[date];
  let lesson = day?.status === "doing" && day.lessonId ? lessonById(day.lessonId) : nextLesson(subj);
  if (day?.status === "doing" && !day.lessonId) lesson = null;
  const poolIds = day?.status === "doing" ? (day.poolIds || []) :
    (lesson?.kind === "test" ? [] : S.wrong.filter(w => w.subject === subj).sort((a, b) => (a.addedAt || "").localeCompare(b.addedAt || "")).slice(0, 5).map(w => w.id));
  if (!lesson && !poolIds.length) {
    await store.set("days", date, { subject: subj, status: "done", score10: 10, lessonId: null, madeUp, submittedAt: new Date().toISOString(), note: "Không có bài" });
    await loadCore(); return renderStudent();
  }
  const def = { date, subject: subj, lessonId: lesson?.id || null, poolIds, madeUp };
  if (lesson?.kind === "test" && day?.status !== "doing") return proctorPrecheck(def, lesson);
  if (lesson?.kind === "test" && day?.status === "doing") return proctorPrecheck(def, lesson, true);
  await beginRun(def, lesson);
}

async function beginRun(def, lesson, proctor = null) {
  let day = S.days[def.date];
  if (day?.status !== "doing") {
    const startedAt = new Date().toISOString();
    await store.set("days", def.date, { subject: def.subject, lessonId: def.lessonId, poolIds: def.poolIds, madeUp: !!def.madeUp, status: "doing", startedAt });
    day = S.days[def.date] = { id: def.date, ...(S.days[def.date] || {}), subject: def.subject, lessonId: def.lessonId, poolIds: def.poolIds, madeUp: !!def.madeUp, status: "doing", startedAt };
  }
  LS.set("active", { date: def.date });
  const pool = def.poolIds.map(id => S.wrong.find(w => w.id === id)).filter(Boolean).map(w => ({ ...w.q, _poolId: w.id }));
  const items = [...(lesson?.questions || []).map(q => shuffleQ({ ...q, _key: (lesson.id + "__" + q.id), _orig: q }, def.date)),
    ...pool.map(q => shuffleQ({ ...q, _key: q._poolId, _pool: true, _orig: S.wrong.find(w => w.id === q._poolId)?.q }, def.date))];
  const limitMin = lesson?.timeLimitMin || Math.max(10, pool.length * 3);
  RUN = { def, lesson, items, deadline: new Date(day.startedAt).getTime() + limitMin * 60000, answers: LS.get("ans_" + def.date, {}), proctor, cheat: 0, submitting: false };
  renderRun();
}

// Xáo thứ tự đáp án trắc nghiệm (cố định theo ngày để tải lại trang vẫn giữ nguyên)
function seededPerm(n, seedStr) {
  let h = 2166136261; for (const c of seedStr) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; };
  const p = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p;
}
const applyPerm = (q, perm) => ({ ...q, options: perm.map(i => q.options[i]), answer: perm.indexOf(q.answer), _perm: perm });
function shuffleQ(q, seed) {
  if (q.type !== "mcq" || q.noShuffle || q.options.every(o => /^[A-D]$/.test(String(o).trim()))) return q;
  return applyPerm(q, seededPerm(q.options.length, seed + "|" + q._key));
}

function renderRun() {
  const { lesson, items, def } = RUN;
  const groups = [["mcq", "Phần I. Trắc nghiệm nhiều lựa chọn"], ["tf", "Phần II. Đúng – sai"], ["short", "Phần III. Trả lời ngắn"]];
  let n = 0, html = "";
  for (const [type, title] of groups) {
    const qs = items.filter(q => q.type === type && !q._pool); if (!qs.length) continue;
    html += `<div class="sec">${title}</div>` + qs.map(q => qHTML(q, ++n)).join("");
  }
  const pool = items.filter(q => q._pool);
  if (pool.length) html += `<div class="sec">Câu sai lần trước – làm lại</div>` + pool.map(q => `<div class="pool">${qHTML(q, ++n)}</div>`).join("");
  app().innerHTML = `<div class="timerbar"><div class="wrap"><div>${subjPill(def.subject)} <b>${esc(lesson?.title || "Ôn câu sai")}</b>${def.madeUp ? ' <span class="pill warn">Làm bù ' + shortDate(def.date) + "</span>" : ""}</div>
    <div class="row"><span class="clock" id="clock">--:--</span><button class="btn sm" id="submit">Nộp bài</button></div></div></div>
    <main class="wrap"><div class="card">${lesson?.remember ? `<details class="remember"><summary>Cần nhớ</summary>${lesson.remember}</details>` : ""}${html}
    <div class="mt"><button class="btn" id="submit2">Nộp bài</button></div></div></main>`;
  // gắn sự kiện
  $$("input[data-q]").forEach(inp => {
    const save = () => { const k = inp.dataset.q; const t = inp.dataset.t;
      if (t === "mcq") RUN.answers[k] = Number(inp.value);
      else if (t === "tf") { RUN.answers[k] = RUN.answers[k] || {}; RUN.answers[k][inp.dataset.i] = inp.value === "1"; }
      else RUN.answers[k] = inp.value;
      LS.set("ans_" + def.date, RUN.answers);
      if (t === "mcq") $$(`input[data-q="${k}"]`).forEach(x => x.closest(".opt").classList.toggle("sel", x.checked));
    };
    inp.addEventListener(inp.type === "text" ? "input" : "change", save);
  });
  $("#submit").onclick = $("#submit2").onclick = () => submitRun(false);
  math(app());
  tick(); clearInterval(RUN.timer); RUN.timer = setInterval(tick, 1000);
  if (RUN.proctor) RUN.proctor.attach();
}

function qHTML(q, n) {
  const k = q._key, a = RUN.answers[k];
  let body = "";
  if (q.type === "mcq") body = `<div class="opts">${q.options.map((o, i) => `<label class="opt ${a === i ? "sel" : ""}"><input type="radio" name="${k}" value="${i}" data-q="${k}" data-t="mcq" ${a === i ? "checked" : ""}><span><b>${"ABCD"[i]}.</b> ${o}</span></label>`).join("")}</div>`;
  if (q.type === "tf") body = `<table class="tf mt"><tr><th>Phát biểu</th><th>Đúng</th><th>Sai</th></tr>${q.items.map((it, i) => `<tr><td>${"abcd"[i]}) ${it.text}</td>
      <td><input type="radio" name="${k}_${i}" value="1" data-q="${k}" data-t="tf" data-i="${i}" ${a?.[i] === true ? "checked" : ""}></td>
      <td><input type="radio" name="${k}_${i}" value="0" data-q="${k}" data-t="tf" data-i="${i}" ${a?.[i] === false ? "checked" : ""}></td></tr>`).join("")}</table>`;
  if (q.type === "short") body = `<div class="mt row"><span class="muted">Đáp số:</span><input type="text" class="shortin" data-q="${k}" data-t="short" value="${esc(a ?? "")}" autocomplete="off" spellcheck="false"></div>`;
  return `<div class="q"><div><span class="qn">Câu ${n}.</span>${q.prompt}</div>${q.figure ? `<div class="fig">${q.figure}</div>` : ""}${body}</div>`;
}

function tick() {
  if (!RUN) return;
  const left = Math.max(0, RUN.deadline - Date.now());
  const m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
  const c = $("#clock"); if (c) { c.textContent = `${pad(m)}:${pad(s)}`; c.classList.toggle("low", left < 5 * 60000); }
  if (left <= 0 && !RUN.submitting) submitRun(true, "Hết giờ");
}

// ---------- Chấm ----------
const TF_PTS = [0, 0.1, 0.25, 0.5, 1];
const norm = s => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[’']/g, "'").replace(/\.$/, "");
function asNum(s) { const t = norm(s).replace(/\s/g, "").replace(",", "."); return /^[-+]?\d*\.?\d+$/.test(t) ? parseFloat(t) : null; }
function grade(q, a) {
  if (q.type === "mcq") return { pts: a === q.answer ? 0.25 : 0, max: 0.25, ok: a === q.answer };
  if (q.type === "tf") { const c = q.items.filter((it, i) => a?.[i] === it.answer).length; return { pts: TF_PTS[c], max: 1, ok: c === q.items.length, nRight: c }; }
  const alts = String(q.answer).split("|");
  const ok = alts.some(x => { const nx = asNum(x), na = asNum(a); if (nx !== null && na !== null) return Math.abs(nx - na) <= (q.tol ?? 1e-9); return norm(x) === norm(a); });
  return { pts: ok ? 0.25 : 0, max: 0.25, ok };
}

async function submitRun(auto, reason = "") {
  if (!RUN || RUN.submitting) return;
  if (!auto) {
    const blank = RUN.items.filter(q => { const a = RUN.answers[q._key]; return q.type === "tf" ? !(a && Object.keys(a).length === q.items.length) : (a === undefined || a === ""); }).length;
    if (!confirm(blank ? `Còn ${blank} câu chưa làm xong. Vẫn nộp bài?` : "Nộp bài?")) return;
  }
  RUN.submitting = true; clearInterval(RUN.timer);
  const { def, lesson, items, answers } = RUN;
  let pts = 0, max = 0; const results = {};
  for (const q of items) { const g = grade(q, answers[q._key]); pts += g.pts; max += g.max; results[q._key] = g.ok; }
  const score10 = max ? Math.round(pts / max * 1000) / 100 : 0;
  const now = new Date().toISOString(); const startedAt = S.days[def.date]?.startedAt;
  if (RUN.proctor) RUN.proctor.stop();
  app().innerHTML = `<div class="role center muted">Đang nộp bài…</div>`;
  try {
    const attempt = { date: def.date, subject: def.subject, lessonId: def.lessonId, kind: lesson?.kind || "review", startedAt, submittedAt: now,
      durationSec: Math.round((Date.parse(now) - Date.parse(startedAt)) / 1000), answers, results, score10, autoSubmitted: !!auto, autoReason: reason, cheatCount: RUN.cheat || 0, madeUp: !!def.madeUp,
      items: items.map(q => ({ key: q._key, pool: !!q._pool, ...(q._perm ? { perm: q._perm } : {}) })) };
    const attemptId = await store.add("attempts", attempt);
    await store.set("days", def.date, { status: "done", score10, attemptId, submittedAt: now, cheatCount: RUN.cheat || 0 });
    if (lesson) { S.progress[def.subject].add(lesson.id); await store.set("progress", def.subject, { done: [...S.progress[def.subject]] }); }
    for (const q of items) {
      if (q._pool) {
        const w = S.wrong.find(x => x.id === q._key);
        if (results[q._key]) await store.del("wrong", q._key);
        else await store.set("wrong", q._key, { tries: (w?.tries || 1) + 1, lastWrong: now });
      } else if (!results[q._key]) {
        await store.set("wrong", q._key, { subject: def.subject, lessonId: lesson.id, q: q._orig, addedAt: now, tries: 1 }, false);
      }
    }
    LS.del("ans_" + def.date); LS.del("active");
    notify(`${STUDENT_NAME} nộp bài ${SUBJECTS[def.subject].name}${def.madeUp ? " (làm bù " + shortDate(def.date) + ")" : ""}: ${num(score10)}/10.${auto ? " Tự nộp: " + reason : ""}${RUN.cheat ? " Vi phạm: " + RUN.cheat + " lần." : ""}`, RUN.cheat ? "warning" : "white_check_mark");
    const r = RUN; RUN = null;
    await loadCore();
    showResult({ ...attempt, id: attemptId }, r.items, lesson);
  } catch (e) {
    RUN.submitting = false; app().innerHTML = `<div class="role"><div class="banner bad">Nộp bài lỗi: ${esc(e.message)}. Kiểm tra mạng rồi bấm lại.</div><button class="btn" id="retry">Nộp lại</button></div>`;
    $("#retry").onclick = () => submitRun(true, reason || "Nộp lại sau lỗi");
  }
}

function reviewHTML(items, answers, results) {
  let n = 0;
  return items.map(q => {
    n++; const a = answers?.[q._key ?? q.key]; const ok = results?.[q._key ?? q.key];
    let body = "";
    if (q.type === "mcq") body = `<div class="opts">${q.options.map((o, i) => `<div class="opt ${i === q.answer ? "right" : (a === i ? "wrongsel" : "")}"><span><b>${"ABCD"[i]}.</b> ${o}</span></div>`).join("")}</div>`;
    if (q.type === "tf") body = `<table class="tf mt"><tr><th>Phát biểu</th><th>Em chọn</th><th>Đáp án</th></tr>${q.items.map((it, i) => `<tr><td>${"abcd"[i]}) ${it.text}</td><td>${a?.[i] === undefined ? "–" : (a[i] ? "Đ" : "S")}</td><td><b style="color:${a?.[i] === it.answer ? "var(--ok)" : "var(--bad)"}">${it.answer ? "Đ" : "S"}</b></td></tr>`).join("")}</table>`;
    if (q.type === "short") body = `<p>Em ghi: <b>${esc(a ?? "(bỏ trống)")}</b> · Đáp án: <b>${esc(String(q.answer).split("|")[0])}</b></p>`;
    return `<div class="q ${q._pool || q.pool ? "pool" : ""}"><div class="verdict ${ok ? "ok" : "bad"}">${ok ? "✓ Đúng" : "✗ Sai – câu này sẽ quay lại buổi sau"}</div>
      <div><span class="qn">Câu ${n}.</span>${q.prompt}</div>${q.figure ? `<div class="fig">${q.figure}</div>` : ""}${body}${q.explain ? `<div class="explain"><b>Lời giải:</b> ${q.explain}</div>` : ""}</div>`;
  }).join("");
}

function showResult(att, items, lesson) {
  const wrongN = items.filter(q => !att.results[q._key]).length;
  app().innerHTML = `<main class="wrap"><div class="card center"><div class="muted">${subjPill(att.subject)} ${esc(lesson?.title || "Ôn câu sai")}</div>
    <div class="big mt">${num(att.score10)}/10</div><p class="muted">${wrongN ? `Sai ${wrongN} câu – xem lời giải bên dưới, các câu này sẽ quay lại buổi sau.` : "Đúng hết, giỏi lắm!"}</p>
    ${att.autoSubmitted ? `<div class="banner warn">Bài tự nộp: ${esc(att.autoReason)}</div>` : ""}
    ${lesson?.essays?.length ? essayBlock(lesson, att.date, S.days[att.date]) : ""}
    <button class="btn" id="home">Về trang chính</button></div>
    <div class="card">${reviewHTML(items, att.answers, att.results)}</div></main>`;
  $("#home").onclick = () => { studentTab = "today"; renderStudent(); };
  $$("[data-upload]").forEach(inp => inp.onchange = () => uploadEssay(inp));
  math(app());
}

async function showAttemptOf(date) {
  const d = S.days[date]; if (!d?.attemptId) return;
  const att = (await store.list("attempts")).find(a => a.id === d.attemptId); if (!att) return;
  const items = rebuildItems(att);
  dlg(`<h3>${viDate(date)} – ${num(att.score10)}/10</h3>${reviewHTML(items, att.answers, att.results)}`);
}
function rebuildItems(att) {
  return (att.items || []).map(it => { const q = rebuildOne(it); return q && it.perm ? applyPerm(q, it.perm) : q; }).filter(Boolean);
}
function rebuildOne(it) {
  return [it].map(it => {
    if (it.pool) { const w = S.wrong.find(x => x.id === it.key); if (w) return { ...w.q, key: it.key, pool: true };
      const [lid, qid] = it.key.split("__"); const q = lessonById(lid)?.questions.find(x => x.id === qid); return q ? { ...q, key: it.key, pool: true } : null; }
    const [lid, qid] = it.key.split("__"); const q = lessonById(lid)?.questions.find(x => x.id === qid);
    return q ? { ...q, key: it.key } : null;
  })[0] || null;
}

async function studentHistory() {
  const atts = (await store.list("attempts")).sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || ""));
  $("#hist").innerHTML = atts.length ? `<h3>Các bài đã làm</h3><table><tr><th>Ngày</th><th>Môn</th><th>Bài</th><th>Điểm</th><th></th></tr>${atts.map(a => `<tr><td>${shortDate(a.date)}${a.madeUp ? " (bù)" : ""}</td><td>${subjPill(a.subject)}</td><td>${esc(lessonById(a.lessonId)?.title || "Ôn câu sai")}</td><td><b>${num(a.score10)}</b></td><td><button class="btn ghost sm" data-att="${a.id}">Xem</button></td></tr>`).join("")}</table>` : `<p class="muted">Chưa có bài nào.</p>`;
  $$("[data-att]").forEach(b => b.onclick = () => { const a = atts.find(x => x.id === b.dataset.att); dlg(`<h3>${viDate(a.date)} – ${num(a.score10)}/10</h3>${reviewHTML(rebuildItems(a), a.answers, a.results)}`); });
}

// ---------- Giám sát bài kiểm tra ----------
function proctorPrecheck(def, lesson, resume = false) {
  app().innerHTML = `<main class="wrap"><div class="card"><div>${subjPill(def.subject)} <span class="pill bad">KIỂM TRA ĐỊNH KÌ</span></div>
    <h2 style="margin-top:8px">${esc(lesson.title)}</h2><p class="muted">${lesson.questions.length} câu · ${lesson.timeLimitMin} phút${resume ? " · <b>đang làm dở, đồng hồ vẫn chạy</b>" : ""}</p>
    <ol><li>Bấm <b>Bật camera</b> và cho phép trình duyệt dùng camera. Ngồi ngay ngắn, camera thấy rõ mặt.</li>
    <li>Bấm <b>Vào toàn màn hình và bắt đầu</b>. Trong lúc làm không được thoát toàn màn hình, chuyển tab, mở ứng dụng khác hay tắt camera.</li>
    <li>Mỗi lần vi phạm, web ghi lại, chụp ảnh và báo cho anh. Vi phạm 3 lần thì bài tự nộp.</li></ol>
    <div class="row mt"><button class="btn" id="cam">Bật camera</button><button class="btn" id="go" disabled>Vào toàn màn hình và bắt đầu</button><button class="btn ghost" id="back">Quay lại</button></div>
    <div id="camst" class="mt small muted"></div><video id="pv" autoplay muted playsinline style="width:240px;border-radius:12px;margin-top:10px;display:none"></video></div></main>`;
  let stream = null;
  $("#back").onclick = () => renderStudent();
  $("#cam").onclick = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
      const v = $("#pv"); v.srcObject = stream; v.style.display = "block";
      $("#camst").textContent = "Camera đã bật."; $("#go").disabled = false;
    } catch (e) { $("#camst").innerHTML = `<span style="color:var(--bad)">Không bật được camera (${esc(e.name)}). Bài kiểm tra bắt buộc có camera – kiểm tra quyền camera của trình duyệt rồi thử lại.</span>`; }
  };
  $("#go").onclick = async () => {
    try { await document.documentElement.requestFullscreen({ navigationUI: "hide" }); }
    catch { $("#camst").innerHTML = `<span style="color:var(--bad)">Trình duyệt không cho vào toàn màn hình. Hãy dùng Chrome/Edge trên máy tính.</span>`; return; }
    const p = new Proctor(stream, def, lesson);
    await beginRun(def, lesson, p);
  };
}

class Proctor {
  constructor(stream, def, lesson) { this.stream = stream; this.def = def; this.lesson = lesson; this.key = def.date + "_" + lesson.id; this.last = 0; this.on = true; }
  attach() {
    if (!$("#camBox")) {
      const box = document.createElement("div"); box.className = "cam"; box.id = "camBox";
      box.innerHTML = `<span>● Đang ghi hình</span><video autoplay muted playsinline></video>`;
      document.body.appendChild(box); box.querySelector("video").srcObject = this.stream; this.video = box.querySelector("video");
    }
    if (this.bound) return; this.bound = true;
    this.onFs = () => { if (!document.fullscreenElement) this.flag("Thoát toàn màn hình"); };
    this.onVis = () => { if (document.hidden) this.flag("Chuyển tab / rời khỏi trang"); };
    this.onBlur = () => this.flag("Chuyển sang cửa sổ khác");
    this.onKey = e => { if ((e.ctrlKey || e.metaKey) && ["c", "v", "p", "f"].includes(e.key.toLowerCase())) { e.preventDefault(); } };
    document.addEventListener("fullscreenchange", this.onFs); document.addEventListener("visibilitychange", this.onVis);
    window.addEventListener("blur", this.onBlur); document.addEventListener("keydown", this.onKey);
    document.addEventListener("contextmenu", this.noCtx = e => e.preventDefault());
    this.stream.getVideoTracks().forEach(t => t.addEventListener("ended", () => this.flag("Camera bị tắt")));
    this.snapTimer = setInterval(() => this.snap("dinh-ki"), 90000);
    setTimeout(() => this.snap("bat-dau"), 3000);
  }
  async snap(reason) {
    try {
      const v = this.video; if (!v || !v.videoWidth) return;
      const c = document.createElement("canvas"); c.width = 320; c.height = Math.round(320 * v.videoHeight / v.videoWidth);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      await store.add("snapshots", { key: this.key, date: this.def.date, reason, at: new Date().toISOString(), image: c.toDataURL("image/jpeg", 0.55) });
    } catch { }
  }
  async flag(type) {
    if (!this.on || !RUN || RUN.submitting) return;
    const now = performance.now(); if (this.last && now - this.last < 2500) return; this.last = now;
    RUN.cheat = (RUN.cheat || 0) + 1;
    const n = RUN.cheat;
    store.add("events", { key: this.key, date: this.def.date, subject: this.def.subject, lessonId: this.lesson.id, type, n, at: new Date().toISOString(), ack: false }).catch(() => { });
    this.snap("vi-pham: " + type);
    notify(`⚠️ GIAN LẬN: ${STUDENT_NAME} – ${type} (lần ${n}) khi làm "${this.lesson.title}".`, "rotating_light");
    if (n >= 3) { this.overlay(`Vi phạm lần ${n}: ${type}. Bài đã tự nộp và anh đã được báo.`, false); setTimeout(() => submitRun(true, "Vi phạm 3 lần"), 1200); return; }
    this.overlay(`Vi phạm lần ${n}: ${type}. Đã ghi lại và báo cho anh. Lần thứ 3 bài sẽ tự nộp.`, true);
  }
  overlay(msg, canBack) {
    $("#ovl")?.remove();
    const o = document.createElement("div"); o.className = "overlay"; o.id = "ovl";
    o.innerHTML = `<div class="box"><div class="big" style="color:var(--bad)">⚠</div><p><b>${esc(msg)}</b></p>${canBack ? `<button class="btn">Quay lại toàn màn hình và làm tiếp</button>` : ""}</div>`;
    document.body.appendChild(o);
    o.querySelector("button")?.addEventListener("click", async () => { try { await document.documentElement.requestFullscreen(); } catch { } o.remove(); });
  }
  stop() {
    this.on = false; clearInterval(this.snapTimer);
    document.removeEventListener("fullscreenchange", this.onFs); document.removeEventListener("visibilitychange", this.onVis);
    window.removeEventListener("blur", this.onBlur); document.removeEventListener("keydown", this.onKey); document.removeEventListener("contextmenu", this.noCtx);
    this.stream.getTracks().forEach(t => t.stop()); $("#camBox")?.remove(); $("#ovl")?.remove();
    if (document.fullscreenElement) document.exitFullscreen().catch(() => { });
  }
}

// ================= LỘ TRÌNH =================
function roadmapView() {
  const t = today();
  return Object.entries(ROADMAP).map(([s, phases]) => {
    const all = S.lessons.filter(l => l.subject === s), done = all.filter(l => S.progress[s]?.has(l.id)).length;
    return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${subjPill(s)}</h3><span class="small muted">Đã làm ${done}/${all.length} bài đã soạn</span></div>
      <div class="tl mt">${phases.map(p => { const st = t > p.to ? "past" : (t >= p.from ? "now" : ""); return `<div class="ph ${st}"><div class="small muted">${shortDate(p.from)}/${p.from.slice(2, 4)} – ${shortDate(p.to)}/${p.to.slice(2, 4)}${st === "now" ? " · <b style='color:var(--brand)'>ĐANG HỌC</b>" : ""}</div><div class="t">${esc(p.title)}</div>${p.note ? `<div class="small muted">${esc(p.note)}</div>` : ""}</div>`; }).join("")}</div></div>`;
  }).join("") + `<p class="small muted center">Lịch tuần: T2 & T4 Toán · T3 & T5 Lý · T6 & T7 Anh · Chủ nhật nghỉ. Kì thi tốt nghiệp dự kiến cuối tháng 6/2028.</p>`;
}

// ================= ANH (QUẢN LÝ) =================
let adminTab = "overview";
async function enterAdmin() {
  S.role = "admin";
  if (!store.isAdmin()) {
    app().innerHTML = `<div class="role"><div class="logo" style="justify-content:center"><i>🔒</i> Trang quản lý</div>
      <p class="center muted">${store.mode === "demo" ? "Chế độ thử: bấm để vào." : "Đăng nhập bằng Gmail của anh."}</p>
      <button class="btn" id="login">${store.mode === "demo" ? "Vào trang quản lý (thử)" : "Đăng nhập Google"}</button>
      <button class="btn ghost" id="back">Quay lại</button><div id="err" class="mt"></div></div>`;
    $("#back").onclick = () => { LS.del("role"); renderRole(); };
    $("#login").onclick = async () => {
      try { await store.signInAdmin(); if (store.mode === "demo") sessionStorage.setItem("demo_admin", "1"); enterAdmin(); }
      catch (e) { $("#err").innerHTML = `<div class="banner bad">${esc(e.message)}</div>`; }
    };
    return;
  }
  app().innerHTML = `<div class="role center muted">Đang tải…</div>`;
  if (store.mode === "firebase") { try { await seedIfEmpty(); } catch (e) { console.warn(e); } }
  await loadCore();
  renderAdmin();
}

async function renderAdmin() {
  const [atts, subs, evs] = await Promise.all([store.list("attempts"), store.list("submissions"), store.list("events")]);
  S.atts = atts.sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || ""));
  S.subs = subs.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  S.evs = evs.sort((a, b) => (b.at || "").localeCompare(a.at || ""));
  const newEv = S.evs.filter(e => !e.ack).length, ungraded = S.subs.filter(s => !s.graded).length;
  const tabs = [["overview", "Tổng quan"], ["atts", "Bài làm"], ["photos", `Ảnh tự luận${ungraded ? " (" + ungraded + ")" : ""}`], ["wrong", "Câu sai"], ["cheat", `Gian lận${newEv ? " (" + newEv + ")" : ""}`], ["road", "Lộ trình & bài"], ["settings", "Cài đặt"]];
  const views = { overview: adminOverview, atts: adminAtts, photos: adminPhotos, wrong: adminWrong, cheat: adminCheat, road: adminRoad, settings: adminSettings };
  app().innerHTML = shell(tabs, adminTab, views[adminTab](), `${store.mode === "demo" ? "Chế độ thử · " : ""}<a href="#" id="out">Thoát</a>`);
  $$(".tab").forEach(b => b.onclick = () => { adminTab = b.dataset.tab; renderAdmin(); });
  $("#out").onclick = async e => { e.preventDefault(); await store.signOutAdmin(); LS.del("role"); renderRole(); };
  bindAdmin();
  math(app());
}

function calendarHTML(weeks = 6) {
  const t = today(); let start = addDays(t, -7 * (weeks - 1)); const dow = (parse(start).getDay() + 6) % 7; start = addDays(start, -dow);
  const s0 = addDays(S.cfg.startDate, -((parse(S.cfg.startDate).getDay() + 6) % 7)); if (start < s0) start = s0;
  let html = `<div class="cal">${["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map(h => `<div class="h">${h}</div>`).join("")}`;
  for (let i = 0; i < weeks * 7 + 7; i++) {
    const d = addDays(start, i); if (d > addDays(t, 6 - ((parse(t).getDay() + 6) % 7))) break;
    const s = subjectOf(d), day = S.days[d];
    let cls = "day", info = "";
    if (d > t) { cls += " future"; info = s ? SUBJECTS[s].name : ""; }
    else if (!s) { cls += " off"; info = pauseOf(d)?.reason || (d < S.cfg.startDate ? "" : "Nghỉ"); }
    else if (day?.status === "done") { cls += day.madeUp ? " made" : " done"; info = `${SUBJECTS[s].name} · ${num(day.score10)}${day.madeUp ? " (bù)" : ""}${day.cheatCount ? " ⚠" + day.cheatCount : ""}`; }
    else if (d === t) { info = `${SUBJECTS[s].name} · ${day?.status === "doing" ? "đang làm" : "chưa làm"}`; }
    else { cls += " miss"; info = `${SUBJECTS[s].name} · BỎ`; }
    if (d === t) cls += " today";
    html += `<div class="${cls}"><div class="d">${shortDate(d)}</div>${esc(info)}</div>`;
  }
  return html + `</div>`;
}

function adminOverview() {
  const t = today(), missed = missedDates(60);
  const wk0 = addDays(t, -((parse(t).getDay() + 6) % 7));
  let sched = 0, done = 0; for (let d = wk0; d <= t; d = addDays(d, 1)) if (subjectOf(d)) { sched++; if (isDone(d)) done++; }
  const last = S.atts.slice(0, 10), avg = last.length ? last.reduce((s, a) => s + a.score10, 0) / last.length : 0;
  const newEv = S.evs.filter(e => !e.ack), ungraded = S.subs.filter(s => !s.graded).length;
  const left = Object.keys(SUBJECTS).map(s => [s, S.lessons.filter(l => l.subject === s && !S.progress[s].has(l.id)).length]);
  const noPhoto = Object.values(S.days).filter(d => d.status === "done" && (lessonById(d.lessonId)?.essays?.length || 0) > 0 && !(d.photos > 0)).length;
  const td = S.days[t], ts = subjectOf(t);
  return `${newEv.length ? `<div class="banner bad">⚠ ${newEv.length} lần vi phạm khi làm bài kiểm tra chưa xem – mở tab Gian lận.</div>` : ""}
    ${missed.length ? `<div class="banner bad">${STUDENT_NAME} đang nợ ${missed.length} buổi: ${missed.slice(-6).map(shortDate).join(", ")}${missed.length > 6 ? "…" : ""}</div>` : ""}
    ${left.filter(([, n]) => n < 2).map(([s, n]) => `<div class="banner warn">Môn ${SUBJECTS[s].name} chỉ còn ${n} bài đã soạn – nhắn Claude soạn tiếp rồi nhập ở tab Cài đặt.</div>`).join("")}
    <div class="card"><h3>Hôm nay – ${viDate(t)}</h3><p>${ts ? `${subjPill(ts)} ${td?.status === "done" ? `<span class="pill ok">Đã nộp · ${num(td.score10)}/10 lúc ${fmtTime(td.submittedAt)}</span>` : td?.status === "doing" ? `<span class="pill warn">Đang làm từ ${fmtTime(td.startedAt)}</span>` : `<span class="pill bad">Chưa làm</span>`}` : "Hôm nay nghỉ."}</p></div>
    <div class="grid g4" style="margin-bottom:14px">
      <div class="stat"><b>${streak()} 🔥</b><span>ngày học liên tục</span></div>
      <div class="stat"><b>${done}/${sched}</b><span>buổi tuần này</span></div>
      <div class="stat"><b>${last.length ? num(avg) : "–"}</b><span>điểm TB 10 bài gần nhất</span></div>
      <div class="stat"><b>${S.wrong.length}</b><span>câu sai đang nợ</span></div>
      <div class="stat"><b>${ungraded}</b><span>ảnh chờ anh chấm</span></div>
      <div class="stat"><b>${noPhoto}</b><span>buổi thiếu ảnh tự luận</span></div>
      <div class="stat"><b>${daysToExam()}</b><span>ngày đến thi TN</span></div></div>
    <div class="card"><h3>Lịch 6 tuần</h3>${calendarHTML(6)}<p class="small muted mt">Xanh: đúng ngày · Vàng: làm bù · Đỏ: bỏ học · ⚠: có vi phạm</p></div>
    <div class="card"><h3>Điểm theo môn (10 bài gần nhất mỗi môn)</h3>${Object.keys(SUBJECTS).map(s => { const a = S.atts.filter(x => x.subject === s).slice(0, 10); return `<div class="mt">${subjPill(s)} ${a.length ? a.slice().reverse().map(x => `<span class="pill ${x.score10 >= 8 ? "ok" : x.score10 >= 5 ? "warn" : "bad"}">${num(x.score10)}</span>`).join(" ") : '<span class="muted small">chưa có</span>'}</div>`; }).join("")}</div>`;
}

function adminAtts() {
  return `<div class="card"><h3>Tất cả bài làm</h3>${S.atts.length ? `<table><tr><th>Ngày</th><th>Môn</th><th>Bài</th><th>Điểm</th><th>Thời gian</th><th></th></tr>${S.atts.map(a => `<tr><td>${shortDate(a.date)}${a.madeUp ? " <span class='pill warn'>bù</span>" : ""}</td><td>${subjPill(a.subject)}</td><td>${esc(lessonById(a.lessonId)?.title || "Ôn câu sai")}${a.kind === "test" ? " <span class='pill bad'>KT</span>" : ""}${a.cheatCount ? ` <span class='pill bad'>⚠${a.cheatCount}</span>` : ""}${a.autoSubmitted ? ` <span class='pill warn'>${esc(a.autoReason)}</span>` : ""}</td><td><b>${num(a.score10)}</b></td><td class="small">${Math.round((a.durationSec || 0) / 60)} phút<br>${fmtTime(a.submittedAt)}</td><td><button class="btn ghost sm" data-att="${a.id}">Chi tiết</button></td></tr>`).join("")}</table>` : `<p class="muted">Chưa có bài nào.</p>`}</div>`;
}
function adminPhotos() {
  if (!S.subs.length) return `<div class="card muted">Chưa có ảnh nào.</div>`;
  return S.subs.map(s => { const l = lessonById(s.lessonId); return `<div class="card"><div class="row" style="justify-content:space-between"><div>${subjPill(s.subject)} <b>${esc(l?.title || "")}</b> <span class="muted small">· ${viDate(s.date)} · nộp ${fmtTime(s.createdAt)}</span></div>${s.graded ? `<span class="pill ok">Đã chấm: ${esc(s.grade)}</span>` : `<span class="pill warn">Chờ chấm</span>`}</div>
    ${l?.essays?.length ? `<details class="mt"><summary class="small">Xem đề tự luận + đáp án</summary>${l.essays.map((e, i) => `<div class="mt"><b>Bài ${i + 1}.</b> ${e.prompt}${e.answer ? `<div class="explain"><b>Đáp án:</b> ${e.answer}</div>` : ""}</div>`).join("")}</details>` : ""}
    <img class="thumb mt" src="${s.image}" onclick="__zoom(this.src)">
    <div class="row mt"><input type="text" placeholder="Điểm (vd 8/10)" style="max-width:140px" id="g_${s.id}" value="${esc(s.grade || "")}"><input type="text" placeholder="Nhận xét" style="flex:1" id="c_${s.id}" value="${esc(s.comment || "")}"><button class="btn sm" data-grade="${s.id}">Lưu</button></div></div>`; }).join("");
}
function adminWrong() {
  return Object.keys(SUBJECTS).map(s => { const w = S.wrong.filter(x => x.subject === s);
    return `<div class="card"><h3>${subjPill(s)} ${w.length} câu</h3>${w.map(x => `<div class="q"><div class="small muted">Từ: ${esc(lessonById(x.lessonId)?.title || "")} · sai ${x.tries || 1} lần</div>${x.q.prompt}</div>`).join("") || '<p class="muted small">Không có.</p>'}</div>`; }).join("");
}
function adminCheat() {
  if (!S.evs.length) return `<div class="card muted">Chưa có vi phạm nào. 👍</div>`;
  const groups = {}; S.evs.forEach(e => (groups[e.key] ||= []).push(e));
  return Object.entries(groups).map(([k, es]) => `<div class="card"><div class="row" style="justify-content:space-between"><div>${subjPill(es[0].subject)} <b>${esc(lessonById(es[0].lessonId)?.title || "")}</b> · ${viDate(es[0].date)}</div>
    ${es.some(e => !e.ack) ? `<button class="btn sm" data-ack="${k}">Đánh dấu đã xem</button>` : `<span class="pill">Đã xem</span>`}</div>
    <table class="mt">${es.slice().reverse().map(e => `<tr><td class="small">${fmtTime(e.at)}</td><td><span class="pill bad">Lần ${e.n}</span> ${esc(e.type)}</td></tr>`).join("")}</table>
    <button class="btn ghost sm mt" data-snaps="${k}">Xem ảnh camera</button><div id="snap_${k}" class="thumbs mt"></div></div>`).join("");
}
function adminRoad() {
  return roadmapView() + `<div class="card"><h3>Các bài đã soạn</h3><table><tr><th>Môn</th><th>#</th><th>Bài</th><th>Loại</th><th>Trạng thái</th><th></th></tr>${S.lessons.map(l => `<tr><td>${subjPill(l.subject)}</td><td>${l.order}</td><td>${esc(l.title)}<div class="small muted">${esc(l.chapter || "")}</div></td><td>${l.kind === "test" ? "<span class='pill bad'>Kiểm tra</span>" : "Hằng ngày"}</td><td>${S.progress[l.subject].has(l.id) ? "<span class='pill ok'>Đã làm</span>" : "<span class='pill'>Chưa</span>"}</td><td><button class="btn ghost sm" data-preview="${l.id}">Xem đề</button>${S.progress[l.subject].has(l.id) ? ` <button class="btn ghost sm" data-redo="${l.id}">Cho làm lại</button>` : ""}</td></tr>`).join("")}</table></div>`;
}
function adminSettings() {
  const c = S.cfg;
  return `<div class="card"><h3>Lịch học</h3><div class="grid g2"><label>Ngày bắt đầu lộ trình<input type="date" id="sStart" value="${esc(c.startDate)}"></label></div>
    <p class="small muted mt">Lịch tuần: ${[1, 2, 3, 4, 5, 6, 0].map(d => `${DOW[d]}: ${c.schedule[d] ? SUBJECTS[c.schedule[d]].name : "nghỉ"}`).join(" · ")}</p>
    <h3 class="mt">Ngày nghỉ (Tết, ốm, thi trên lớp…)</h3>
    <table>${(c.pauses || []).map((p, i) => `<tr><td>${shortDate(p.from)} – ${shortDate(p.to)}</td><td>${esc(p.reason || "")}</td><td><button class="btn ghost sm" data-unpause="${i}">Xoá</button></td></tr>`).join("") || "<tr><td class='muted small'>Chưa có</td></tr>"}</table>
    <div class="row mt"><input type="date" id="pFrom" style="max-width:170px"><input type="date" id="pTo" style="max-width:170px"><input type="text" id="pWhy" placeholder="Lý do" style="flex:1;min-width:140px"><button class="btn sm" id="addPause">Thêm ngày nghỉ</button></div>
    <div class="mt"><button class="btn" id="saveCfg">Lưu lịch</button></div></div>
    <div class="card"><h3>Báo về điện thoại anh</h3><p class="small muted">Cài app <b>ntfy</b> (App Store / Google Play), bấm <b>+</b> và đăng ký đúng tên kênh bên dưới. Mỗi khi ${STUDENT_NAME} nộp bài, nộp ảnh hoặc gian lận, điện thoại anh sẽ nhận thông báo. Đặt tên khó đoán để người khác không đọc được.</p>
    <div class="row"><input type="text" id="ntfy" value="${esc(c.ntfyTopic || "")}" placeholder="vd: hoc-nhan-8k2q" style="max-width:300px"><button class="btn sm" id="saveNtfy">Lưu</button><button class="btn ghost sm" id="testNtfy">Gửi thử</button></div></div>
    <div class="card"><h3>Nhập bài mới</h3><p class="small muted">Dán nội dung file bài (JSON) Claude soạn, hoặc chọn file .json.</p>
    <textarea id="packTxt" placeholder='{"lessons":[...]}'></textarea><div class="row mt"><input type="file" accept=".json,application/json" id="packFile"><button class="btn" id="importPack">Nhập</button><button class="btn ghost" id="reseed">Nạp lại bài có sẵn trên web</button></div><div id="impMsg" class="mt"></div></div>
    <div class="card"><h3>Sao lưu</h3><button class="btn ghost" id="backup">Tải toàn bộ dữ liệu (JSON)</button></div>`;
}

function bindAdmin() {
  $$("[data-att]").forEach(b => b.onclick = () => { const a = S.atts.find(x => x.id === b.dataset.att); dlg(`<h3>${viDate(a.date)} · ${num(a.score10)}/10 · ${Math.round((a.durationSec || 0) / 60)} phút</h3>${reviewHTML(rebuildItems(a), a.answers, a.results)}`); });
  $$("[data-grade]").forEach(b => b.onclick = async () => { const id = b.dataset.grade; await store.set("submissions", id, { grade: $("#g_" + id).value, comment: $("#c_" + id).value, graded: true, gradedAt: new Date().toISOString() }); renderAdmin(); });
  $$("[data-ack]").forEach(b => b.onclick = async () => { for (const e of S.evs.filter(x => x.key === b.dataset.ack)) await store.set("events", e.id, { ack: true }); renderAdmin(); });
  $$("[data-snaps]").forEach(b => b.onclick = async () => { const k = b.dataset.snaps; const sn = (await store.list("snapshots", ["key", k])).sort((a, c) => (a.at || "").localeCompare(c.at || ""));
    $("#snap_" + k).innerHTML = sn.length ? sn.map(s => `<figure style="margin:0"><img src="${s.image}" onclick="__zoom(this.src)"><figcaption class="small muted">${fmtTime(s.at)} · ${esc(s.reason)}</figcaption></figure>`).join("") : '<span class="muted small">Không có ảnh.</span>'; });
  $$("[data-preview]").forEach(b => b.onclick = () => { const l = lessonById(b.dataset.preview); const items = l.questions.map(q => ({ ...q, key: q.id }));
    const ans = {}, res = {}; dlg(`<h3>${esc(l.title)}</h3>${l.remember ? `<div class="remember">${l.remember}</div>` : ""}${reviewHTML(items, ans, res).replace(/✗ Sai – câu này sẽ quay lại buổi sau/g, "Đáp án")}${(l.essays || []).map((e, i) => `<div class="q"><b>Tự luận ${i + 1}.</b> ${e.prompt}${e.answer ? `<div class="explain"><b>Đáp án:</b> ${e.answer}</div>` : ""}</div>`).join("")}`); });
  $$("[data-redo]").forEach(b => b.onclick = async () => { const l = lessonById(b.dataset.redo); if (!confirm("Cho " + STUDENT_NAME + " làm lại bài này ở buổi " + SUBJECTS[l.subject].name + " tới?")) return; S.progress[l.subject].delete(l.id); await store.set("progress", l.subject, { done: [...S.progress[l.subject]] }); renderAdmin(); });
  const on = (id, fn) => { const e = $(id); if (e) e.onclick = fn; };
  on("#addPause", () => { const f = $("#pFrom").value, t = $("#pTo").value || f; if (!f) return; S.cfg.pauses = [...(S.cfg.pauses || []), { from: f, to: t, reason: $("#pWhy").value }]; saveCfg(); });
  $$("[data-unpause]").forEach(b => b.onclick = () => { S.cfg.pauses.splice(Number(b.dataset.unpause), 1); saveCfg(); });
  on("#saveCfg", () => { S.cfg.startDate = $("#sStart").value || S.cfg.startDate; saveCfg(); });
  on("#saveNtfy", () => { S.cfg.ntfyTopic = $("#ntfy").value.trim(); saveCfg(); });
  on("#testNtfy", async () => { S.cfg.ntfyTopic = $("#ntfy").value.trim(); await notify("Thử thông báo từ web học tập của " + STUDENT_NAME + " ✅", "bell"); alert(S.cfg.ntfyTopic ? "Đã gửi – kiểm tra điện thoại." : "Chưa nhập tên kênh."); });
  on("#importPack", async () => {
    let txt = $("#packTxt").value.trim(); const f = $("#packFile")?.files?.[0]; if (!txt && f) txt = await f.text();
    try { const p = JSON.parse(txt); const ls = p.lessons || (Array.isArray(p) ? p : [p]); let n = 0;
      for (const l of ls) { if (!l.id || !l.subject || !Array.isArray(l.questions)) throw new Error("Bài thiếu id/subject/questions"); await store.set("lessons", l.id, l, false); n++; }
      $("#impMsg").innerHTML = `<div class="banner ok">Đã nhập ${n} bài.</div>`; await loadCore(); setTimeout(renderAdmin, 800);
    } catch (e) { $("#impMsg").innerHTML = `<div class="banner bad">Lỗi: ${esc(e.message)}</div>`; }
  });
  on("#reseed", async () => { const n = await seedIfEmpty(true); $("#impMsg").innerHTML = `<div class="banner ok">Đã nạp ${n} bài.</div>`; await loadCore(); });
  on("#backup", async () => { const out = {}; for (const c of ["config", "lessons", "progress", "days", "attempts", "wrong", "submissions", "events"]) out[c] = await store.list(c);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(out)], { type: "application/json" })); a.download = `hoctap-${today()}.json`; a.click(); });
}
async function saveCfg() { await store.set("config", "main", { startDate: S.cfg.startDate, schedule: S.cfg.schedule, pauses: S.cfg.pauses || [], ntfyTopic: S.cfg.ntfyTopic || "" }); await loadCore(); renderAdmin(); }

window.addEventListener("load", () => setTimeout(() => math(document.body), 300));
boot();
