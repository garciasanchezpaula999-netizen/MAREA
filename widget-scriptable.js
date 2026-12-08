// Marea · widget para Scriptable (iPhone)
// 1) Rellena tu email y contraseña de Marea.
const URL_SUPABASE = "https://kjjgrcsymlksrsqyxaoq.supabase.co";
const ANON_KEY = "sb_publishable_StNJlRJDnyGhB2oIgAVJVg_UTdN6dhr";
const EMAIL = "tu@email.com";
const PASSWORD = "tu_contraseña";
// 2) Dirección de tu app, para que al tocar el widget se abra Marea.
const APP_URL = "https://garciasanchezpaula999-netizen.github.io/MAREA/";

const COLORS = { leinn: "#6fa3e0", dillo: "#f09a86", personal: "#79c79a", descargo: "#ad93e6" };
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = ymd(new Date());
const in2 = ymd(new Date(Date.now() + 2 * 864e5));

async function login() {
  const r = new Request(`${URL_SUPABASE}/auth/v1/token?grant_type=password`);
  r.method = "POST";
  r.headers = { apikey: ANON_KEY, "Content-Type": "application/json" };
  r.body = JSON.stringify({ email: EMAIL, password: PASSWORD });
  return (await r.loadJSON()).access_token;
}
async function load() {
  const tk = await login();
  const r = new Request(`${URL_SUPABASE}/rest/v1/tareas?select=id,data&deleted=eq.false`);
  r.headers = { apikey: ANON_KEY, Authorization: `Bearer ${tk}` };
  const rows = await r.loadJSON();
  return rows.map(x => ({ id: x.id, ...x.data }));
}

let tasks = [];
try { tasks = await load(); } catch (e) {}
const hoy = tasks.filter(t => t.date === today).sort((a, b) => (a.start || "99").localeCompare(b.start || "99"));
const quedan = hoy.filter(t => !t.done);

// Avisos: 2 días antes de cada fecha límite sin hacer, a las 9:00
try {
  await Notification.removeAllPending();
  for (const t of tasks.filter(t => !t.done && t.deadline && t.deadline >= today)) {
    const [y, m, d] = t.deadline.split("-").map(Number);
    const when = new Date(y, m - 1, d - 2, 9, 0);
    if (when < new Date()) continue;
    const n = new Notification();
    n.title = "Marea · vence en 2 días";
    n.body = t.title;
    n.openURL = APP_URL;
    n.setTriggerDate(when);
    await n.schedule();
  }
} catch (e) {}

const w = new ListWidget();
w.url = APP_URL;
w.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#0b1a22"));
const ink = Color.dynamic(new Color("#10232d"), new Color("#e7f0f3"));
const sea = Color.dynamic(new Color("#1f6f8b"), new Color("#5bb4d1"));
const soft = Color.dynamic(new Color("#5d7380"), new Color("#93a9b3"));
w.setPadding(14, 14, 14, 14);

const top = w.addStack(); top.centerAlignContent();
const big = top.addText(hoy.length ? String(quedan.length) : "0");
big.font = Font.heavySystemFont(34); big.textColor = sea;
top.addSpacer(6);
const lab = top.addText(hoy.length ? (quedan.length ? (quedan.length === 1 ? "tarea\nhoy" : "tareas\nhoy") : "¡todo\nhecho!") : "día\nlibre");
lab.font = Font.semiboldSystemFont(12); lab.textColor = soft;
w.addSpacer(6);

const max = config.widgetFamily === "large" ? 9 : config.widgetFamily === "medium" ? 4 : 3;
for (const t of quedan.slice(0, max)) {
  const row = w.addStack(); row.centerAlignContent();
  const dot = row.addText("●"); dot.font = Font.systemFont(9); dot.textColor = new Color(COLORS[t.cat] || COLORS.personal);
  row.addSpacer(5);
  const tx = row.addText((t.start ? t.start + " " : "") + t.title);
  tx.font = Font.mediumSystemFont(12); tx.textColor = ink; tx.lineLimit = 1;
  w.addSpacer(3);
}
if (quedan.length > max) { const more = w.addText(`+${quedan.length - max} más`); more.font = Font.systemFont(11); more.textColor = soft; }
const urg = tasks.filter(t => !t.done && t.deadline && t.deadline <= in2).length;
if (urg) { w.addSpacer(); const a = w.addText(`⚠︎ ${urg} vence${urg > 1 ? "n" : ""} pronto`); a.font = Font.semiboldSystemFont(11); a.textColor = new Color("#d9573f"); }
w.addSpacer();
w.refreshAfterDate = new Date(Date.now() + 15 * 60e3);

if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();
