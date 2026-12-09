// Marea - widget para Scriptable
const URL_SB = "https://kjjgrcsymlksrsqyxaoq.supabase.co";
const KEY = "sb_publishable_StNJlRJDnyGhB2oIgAVJVg_UTdN6dhr";
const APP = "https://garciasanchezpaula999-netizen.github.io/MAREA/";

if (!config.runsInWidget && !Keychain.contains("marea_email")) {
  const a = new Alert();
  a.title = "Marea";
  a.message = "Tu email y contraseña de Marea";
  a.addTextField("Email", "");
  a.addSecureTextField("Contraseña", "");
  a.addAction("Guardar");
  await a.presentAlert();
  Keychain.set("marea_email", a.textFieldValue(0).trim());
  Keychain.set("marea_pass", a.textFieldValue(1));
}

function hoyTxt(n) {
  const d = new Date(Date.now() + n * 86400000);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
const HOY = hoyTxt(0);
const EN2 = hoyTxt(2);

let tareas = [];
let error = "";
try {
  const login = new Request(URL_SB + "/auth/v1/token?grant_type=password");
  login.method = "POST";
  login.headers = { "apikey": KEY, "Content-Type": "application/json" };
  login.body = JSON.stringify({ email: Keychain.get("marea_email"), password: Keychain.get("marea_pass") });
  const sesion = await login.loadJSON();
  if (!sesion.access_token) throw new Error("login");
  const req = new Request(URL_SB + "/rest/v1/tareas?select=id,data&deleted=eq.false");
  req.headers = { "apikey": KEY, "Authorization": "Bearer " + sesion.access_token };
  const filas = await req.loadJSON();
  tareas = filas.map(f => f.data);
} catch (e) {
  error = "No puedo conectar";
}

const deHoy = tareas.filter(t => t.date === HOY && !t.done && t.type !== "event");
const lista = tareas.filter(t => t.date === HOY && (t.type === "event" || !t.done)).sort((a, b) => (a.start || "99").localeCompare(b.start || "99"));
const urgentes = tareas.filter(t => !t.done && t.type !== "event" && t.deadline && t.deadline <= EN2).length;

// Avisos 2 dias antes de cada fecha limite, a las 9:00
if (!config.runsInWidget) {
  try {
    await Notification.removeAllPending();
    for (const t of tareas) {
      if (t.done || !t.deadline || t.type === "event") continue;
      const p = t.deadline.split("-").map(Number);
      const cuando = new Date(p[0], p[1] - 1, p[2] - 2, 9, 0);
      if (cuando < new Date()) continue;
      const n = new Notification();
      n.title = "Marea: vence en 2 días";
      n.body = t.title;
      n.openURL = APP;
      n.setTriggerDate(cuando);
      await n.schedule();
    }
  } catch (e) {}
}

const azul = new Color("#1f6f8b");
const gris = new Color("#7a8d97");
const w = new ListWidget();
w.url = APP;
w.backgroundColor = Color.dynamic(Color.white(), new Color("#0b1a22"));
const tinta = Color.dynamic(new Color("#10232d"), new Color("#e7f0f3"));

const num = w.addText(String(deHoy.length));
num.font = Font.boldSystemFont(32);
num.textColor = azul;
const sub = w.addText(error ? error : (deHoy.length === 1 ? "tarea para hoy" : deHoy.length ? "tareas para hoy" : "hoy libre"));
sub.font = Font.systemFont(12);
sub.textColor = gris;
w.addSpacer(6);

const max = config.widgetFamily === "large" ? 9 : 3;
for (const t of lista.slice(0, max)) {
  const l = w.addText((t.type === "event" ? "▪ " : "• ") + (t.start ? t.start + " " : "") + t.title);
  l.font = Font.mediumSystemFont(12);
  l.textColor = tinta;
  l.lineLimit = 1;
}
if (urgentes) {
  w.addSpacer(4);
  const u = w.addText(urgentes + " vence pronto");
  u.font = Font.boldSystemFont(11);
  u.textColor = new Color("#d9573f");
}
w.addSpacer();

if (config.runsInWidget) {
  Script.setWidget(w);
} else {
  await w.presentMedium();
}
Script.complete();
