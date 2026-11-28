// Lớp lưu trữ: Firebase Firestore khi có cấu hình, localStorage khi chạy thử.
import { firebaseConfig, ADMIN_EMAIL } from "./config.js";

const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
const COLS = ["config", "lessons", "progress", "days", "attempts", "wrong", "submissions", "events", "snapshots"];

// ---------- Chế độ thử (localStorage) ----------
class LocalStore {
  constructor() { this.mode = "demo"; this.key = "hoctap_demo_v1"; }
  _load() { try { return JSON.parse(localStorage.getItem(this.key)) || {}; } catch { return {}; } }
  _save(d) { try { localStorage.setItem(this.key, JSON.stringify(d)); } catch (e) { console.warn("Không lưu được", e); } }
  _col(d, c) { if (!d[c]) d[c] = {}; return d[c]; }
  async init() { return true; }
  async signInStudent() { return true; }
  async signInAdmin() { this._admin = true; return { email: "demo@local" }; }
  isAdmin() { return !!this._admin || sessionStorage.getItem("demo_admin") === "1"; }
  async signOutAdmin() { this._admin = false; sessionStorage.removeItem("demo_admin"); }
  async get(col, id) { const d = this._load(); return d[col]?.[id] ? { id, ...d[col][id] } : null; }
  async set(col, id, data, merge = true) {
    const d = this._load(); const c = this._col(d, col);
    c[id] = merge ? { ...(c[id] || {}), ...data } : { ...data }; this._save(d);
  }
  async add(col, data) { const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 7); await this.set(col, id, data, false); return id; }
  async del(col, id) { const d = this._load(); if (d[col]) delete d[col][id]; this._save(d); }
  async list(col, where) {
    const d = this._load(); const c = d[col] || {};
    let rows = Object.entries(c).map(([id, v]) => ({ id, ...v }));
    if (where) rows = rows.filter(r => r[where[0]] === where[1]);
    return rows;
  }
}

// ---------- Firebase ----------
class FireStore {
  constructor() { this.mode = "firebase"; }
  async init() {
    const appM = await import(FB + "firebase-app.js");
    const fsM = await import(FB + "firebase-firestore.js");
    const auM = await import(FB + "firebase-auth.js");
    this.fs = fsM; this.au = auM;
    this.app = appM.initializeApp(firebaseConfig);
    this.db = fsM.getFirestore(this.app);
    this.auth = auM.getAuth(this.app);
    await new Promise(res => { const off = auM.onAuthStateChanged(this.auth, () => { off(); res(); }); });
    return true;
  }
  async signInStudent() {
    if (this.auth.currentUser) return true;
    await this.au.signInAnonymously(this.auth); return true;
  }
  async signInAdmin() {
    const p = new this.au.GoogleAuthProvider();
    p.setCustomParameters({ prompt: "select_account" });
    const r = await this.au.signInWithPopup(this.auth, p);
    if ((r.user.email || "").toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      await this.au.signOut(this.auth);
      throw new Error("Tài khoản " + r.user.email + " không phải tài khoản quản lý.");
    }
    return r.user;
  }
  isAdmin() { const u = this.auth?.currentUser; return !!(u && u.email && u.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()); }
  async signOutAdmin() { await this.au.signOut(this.auth); }
  async get(col, id) { const s = await this.fs.getDoc(this.fs.doc(this.db, col, id)); return s.exists() ? { id: s.id, ...s.data() } : null; }
  async set(col, id, data, merge = true) { await this.fs.setDoc(this.fs.doc(this.db, col, id), data, { merge }); }
  async add(col, data) { const r = await this.fs.addDoc(this.fs.collection(this.db, col), data); return r.id; }
  async del(col, id) { await this.fs.deleteDoc(this.fs.doc(this.db, col, id)); }
  async list(col, where) {
    const c = this.fs.collection(this.db, col);
    const q = where ? this.fs.query(c, this.fs.where(where[0], "==", where[1])) : c;
    const s = await this.fs.getDocs(q);
    return s.docs.map(d => ({ id: d.id, ...d.data() }));
  }
}

export const store = firebaseConfig ? new FireStore() : new LocalStore();
export { COLS };
