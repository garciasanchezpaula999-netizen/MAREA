// Marea - widget (se actualiza solo)
const URL_CODIGO = "https://garciasanchezpaula999-netizen.github.io/MAREA/widget-scriptable.js";
const fm = FileManager.local();
const ruta = fm.joinPath(fm.documentsDirectory(), "marea-widget.js");
let codigo = "";
try {
  codigo = await new Request(URL_CODIGO + "?t=" + Date.now()).loadString();
  if (codigo.includes("Script.complete")) fm.writeString(ruta, codigo);
} catch (e) {}
if (!codigo.includes("Script.complete") && fm.fileExists(ruta)) codigo = fm.readString(ruta);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
await new AsyncFunction(codigo)();
