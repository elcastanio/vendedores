import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import * as XLSX from "xlsx";
import {
  ClipboardList, Target, Package, Wallet, LogOut, Plus, Check, X, Loader2,
  ShieldCheck, Users, Boxes, ListChecks, ChevronRight, AlertTriangle, Upload,
  ExternalLink, RefreshCw, Bell, BellOff, Pencil, FileDown, Printer, Trash2, Search, BookOpen, Trophy, Menu, Database,
} from "lucide-react";
import * as db from "./db";
import * as sheets from "./sheetsClient";
import { descargarComprobantePedido, descargarResumenDespacho, descargarTerminosFirmados, terminosFirmadosBase64, descargarDetallePedido } from "./pdfTicket";
import { calcularBolsas, textoBolsas } from "./bolsas";
import { TERMINOS_VERSION, TERMINOS_TITULO, TERMINOS_CLAUSULAS } from "./terminos";
import { soportaPush, suscribirVendedor, yaEstaSuscripto, registrarSiYaSuscripto } from "./push";

const ADMIN_PASSWORD = import.meta.env.VITE_ADMIN_PASSWORD || "castano2026";
// Usuario de administración con acceso solo a la pestaña Pedidos.
const PEDIDOS_USUARIO = "lvalladares";
const PEDIDOS_PASSWORD = "1234";

// Términos y condiciones para los vendedores:
//  - TERMINOS_ACTIVOS = true  -> habilitados para TODOS los vendedores.
//  - TERMINOS_ACTIVOS = false -> sólo los vendedores de la lista de abajo; para el resto figuran como "Próximamente".
// Para habilitar a alguien más, agregá su nombre a la lista (no importan mayúsculas ni tildes).
const TERMINOS_ACTIVOS = false;
const TERMINOS_HABILITADOS_PARA = ["Miriam Casse", "Maria Belen Rodriguez"];
const normalizarNombre = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const terminosHabilitadosPara = (vendor) => TERMINOS_ACTIVOS || (!!vendor && TERMINOS_HABILITADOS_PARA.some((n) => normalizarNombre(n) === normalizarNombre(vendor.nombre)));

const TOKENS = {
  bg: "#F5F8FC", surface: "#FFFFFF", border: "#DAE2EC", text: "#14253A", textSoft: "#5A6B7E",
  olive: "#003C69", oliveDark: "#002B4C", rust: "#0B5CA3", rustDark: "#003C69", danger: "#B3342A", cream: "#EDF3F9",
};

function GlobalStyle() {
  return (
    <style>{`
      @import url('https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Work+Sans:wght@400;500;600;700&display=swap');
      * { box-sizing: border-box; }
      html, body, #root { height: 100%; }
      body { font-family: 'Work Sans', sans-serif; color: ${TOKENS.text}; background: ${TOKENS.bg}; }
      .ec-serif { font-family: 'Fraunces', serif; }
      .ec-shell { max-width: 460px; margin: 0 auto; min-height: 100vh; background: ${TOKENS.bg}; display: flex; flex-direction: column; position: relative; }
      @media (min-width: 640px) {
        body { background: ${TOKENS.border}; }
        .ec-shell { max-width: 900px; min-height: calc(100vh - 64px); margin: 32px auto; border-radius: 18px; box-shadow: 0 18px 50px rgba(0,60,105,0.12); border: 1px solid ${TOKENS.border}; overflow: hidden; }
        .ec-pedidos-grid { display: grid; grid-template-columns: minmax(300px, 360px) 1fr; gap: 20px; align-items: start; }
      }
      .ec-admin-shell { max-width: 1000px; margin: 0 auto; min-height: 100vh; background: ${TOKENS.bg}; display: flex; flex-direction: column; }
      .ec-topbar { padding: 22px 20px 16px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid ${TOKENS.border}; }
      .ec-brand { font-size: 20px; font-weight: 600; letter-spacing: 0.2px; }
      .ec-brand span { color: ${TOKENS.rust}; }
      .ec-sub { font-size: 12.5px; color: ${TOKENS.textSoft}; margin-top: 2px; }
      .ec-content { flex: 1; padding: 18px 18px 100px; overflow-y: auto; }
      .ec-card { background: ${TOKENS.surface}; border: 1px solid ${TOKENS.border}; border-radius: 10px; padding: 16px; margin-bottom: 14px; }
      .ec-card h3 { margin: 0 0 12px; font-size: 15px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
      .ec-field { margin-bottom: 12px; max-width: 100%; }
      .ec-field label { display: block; font-size: 12.5px; color: ${TOKENS.textSoft}; margin-bottom: 5px; }
      .ec-field input, .ec-field select, .ec-field textarea {
        width: 100%; padding: 10px 11px; border: 1px solid ${TOKENS.border}; border-radius: 7px;
        font-size: 14.5px; font-family: inherit; background: #fff; color: ${TOKENS.text};
      }
      .ec-field input[type="date"] { font-size: 13.5px; min-width: 0; width: 100%; max-width: 100%; box-sizing: border-box; display: block; }
      .ec-fecha-display {
        width: 100%; padding: 10px 11px; border: 1px solid ${TOKENS.border}; border-radius: 7px;
        font-size: 14.5px; font-family: inherit; background: #fff; color: ${TOKENS.text}; box-sizing: border-box;
      }
      .ec-field input:disabled { background: ${TOKENS.cream}; color: ${TOKENS.textSoft}; }
      .ec-field input:focus, .ec-field select:focus, .ec-field textarea:focus { outline: 2px solid ${TOKENS.olive}; outline-offset: 1px; }
      .ec-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
      .ec-row2 > .ec-field { min-width: 0; }
      .ec-row2 > .ec-field input, .ec-row2 > .ec-field select { min-width: 0; width: 100%; box-sizing: border-box; }
      .ec-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; border: none; border-radius: 7px; padding: 11px 16px; font-size: 14.5px; font-weight: 600; font-family: inherit; cursor: pointer; }
      .ec-btn:focus-visible { outline: 2px solid ${TOKENS.oliveDark}; outline-offset: 2px; }
      .ec-btn-primary { background: ${TOKENS.olive}; color: #fff; }
      .ec-btn-primary:hover { background: ${TOKENS.oliveDark}; }
      .ec-btn-rust { background: ${TOKENS.rust}; color: #fff; }
      .ec-btn-rust:hover { background: ${TOKENS.rustDark}; }
      .ec-btn-ghost { background: transparent; color: ${TOKENS.textSoft}; border: 1px solid ${TOKENS.border}; }
      .ec-btn-block { width: 100%; }
      .ec-btn[disabled] { opacity: 0.55; cursor: default; }
      .ec-pedido-row { border: 1px solid ${TOKENS.border}; border-radius: 8px; padding: 11px 12px; margin-bottom: 9px; background: #fff; }
      .ec-pedido-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; }
      .ec-pedido-cliente { font-weight: 600; font-size: 14.5px; }
      .ec-pedido-meta { font-size: 12.5px; color: ${TOKENS.textSoft}; margin-top: 2px; }
      .ec-linea { display: flex; justify-content: space-between; font-size: 13px; padding: 4px 0; border-top: 1px dashed ${TOKENS.border}; }
      .ec-subtotal { display: flex; justify-content: space-between; font-size: 13.5px; font-weight: 600; padding-top: 6px; margin-top: 4px; border-top: 1px solid ${TOKENS.border}; }
      .ec-badge { font-size: 11.5px; font-weight: 600; padding: 3px 9px; border-radius: 20px; white-space: nowrap; }
      .ec-badge-pend { background: #FDF0D2; color: #8A6A21; }
      .ec-badge-proceso { background: #DCEAF7; color: ${TOKENS.rustDark}; }
      .ec-badge-desp { background: #DDF1E4; color: #1E6B3C; }
      .ec-badge-a { background: #DDF1E4; color: #1E6B3C; }
      .ec-badge-b { background: #FDF0D2; color: #8A6A21; }
      .ec-badge-c { background: #FBE4E1; color: #9A2E25; }
      .ec-note { margin-top: 7px; font-size: 12.5px; padding: 7px 9px; border-radius: 6px; background: ${TOKENS.cream}; }
      .ec-note.warn { background: #FBE4E1; color: #9A2E25; }
      .ec-tabbar { position: sticky; bottom: 0; display: flex; border-top: 1px solid ${TOKENS.border}; background: ${TOKENS.surface}; }
      .ec-tab { flex: 1; border: none; background: transparent; padding: 10px 4px 12px; display: flex; flex-direction: column; align-items: center; gap: 4px; font-family: inherit; font-size: 10.5px; font-weight: 600; color: ${TOKENS.textSoft}; cursor: pointer; }
      .ec-tab.active { color: ${TOKENS.rust}; }
      .ec-progress-track { width: 100%; height: 12px; background: ${TOKENS.cream}; border-radius: 20px; overflow: hidden; border: 1px solid ${TOKENS.border}; }
      .ec-progress-fill { height: 100%; background: ${TOKENS.olive}; border-radius: 20px 0 0 20px; transition: width 0.4s ease; }
      .ec-big-num { font-family: 'Fraunces', serif; font-size: 34px; font-weight: 600; line-height: 1; }
      .ec-login-wrap { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 32px 26px; }
      .ec-admin-tabs { display: flex; gap: 6px; padding: 14px 20px; border-bottom: 1px solid ${TOKENS.border}; flex-wrap: wrap; }
      .ec-admin-tab { border: 1px solid ${TOKENS.border}; background: #fff; border-radius: 7px; padding: 8px 13px; font-size: 13px; font-weight: 600; color: ${TOKENS.textSoft}; cursor: pointer; font-family: inherit; display: flex; align-items: center; gap: 6px; }
      .ec-admin-tab.active { background: ${TOKENS.oliveDark}; color: #fff; border-color: ${TOKENS.oliveDark}; }
      .ec-table { width: 100%; border-collapse: collapse; }
      .ec-table th { text-align: left; font-size: 12px; color: ${TOKENS.textSoft}; padding: 6px 8px; border-bottom: 1px solid ${TOKENS.border}; white-space: nowrap; }
      .ec-table td { padding: 7px 8px; border-bottom: 1px solid ${TOKENS.border}; font-size: 13.5px; vertical-align: top; }
      .ec-error { color: ${TOKENS.danger}; font-size: 13px; margin-top: 8px; }
      .ec-ok { color: #1E6B3C; font-size: 13px; margin-top: 8px; }
      .ec-empty { text-align: center; color: ${TOKENS.textSoft}; font-size: 13.5px; padding: 30px 10px; }
      .ec-row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .ec-select-inline { padding: 5px 7px; border-radius: 6px; border: 1px solid ${TOKENS.border}; font-family: inherit; font-size: 12.5px; }
      .ec-summary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
      .ec-summary-item { background: ${TOKENS.cream}; border-radius: 8px; padding: 10px; }
      .ec-summary-item .label { font-size: 11px; color: ${TOKENS.textSoft}; }
      .ec-summary-item .value { font-size: 16px; font-weight: 600; }
      @keyframes spin { to { transform: rotate(360deg); } }
    `}</style>
  );
}

// Botón de recargar: el ícono gira y el botón queda deshabilitado hasta que termina de actualizar.
function BotonRecargar({ onClick }) {
  const [cargando, setCargando] = useState(false);
  const tocar = async () => {
    if (cargando) return;
    setCargando(true);
    try { await onClick(); } catch (e) { /* el error lo muestra cada pantalla */ }
    setCargando(false);
  };
  return (
    <button type="button" className="ec-btn ec-btn-ghost" style={{ padding: "5px 9px" }} disabled={cargando} onClick={tocar} aria-label="Actualizar">
      <RefreshCw size={13} style={cargando ? { animation: "spin 0.9s linear infinite" } : undefined} />
    </button>
  );
}

function Spinner({ label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: 24, color: TOKENS.textSoft, fontSize: 13.5 }}>
      <Loader2 size={16} style={{ animation: "spin 0.9s linear infinite" }} />
      {label || "Cargando..."}
    </div>
  );
}

// Solo el primer nombre, con la primera letra en mayúscula ("EUGENIA GALOTTO" -> "Eugenia").
function nombreCorto(nombre) {
  const p = String(nombre || "").trim().split(/\s+/)[0] || "";
  return p.charAt(0).toLocaleUpperCase("es") + p.slice(1).toLocaleLowerCase("es");
}

// Saludo según la hora en Argentina: día hasta las 12, tarde hasta las 20, noche el resto.
function saludoSegunHora() {
  const hora = Number(new Date().toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "America/Argentina/Buenos_Aires" }).slice(0, 2));
  if (hora >= 5 && hora < 12) return "Buenos días";
  if (hora >= 12 && hora < 20) return "Buenas tardes";
  return "Buenas noches";
}

function fmtMoney(n) {
  return "$" + Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 0 });
}
// Para premios: muestra hasta 2 decimales solo si los hay ($1.234,50).
function fmtMoney2(n) {
  return "$" + Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
// Lee un monto escrito a mano: acepta "30000", "30.000", "30.000,50", "30000,5" y "30000.50".
function parseMontoInput(t) {
  let x = String(t || "").replace(/[^0-9.,]/g, "");
  if (!x) return 0;
  const c = x.lastIndexOf(","), p = x.lastIndexOf(".");
  if (c !== -1 && p !== -1) {
    const dec = c > p ? "," : ".";
    x = dec === "," ? x.replace(/\./g, "").replace(",", ".") : x.replace(/,/g, "");
  } else if (c !== -1) {
    x = (x.match(/,/g).length === 1 && /,\d{1,2}$/.test(x)) ? x.replace(",", ".") : x.replace(/,/g, "");
  } else if (p !== -1) {
    x = (x.match(/\./g).length === 1 && /\.\d{1,2}$/.test(x)) ? x : x.replace(/\./g, "");
  }
  const n = Number(x);
  return isFinite(n) ? Math.round(n * 100) / 100 : 0;
}
function claseBadgeEstado(estado) {
  if (estado === "DESPACHADO") return "ec-badge-desp";
  if (estado === "EN PROCESO") return "ec-badge-proceso";
  return "ec-badge-pend";
}
function etiquetaEstado(estado) {
  if (estado === "DESPACHADO") return "Despachado";
  if (estado === "EN PROCESO") return "En proceso";
  return "Pendiente";
}
// Para un grupo de líneas (un pedido, o todos los pendientes juntos):
// si alguna está "en proceso", mostramos ese estado; si no, Pendiente.
function estadoAgregado(lineas) {
  if (lineas.every((l) => l.estado === "DESPACHADO")) return "DESPACHADO";
  if (lineas.some((l) => l.estado === "PENDIENTE")) return "PENDIENTE";
  return "EN PROCESO";
}
function currentMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function fechaHoy() {
  return new Date().toISOString().slice(0, 10);
}

class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { error: null }; }
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <>
          <GlobalStyle />
          <div className="ec-shell"><div className="ec-content"><div className="ec-card">
            <h3 style={{ color: TOKENS.danger }}><AlertTriangle size={16} /> Se produjo un error</h3>
            <div style={{ fontSize: 13, color: TOKENS.textSoft, wordBreak: "break-word" }}>{this.state.error.message || String(this.state.error)}</div>
            <button type="button" className="ec-btn ec-btn-primary" style={{ marginTop: 12 }} onClick={() => (window.__repararApp ? window.__repararApp() : window.location.reload())}>Reparar la app</button>
          </div></div></div>
        </>
      );
    }
    return this.props.children;
  }
}

// ---------------- LOGIN ----------------

function LoginScreen({ vendors, onVendorLogin, onAdminLogin, onPedidosLogin }) {
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError("");
    // El administrador entra con el usuario "admin" y su contraseña, en los mismos campos que los vendedores.
    if (usuario.trim().toLowerCase() === "admin") {
      if (password === ADMIN_PASSWORD) onAdminLogin();
      else setError("Usuario o contraseña incorrectos.");
      return;
    }
    if (usuario.trim().toLowerCase() === PEDIDOS_USUARIO) {
      if (password === PEDIDOS_PASSWORD) onPedidosLogin();
      else setError("Usuario o contraseña incorrectos.");
      return;
    }
    if (!vendors || vendors.length === 0) { setError("No hay vendedores cargados todavía."); return; }
    const v = vendors.find((v) => (v.usuario || "").trim().toLowerCase() === usuario.trim().toLowerCase());
    if (!v || v.password !== password) { setError("Usuario o contraseña incorrectos."); return; }
    onVendorLogin(v.id);
  };

  return (
    <div className="ec-shell">
      <div className="ec-login-wrap">
        <img src="/logo.png" alt="El Castaño" style={{ display: "block", width: "72%", maxWidth: 280, margin: "0 auto 14px" }} />
        <div className="ec-sub" style={{ marginBottom: 30, textAlign: "center", letterSpacing: 2.5, fontWeight: 600 }}>ALIMENTOS NATURALES</div>
        <div onKeyDown={(e) => { if (e.key === "Enter") submit(e); }}>
          <div className="ec-field"><label>Usuario</label><input value={usuario} onChange={(e) => setUsuario(e.target.value)} placeholder="tu usuario" autoComplete="username" /></div>
          <div className="ec-field"><label>Contraseña</label><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••" autoComplete="current-password" /></div>
          {error && <div className="ec-error">{error}</div>}
          <button type="button" onClick={submit} className="ec-btn ec-btn-rust ec-btn-block" style={{ marginTop: 6 }}>Iniciar sesión</button>
        </div>
      </div>
    </div>
  );
}

// ---------------- VENDOR APP ----------------

function VendorApp({ vendor, products, onLogout }) {
  const [tab, setTab] = useState("pedidos");
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [pedidosMes, setPedidosMes] = useState(null);
  const [pedidosError, setPedidosError] = useState("");
  const [rendiciones, setRendiciones] = useState(null);
  const [rendicionesError, setRendicionesError] = useState("");
  const [stock, setStock] = useState(null);
  const [stockError, setStockError] = useState("");
  const [suscripto, setSuscripto] = useState(null);
  const [activando, setActivando] = useState(false);
  const [avisos, setAvisos] = useState([]);
  const [avisoAbierto, setAvisoAbierto] = useState(null);
  const [datosAvisos, setDatosAvisos] = useState({});
  const [cargandoAvisos, setCargandoAvisos] = useState(false);
  const mesActualVendor = sheets.mesDeFecha(fechaHoy());

  const cargarPedidosMes = useCallback(async () => {
    if (!vendor.sheetUrl) return;
    setPedidosError("");
    try { setPedidosMes(await sheets.fetchPedidosSheet(vendor.sheetUrl, mesActualVendor)); }
    catch (e) { setPedidosError(e.message); }
  }, [vendor.sheetUrl, mesActualVendor]);

  const cargarRendiciones = useCallback(async () => {
    if (!vendor.sheetUrl) return;
    setRendicionesError("");
    try { setRendiciones(await sheets.fetchRendicionesSheet(vendor.sheetUrl)); }
    catch (e) { setRendicionesError(e.message); }
  }, [vendor.sheetUrl]);

  const cargarStock = useCallback(async () => {
    if (!vendor.sheetUrl) return;
    setStockError("");
    try { setStock(await sheets.fetchStockSheet(vendor.sheetUrl)); }
    catch (e) { setStockError(e.message); }
  }, [vendor.sheetUrl]);

  useEffect(() => { cargarPedidosMes(); }, [cargarPedidosMes]);
  useEffect(() => { cargarRendiciones(); }, [cargarRendiciones]);
  useEffect(() => { cargarStock(); }, [cargarStock]);
  useEffect(() => {
    if (!soportaPush()) { setSuscripto(false); return; }
    yaEstaSuscripto().then(setSuscripto);
    // Si el celu ya tiene el permiso, lo registramos también para este vendedor.
    registrarSiYaSuscripto(vendor.id).catch(() => {});
  }, [vendor.id]);

  const cargarAvisos = useCallback(async () => {
    try { setAvisos(await db.fetchNotificaciones(vendor.id)); } catch (e) {}
  }, [vendor.id]);
  useEffect(() => { cargarAvisos(); }, [cargarAvisos]);

  // Al volver a la app (por ejemplo desde una notificación) se refrescan los avisos.
  useEffect(() => {
    const alVolver = () => { if (document.visibilityState === "visible") cargarAvisos(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [cargarAvisos]);

  const abrirAviso = useCallback((id) => {
    setTab("avisos");
    setAvisoAbierto(id || null);
    cargarAvisos();
  }, [cargarAvisos]);

  // Abrir un aviso desde la notificación: con la app cerrada llega por la URL
  // (?aviso=ID); con la app abierta, por un mensaje del service worker.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("aviso");
    if (id) {
      abrirAviso(id);
      window.history.replaceState({}, "", window.location.pathname);
    }
    const alMensaje = (e) => { if (e.data && e.data.tipo === "abrirAviso") abrirAviso(e.data.avisoId); };
    if ("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message", alMensaje);
    return () => { if ("serviceWorker" in navigator) navigator.serviceWorker.removeEventListener("message", alMensaje); };
  }, [abrirAviso]);

  // Al ver los avisos se leen de la planilla los meses a los que se refieren,
  // para mostrar cajas y faltantes actualizados.
  const mesesAvisosKey = useMemo(
    () => Array.from(new Set(avisos.filter((a) => a.mes).map((a) => a.mes))).join("|"),
    [avisos]
  );
  useEffect(() => {
    if (tab !== "avisos" || !vendor.sheetUrl || !mesesAvisosKey) return;
    let cancelado = false;
    setCargandoAvisos(true);
    Promise.all(mesesAvisosKey.split("|").map(async (mes) => {
      try {
        const data = await sheets.fetchPedidosSheet(vendor.sheetUrl, mes);
        if (!cancelado) setDatosAvisos((prev) => ({ ...prev, [mes.toLowerCase()]: data }));
      } catch (e) {
        if (!cancelado) setDatosAvisos((prev) => ({ ...prev, [mes.toLowerCase()]: prev[mes.toLowerCase()] || null }));
      }
    })).then(() => { if (!cancelado) setCargandoAvisos(false); });
    return () => { cancelado = true; };
  }, [tab, mesesAvisosKey, vendor.sheetUrl]);

  // Un aviso abierto se marca como leído.
  useEffect(() => {
    if (!avisoAbierto) return;
    const a = avisos.find((x) => x.id === avisoAbierto);
    if (a && !a.leida) {
      setAvisos((prev) => prev.map((x) => (x.id === a.id ? { ...x, leida: true } : x)));
      db.marcarNotificacionLeida(a.id).catch(() => {});
    }
  }, [avisoAbierto, avisos]);

  const eliminarAviso = async (id) => {
    setAvisos((prev) => prev.filter((x) => x.id !== id));
    setAvisoAbierto(null);
    try { await db.eliminarNotificacion(id); } catch (e) { cargarAvisos(); }
  };

  const leerTodos = () => {
    setAvisos((prev) => prev.map((x) => ({ ...x, leida: true })));
    db.marcarTodasLeidas(vendor.id).catch(() => {});
  };
  const noLeidos = avisos.filter((a) => !a.leida).length;

  const activarNotificaciones = async () => {
    setActivando(true);
    try { await suscribirVendedor(vendor.id); setSuscripto(true); }
    catch (e) { alert(e.message); }
    setActivando(false);
  };

  return (
    <div className="ec-shell">
      <div className="ec-topbar">
        <div><img src="/logo.png" alt="El Castaño" style={{ height: 22 }} /><div className="ec-sub" style={{ marginTop: 4 }}>{saludoSegunHora()}, {nombreCorto(vendor.nombre)}</div></div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button className="ec-btn ec-btn-ghost" style={{ position: "relative" }} onClick={() => { setTab("avisos"); setAvisoAbierto(null); }} aria-label="Avisos">
            <Bell size={14} />
            {noLeidos > 0 && (
              <span style={{ position: "absolute", top: -7, right: -7, background: TOKENS.rust, color: "#fff", borderRadius: 10, fontSize: 10, fontWeight: 700, minWidth: 17, height: 17, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 4px" }}>{noLeidos}</span>
            )}
          </button>
          <div style={{ position: "relative" }}>
            <button className="ec-btn ec-btn-ghost" onClick={() => setMenuAbierto((v) => !v)} aria-label="Menú" aria-expanded={menuAbierto} title="Menú"
              style={menuAbierto || tab === "catalogos" || tab === "terminos" ? { background: TOKENS.cream } : undefined}>
              <Menu size={16} />
            </button>
            {menuAbierto && (
              <>
                <div onClick={() => setMenuAbierto(false)} style={{ position: "fixed", inset: 0, zIndex: 40 }} />
                <div role="menu" style={{ position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 50, minWidth: 270, background: "#fff", border: `1px solid ${TOKENS.border || "#E3E0D8"}`, borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.14)", padding: 6 }}>
                  {[
                    { icono: <BookOpen size={16} />, texto: "Catálogos", accion: () => setTab("catalogos") },
                    { icono: <Database size={16} />, texto: "Base de datos", nota: "Próximamente", deshabilitado: true },
                    { icono: <ShieldCheck size={16} />, texto: "Términos y condiciones", accion: () => setTab("terminos"), deshabilitado: !terminosHabilitadosPara(vendor), nota: terminosHabilitadosPara(vendor) ? undefined : "Próximamente" },
                    { icono: <LogOut size={16} />, texto: "Cerrar sesión", accion: onLogout, peligro: true },
                  ].map((it) => (
                    <button key={it.texto} type="button" role="menuitem" disabled={it.deshabilitado}
                      onClick={() => { setMenuAbierto(false); if (it.accion) it.accion(); }}
                      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "11px 12px", background: "none", border: "none", borderRadius: 8, cursor: it.deshabilitado ? "default" : "pointer", font: "inherit", fontSize: 14, textAlign: "left", color: it.deshabilitado ? TOKENS.textSoft : it.peligro ? TOKENS.danger : TOKENS.text, opacity: it.deshabilitado ? 0.6 : 1 }}>
                      {it.icono}<span style={{ flex: 1, whiteSpace: "nowrap" }}>{it.texto}</span>
                      {it.nota && <span style={{ fontSize: 11, fontStyle: "italic" }}>{it.nota}</span>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="ec-content">
        {(rendiciones || []).filter((r) => rendicionVencida(r) !== null).length > 0 && (() => {
          const venc = rendiciones.filter((r) => rendicionVencida(r) !== null);
          const masVieja = venc.reduce((a, b) => (rendicionVencida(b) > rendicionVencida(a) ? b : a));
          return (
            <div role="button" onClick={() => setTab("rendiciones")} style={{ background: "#FBE3E0", border: `1px solid ${TOKENS.danger}`, color: TOKENS.danger, borderRadius: 12, padding: "12px 14px", marginBottom: 12, display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
              <AlertTriangle size={20} style={{ flexShrink: 0 }} />
              <div style={{ fontSize: 14, fontWeight: 600 }}>
                {venc.length === 1 ? "Tenés 1 rendición" : `Tenés ${venc.length} rendiciones`} con más de {DIAS_RENDICION_VENCIDA} días sin pagar.
                <div style={{ fontWeight: 400, fontSize: 13 }}>La más antigua es del {masVieja.fecha}. Tocá para verla.</div>
              </div>
            </div>
          );
        })()}
        {suscripto === false && soportaPush() && (
          <div className="ec-card" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Bell size={18} style={{ color: TOKENS.rust, flexShrink: 0 }} />
              <span style={{ fontSize: 13 }}>Activá los avisos para enterarte apenas se despache tu pedido de la semana.</span>
            </div>
            <button className="ec-btn ec-btn-primary" style={{ flexShrink: 0, padding: "8px 12px", fontSize: 13 }} disabled={activando} onClick={activarNotificaciones}>
              {activando ? <Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> : "Activar"}
            </button>
          </div>
        )}
        {!vendor.sheetUrl && (
          <div className="ec-card"><div className="ec-error" style={{ marginTop: 0 }}>
            Todavía no tenés una planilla vinculada. Pedile al administrador que la cargue en tu ficha.
          </div></div>
        )}
        {tab === "avisos" && <AvisosTab avisos={avisos} abierto={avisoAbierto} setAbierto={setAvisoAbierto} onLeerTodos={leerTodos} onIrAPedidos={() => setTab("pedidos")} onEliminar={eliminarAviso} datosPorMes={datosAvisos} cargando={cargandoAvisos} vendor={vendor} />}
        {tab === "catalogos" && <CatalogosTab />}
        {terminosHabilitadosPara(vendor) && tab === "terminos" && <TerminosCard vendor={vendor} />}
        {tab === "pedidos" && <PedidosTab vendor={vendor} products={products} pedidos={pedidosMes} loadError={pedidosError} onChanged={cargarPedidosMes} mesReal={mesActualVendor} mesRealClave={currentMonthKey()} />}
        {tab === "objetivo" && <ObjetivoTab vendor={vendor} pedidos={pedidosMes} loadError={pedidosError} mesRealNombre={mesActualVendor} mesRealClave={currentMonthKey()} />}
        {tab === "equipo" && <EquipoTab vendor={vendor} mesRealNombre={mesActualVendor} mesRealClave={currentMonthKey()} />}
        {tab === "stock" && <StockTab vendor={vendor} products={products} stock={stock} loadError={stockError} onChanged={cargarStock} />}
        {tab === "rendiciones" && <RendicionesTab vendor={vendor} rendiciones={rendiciones} error={rendicionesError} onChanged={cargarRendiciones} />}
      </div>
      <div className="ec-tabbar">
        <TabBtn active={tab === "pedidos"} onClick={() => setTab("pedidos")} icon={<ClipboardList size={17} />} label="Pedidos" />
        <TabBtn active={tab === "objetivo"} onClick={() => setTab("objetivo")} icon={<Target size={17} />} label="Objetivo" />
        <TabBtn active={tab === "equipo"} onClick={() => setTab("equipo")} icon={<Users size={17} />} label="Equipo" />
        <TabBtn active={tab === "stock"} onClick={() => setTab("stock")} icon={<Package size={17} />} label="Stock" />
        <TabBtn active={tab === "rendiciones"} onClick={() => setTab("rendiciones")} icon={<Wallet size={17} />} label="Rendiciones" />

      </div>
    </div>
  );
}

function TabBtn({ active, onClick, icon, label }) {
  return <button className={`ec-tab ${active ? "active" : ""}`} onClick={onClick}>{icon}{label}</button>;
}

// Muestra la fecha con nuestro propio formato y estilo (igual a los demás
// campos), pero el selector nativo de calendario del celular sigue debajo,
// invisible, para que se siga pudiendo tocar y elegir con el dedo como
// siempre. Así evitamos que iOS/Android dibujen el cuadro a su manera.
function FechaField({ label, value, onChange }) {
  const d = new Date(value + "T00:00:00");
  const valido = !isNaN(d.getTime());
  const texto = valido ? `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}` : "Elegir fecha";
  return (
    <div className="ec-field">
      <label>{label}</label>
      <div style={{ position: "relative", overflow: "hidden", borderRadius: 7 }}>
        <div className="ec-fecha-display">{texto}</div>
        <input
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => { try { e.currentTarget.showPicker && e.currentTarget.showPicker(); } catch (_) {} }}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, border: "none", padding: 0, margin: 0, cursor: "pointer" }}
        />
      </div>
    </div>
  );
}

// Igual que FechaField pero para elegir mes (<input type="month">), que en
// el celu tiene el mismo problema de desborde que el de fecha.
function MesField({ label, value, onChange }) {
  const [anio, mesNum] = String(value).split("-");
  const nombreMes = sheets.nombreMesDeValor(value);
  const texto = nombreMes ? `${nombreMes} ${anio}` : "Elegir mes";
  return (
    <div className="ec-field">
      {label && <label>{label}</label>}
      <div style={{ position: "relative", overflow: "hidden", borderRadius: 7 }}>
        <div className="ec-fecha-display">{texto}</div>
        <input
          type="month"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => { try { e.currentTarget.showPicker && e.currentTarget.showPicker(); } catch (_) {} }}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, border: "none", padding: 0, margin: 0, cursor: "pointer" }}
        />
      </div>
    </div>
  );
}

// Buscador de producto con autocompletado — reemplaza al <select> nativo,
// que se vuelve inusable con más de unos pocos cientos de productos.
function ProductPicker({ products, value, onChange, placeholder, categoria }) {
  // Si se indica categoría, solo se ofrecen los productos con precio mayor a 0 en esa categoría.
  const productosDisponibles = useMemo(
    () => (categoria ? products.filter((p) => db.tienePrecio(p, categoria)) : products),
    [products, categoria]
  );
  products = productosDisponibles;
  const seleccionado = products.find((p) => p.id === value);
  const [query, setQuery] = useState(seleccionado?.nombre || "");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const boxRef = React.useRef(null);

  useEffect(() => {
    const actual = products.find((p) => p.id === value);
    setQuery(actual?.nombre || "");
  }, [value, products]);

  const filtrados = useMemo(() => {
    const limpiar = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const palabras = limpiar(query).trim().split(/\s+/).filter(Boolean);
    const base = palabras.length
      ? products.filter((p) => { const n = limpiar(p.nombre); return palabras.every((w) => n.includes(w)); })
      : products;
    return base.slice(0, 40);
  }, [query, products]);

  useEffect(() => {
    function onClickOutside(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const elegir = (p) => {
    onChange(p.id);
    setQuery(p.nombre);
    setOpen(false);
  };

  return (
    <div ref={boxRef} style={{ position: "relative" }}>
      <input
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setHighlight(0); if (!e.target.value) onChange(""); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHighlight((h) => Math.min(h + 1, filtrados.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHighlight((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); if (filtrados[highlight]) elegir(filtrados[highlight]); }
          else if (e.key === "Escape") { setOpen(false); }
        }}
        placeholder={placeholder || "Escribí para buscar..."}
        autoComplete="off"
      />
      {open && (
        <div style={{
          position: "absolute", top: "100%", left: 0, right: 0, zIndex: 20,
          background: "#fff", border: `1px solid ${TOKENS.border}`, borderRadius: 8,
          maxHeight: 220, overflowY: "auto", marginTop: 4, boxShadow: "0 6px 16px rgba(0,60,105,0.12)",
        }}>
          {filtrados.length === 0 ? (
            <div style={{ padding: "10px 12px", fontSize: 13, color: TOKENS.textSoft }}>Sin resultados</div>
          ) : (
            filtrados.map((p, i) => (
              <div
                key={p.id}
                onMouseDown={(e) => { e.preventDefault(); elegir(p); }}
                style={{
                  padding: "9px 12px", fontSize: 13.5, cursor: "pointer",
                  background: i === highlight ? TOKENS.cream : "transparent",
                }}
              >
                {p.nombre}
              </div>
            ))
          )}
          {products.length > 40 && filtrados.length === 40 && (
            <div style={{ padding: "7px 12px", fontSize: 11.5, color: TOKENS.textSoft, borderTop: `1px solid ${TOKENS.border}` }}>
              Mostrando los primeros 40 resultados — seguí escribiendo para afinar la búsqueda.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function lunesDe(fecha) {
  const d = new Date(fecha);
  const dia = (d.getDay() + 6) % 7; // 0 = lunes
  d.setDate(d.getDate() - dia);
  d.setHours(0, 0, 0, 0);
  return d;
}
function infoSemana(diaDelMes, referencia) {
  const fecha = new Date(referencia.getFullYear(), referencia.getMonth(), diaDelMes);
  const lunes = lunesDe(fecha);
  const domingo = new Date(lunes);
  domingo.setDate(domingo.getDate() + 6);
  const fmt = (d) => `${d.getDate()}/${d.getMonth() + 1}`;
  return { key: lunes.toISOString().slice(0, 10), label: `Semana del ${fmt(lunes)} al ${fmt(domingo)}` };
}

function fmtFechaAviso(iso) {
  const [, m, d] = String(iso).split("-");
  return `${Number(d)}/${Number(m)}`;
}

// Bandeja de avisos del vendedor. Al abrir uno se muestra el detalle.
// Arma los datos del PDF de un despacho a partir de las líneas del mes (en vivo).
function datosResumenDespacho(datos, fecha, despacho, vendor, mesNombre) {
  const delDespacho = datos.filter((l) => l.despachado && l.fechaDespacho === fecha);
  const porProducto = new Map();
  const porCategoria = {};
  const mapaClientes = new Map();
  delDespacho.forEach((l) => {
    const entregadas = unidadesEntregadas(l);
    if (entregadas <= 0) return;
    const total = Number(l.total) || entregadas * Number(l.precio || 0);
    porProducto.set(l.producto, (porProducto.get(l.producto) || 0) + entregadas);
    porCategoria[l.categoria] = (porCategoria[l.categoria] || 0) + total;
    const cliente = String(l.cliente || "").trim() || "Sin cliente";
    const clave = `${cliente}\u0001${l.categoria}`;
    const previo = mapaClientes.get(clave) || { cliente, categoria: l.categoria, total: 0, prod: new Map() };
    previo.total += total;
    const precioU = Number(l.precio) || (entregadas ? total / entregadas : 0);
    const kp = `${l.producto}\u0001${precioU}`;
    const pp = previo.prod.get(kp) || { producto: l.producto, unidades: 0, precio: precioU, subtotal: 0 };
    pp.unidades += entregadas; pp.subtotal += total;
    previo.prod.set(kp, pp);
    mapaClientes.set(clave, previo);
  });
  // Faltantes: solo lo que se marcó como faltante en las líneas de este despacho.
  const mapaFalt = new Map();
  delDespacho.forEach((l) => sumarFaltante(mapaFalt, l.producto, unidadesFalt(l)));
  const alfabetico = (x, y) => String(x.producto).localeCompare(String(y.producto), "es", { sensitivity: "base" });
  return {
    vendorNombre: vendor.nombre, fecha, mesNombre,
    cajas: despacho && despacho.cajas ? despacho.cajas : null,
    nota: despacho && despacho.nota ? despacho.nota : "",
    productos: Array.from(porProducto, ([producto, unidades]) => ({ producto, unidades })).sort(alfabetico),
    faltantes: Array.from(mapaFalt, ([producto, n]) => ({ producto, n })).sort(alfabetico),
    porCategoria, pctMinorista: vendor.comision || 0,
    porCliente: Array.from(mapaClientes.values()).map((c) => ({ cliente: c.cliente, categoria: c.categoria, total: c.total, productos: Array.from(c.prod.values()).sort(alfabetico) })).sort((x, y) => String(x.cliente).localeCompare(String(y.cliente), "es", { sensitivity: "base" })),
  };
}

function AvisosTab({ avisos, abierto, setAbierto, onLeerTodos, onIrAPedidos, onEliminar, datosPorMes, cargando, vendor }) {
  const noLeidos = avisos.filter((a) => !a.leida).length;
  const [descargandoAviso, setDescargandoAviso] = useState(null);
  const descargarResumen = async (a, datos, fecha, despacho) => {
    setDescargandoAviso(a.id);
    try {
      await descargarResumenDespacho(datosResumenDespacho(datos, fecha, despacho, vendor, a.mes));
    } catch (e) { alert("No se pudo generar el PDF: " + e.message); }
    setDescargandoAviso(null);
  };
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "4px 0 10px" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.textSoft }}>AVISOS</span>
        {noLeidos > 0 && (
          <button className="ec-btn ec-btn-ghost" style={{ padding: "5px 9px", fontSize: 12 }} onClick={onLeerTodos}>Marcar todos como leídos</button>
        )}
      </div>
      {avisos.length === 0 ? (
        <div className="ec-empty">Todavía no tenés avisos. Cuando despachemos tus pedidos, aparecen acá.</div>
      ) : (
        avisos.map((a) => {
          const abiertoEste = abierto === a.id;
          // Los avisos de un despacho por fecha muestran cajas y faltantes EN VIVO
          // (de la planilla), así si después cambian el aviso no queda desactualizado.
          // Los avisos viejos (que traían la semana del pedido) se asocian al despacho
          // por su fecha, así también se actualizan.
          const nuevoFormato = !!a.semana && a.semana.indexOf("D:") === 0;
          const fechaDesp = nuevoFormato ? a.semana.slice(2) : (a.fechaDespacho || "");
          const datos = a.mes ? datosPorMes[a.mes.toLowerCase()] : null;
          const hayEnVivo = !!datos && !!fechaDesp && datos.some((l) => l.despachado && l.fechaDespacho === fechaDesp);
          const despachoVivo = hayEnVivo ? (datos.despachos || []).find((d) => d.semana === "D:" + fechaDesp && d.mes.toLowerCase() === a.mes.toLowerCase()) : null;
          const cajas = hayEnVivo ? (despachoVivo && despachoVivo.cajas ? despachoVivo.cajas : null) : a.cajas;
          const faltantes = hayEnVivo ? faltantesDeDespacho(datos, fechaDesp) : a.faltantes;
          // Si el despacho ya no existe en la planilla (se deshizo), el aviso no se muestra.
          if (nuevoFormato && datos && !hayEnVivo) return null;
          return (
            <div className="ec-card" key={a.id} style={!a.leida ? { borderColor: TOKENS.rust } : undefined}>
              <div className="ec-pedido-top" style={{ cursor: "pointer" }} onClick={() => setAbierto(abiertoEste ? null : a.id)}>
                <div>
                  <div className="ec-pedido-cliente">
                    {!a.leida && <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 4, background: TOKENS.rust, marginRight: 7 }} />}
                    Pedidos despachados
                  </div>
                  <div className="ec-pedido-meta">{fmtFechaAviso(a.fechaDespacho)}{!nuevoFormato && !hayEnVivo && a.semanaLabel ? ` · Semana del ${a.semanaLabel}` : ""}</div>
                </div>
                <ChevronRight size={16} style={{ transform: abiertoEste ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} />
              </div>
              {abiertoEste && (
                <div style={{ marginTop: 10, borderTop: `1px solid ${TOKENS.border}`, paddingTop: 10, fontSize: 14, lineHeight: 1.65 }}>
                  <div>Tus pedidos se despacharon el <b>{fmtFechaAviso(a.fechaDespacho)}</b>.</div>
                  {cargando && !!a.mes ? (
                    <div style={{ color: TOKENS.textSoft }}>Actualizando detalle...</div>
                  ) : (
                    <>
                      {cajas ? <div>Recibís <b>{cajas} {cajas === 1 ? "caja" : "cajas"}</b>.</div> : null}
                      <div>{faltantes.length > 0 ? <>Faltante: <b>{faltantes.join(", ")}</b></> : "Sin faltantes."}</div>
                    </>
                  )}
                  <div style={{ color: TOKENS.textSoft, marginTop: 6 }}>Revisá el detalle de tus pedidos para más información.</div>
                  <div className="ec-row-actions" style={{ marginTop: 12 }}>
                    <button className="ec-btn ec-btn-primary" onClick={onIrAPedidos}>Ver mis pedidos</button>
                    {hayEnVivo && !cargando && (
                      <button className="ec-btn ec-btn-ghost" disabled={descargandoAviso === a.id} onClick={() => descargarResumen(a, datos, fechaDesp, despachoVivo)}>
                        {descargandoAviso === a.id ? <Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> : <FileDown size={14} />} Descargar PDF
                      </button>
                    )}
                    <button className="ec-btn ec-btn-ghost" onClick={() => { if (window.confirm("¿Borrar este aviso?")) onEliminar(a.id); }} aria-label="Borrar aviso">
                      <Trash2 size={14} /> Borrar
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })
      )}
    </>
  );
}

// Resumen de un despacho: faltantes (o "Sin faltantes"), cajas y nota.
function ResumenDespacho({ faltantes, despacho }) {
  return (
    <div style={{ marginTop: 10, padding: "9px 11px", background: TOKENS.cream, borderRadius: 8, fontSize: 13, lineHeight: 1.55 }}>
      <div>{faltantes.length > 0 ? <><b>Faltantes:</b> {faltantes.join(", ")}</> : <b>Sin faltantes</b>}</div>
      {despacho && despacho.cajas ? <div><b>Cajas:</b> {despacho.cajas}</div> : null}
      {despacho && despacho.nota ? <div style={{ color: TOKENS.textSoft }}>{despacho.nota}</div> : null}
    </div>
  );
}

// Fecha de hoy en Argentina (AAAA-MM-DD), sin depender de la hora del celular.
function hoyAR() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
}
// Para buscar sin importar mayúsculas ni tildes.
function normalizarBusqueda(t) {
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}
function etiquetaDespacho(fecha) {
  const [, m, d] = String(fecha).split("-");
  return `Despacho del ${Number(d)}/${Number(m)}`;
}
// Unidades que faltaron de una línea (columna Faltante: SI = toda la línea, o un número).
function unidadesFalt(l) {
  if (l.unidadesFaltantes !== undefined && l.unidadesFaltantes !== null) return Number(l.unidadesFaltantes) || 0;
  return l.faltante ? Number(l.unidades) || 0 : 0;
}
function unidadesEntregadas(l) {
  return Math.max(0, (Number(l.unidades) || 0) - unidadesFalt(l));
}
function sumarFaltante(mapa, producto, n) {
  if (!producto || !(n > 0)) return;
  mapa.set(producto, (mapa.get(producto) || 0) + n);
}
function textoFaltantes(mapa) {
  return Array.from(mapa.entries()).map(([p, n]) => `${p} (${n} u.)`);
}
// Faltantes de un despacho (las líneas que salieron en esa fecha): solo lo que se marcó
// como faltante (en unidades). Lo que sigue pendiente espera su propio despacho.
function faltantesDeDespacho(lineasMes, fecha) {
  const delDespacho = lineasMes.filter((l) => l.despachado && l.fechaDespacho === fecha);
  const m = new Map();
  delDespacho.forEach((l) => sumarFaltante(m, l.producto, unidadesFalt(l)));
  return textoFaltantes(m);
}

function faltantesDe(lineas) {
  const m = new Map();
  lineas.forEach((l) => sumarFaltante(m, l.producto, unidadesFalt(l)));
  return textoFaltantes(m);
}

function PedidosTab({ vendor, products, pedidos, loadError, onChanged, mesReal, mesRealClave }) {
  const [fecha, setFecha] = useState(fechaHoy);
  const [categoria, setCategoria] = useState(db.CATEGORIAS[0]);
  const [cliente, setCliente] = useState("");
  const [productoId, setProductoId] = useState("");
  const [unidades, setUnidades] = useState("");
  const [loTengoEnStock, setLoTengoEnStock] = useState(false);
  const [carrito, setCarrito] = useState([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [semanaAbierta, setSemanaAbierta] = useState(null);
  const [editandoLinea, setEditandoLinea] = useState(null);
  const [anulandoFila, setAnulandoFila] = useState(null); // fila que se está borrando (hasta que la lista se actualiza)
  const [edLinea, setEdLinea] = useState({ categoria: "", cliente: "", productoId: "", unidades: "" });
  const [guardandoLinea, setGuardandoLinea] = useState(false);
  const [errorLinea, setErrorLinea] = useState("");
  const [mesConsulta, setMesConsulta] = useState(mesRealClave);
  const [pedidosPropios, setPedidosPropios] = useState(null);
  const [errorPropio, setErrorPropio] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [renombrando, setRenombrando] = useState(null); // { clave, valor, guardando, error }
  const [agregando, setAgregando] = useState(null); // { clave, productoId, unidades, enStock, guardando, error }

  // Avisa a la actualización automática que hay algo a medias (no recargar en este momento).
  useEffect(() => {
    window.__ecOcupado = carrito.length > 0 || cliente.trim() !== "" || editandoLinea !== null || renombrando !== null;
    return () => { window.__ecOcupado = false; };
  }, [carrito, cliente, editandoLinea, renombrando]);

  const mesActual = sheets.mesDeFecha(fecha); // mes al que se escribe el pedido nuevo
  const mesVista = sheets.nombreMesDeValor(mesConsulta); // mes que se muestra en la lista de abajo
  const esMesVistaReal = mesVista === mesReal;
  const productoSel = products.find((p) => p.id === productoId);
  const precio = db.precioPorUnidades(productoSel, categoria, unidades);
  const descPct = Math.round(db.descuentoComercio(categoria, unidades) * 100);
  const totalLinea = precio * (Number(unidades) || 0);
  const totalCarrito = carrito.reduce((acc, l) => acc + l.total, 0);

  // Si el mes que se quiere VER es distinto al mes real (por ejemplo,
  // querés revisar octubre estando parado en noviembre), pedimos esa
  // solapa aparte en vez de reusar los datos del mes real ya cargados.
  const cargarMesPropio = useCallback(async () => {
    if (!vendor.sheetUrl || esMesVistaReal) return;
    setErrorPropio("");
    try { setPedidosPropios(await sheets.fetchPedidosSheet(vendor.sheetUrl, mesVista)); }
    catch (e) { setErrorPropio(e.message); }
  }, [vendor.sheetUrl, mesVista, esMesVistaReal]);

  useEffect(() => { if (!esMesVistaReal) cargarMesPropio(); }, [cargarMesPropio, esMesVistaReal]);

  const pedidosDelMes = esMesVistaReal ? pedidos : pedidosPropios;
  const errorDelMes = esMesVistaReal ? loadError : errorPropio;
  const refrescar = esMesVistaReal ? onChanged : cargarMesPropio;

  const agregarAlCarrito = () => {
    setError("");
    if (!productoSel || !unidades || Number(unidades) <= 0) {
      setError("Elegí un producto y unidades (mayor a 0).");
      return;
    }
    setCarrito([...carrito, {
      id: `${productoSel.id}-${Date.now()}`,
      productoNombre: productoSel.nombre,
      unidades: Number(unidades),
      precio,
      total: totalLinea,
      enStock: loTengoEnStock,
    }]);
    setProductoId("");
    setUnidades("");
    setLoTengoEnStock(false);
  };

  const quitarDelCarrito = (id) => setCarrito(carrito.filter((l) => l.id !== id));

  // Si la línea ya no está pendiente (la agarró administración), avisamos
  // con la alerta en vez de dejar tocar nada.
  const intentarTocarLinea = (l) => {
    // Una línea sin estado y sin fecha de despacho nunca se tocó (p. ej. quedó a medias): se puede editar o anular.
    const sinEstado = String(l.estado || "").trim() === "" && !l.fechaDespacho;
    if (l.estado !== "PENDIENTE" && !sinEstado) {
      alert("Este pedido ya está en proceso. Para modificarlo o anularlo, contactate con administración.");
      return false;
    }
    return true;
  };

  const empezarEdicion = (l) => {
    if (!intentarTocarLinea(l)) return;
    setErrorLinea("");
    const prod = products.find((p) => p.nombre === l.producto);
    setEdLinea({ categoria: l.categoria, cliente: l.cliente, productoId: prod ? prod.id : "", unidades: String(l.unidades) });
    setEditandoLinea(l.fila);
  };

  const guardarEdicionLinea = async (l) => {
    setErrorLinea("");
    const prod = products.find((p) => p.id === edLinea.productoId);
    if (!prod || !edLinea.unidades || Number(edLinea.unidades) <= 0) { setErrorLinea("Elegí un producto y unidades (mayor a 0)."); return; }
    setGuardandoLinea(true);
    try {
      await sheets.editarPedidoSheet(vendor.sheetUrl, mesVista, l.fila, {
        categoria: edLinea.categoria, cliente: edLinea.cliente.trim(), producto: prod.nombre, unidades: Number(edLinea.unidades),
        clienteAnterior: l.cliente, productoAnterior: l.producto,
      });
      await refrescar(); // se espera a que la lista muestre el cambio antes de cerrar la edición
      setEditandoLinea(null);
    } catch (e) { setErrorLinea(e.message); }
    setGuardandoLinea(false);
  };

  const anularLinea = async (l) => {
    if (!intentarTocarLinea(l)) return;
    if (!confirm(l.producto ? `¿Anular el pedido de ${l.producto} × ${l.unidades} para ${l.cliente}?` : `¿Borrar esta línea vacía de ${l.cliente}?`)) return;
    setAnulandoFila(l.fila);
    try { await sheets.anularPedidoSheet(vendor.sheetUrl, mesVista, l.fila, { cliente: l.cliente, producto: l.producto }); await refrescar(); }
    catch (e) {
      // "Load failed" / "Failed to fetch": se cortó la conexión pero la planilla suele haberlo borrado.
      // Se vuelve a leer la planilla para mostrar el estado real, sin alarmar.
      if (/load failed|failed to fetch|networkerror/i.test(e.message || "")) await refrescar();
      else alert(e.message);
    }
    setAnulandoFila(null);
  };

  const [descargando, setDescargando] = useState(null);
  const descargarPdf = async (g) => {
    const clave = g.cliente + "-" + g.dia;
    setDescargando(clave);
    try {
      await descargarComprobantePedido({
        vendorNombre: vendor.nombre, cliente: g.cliente, dia: g.dia, mesNombre: mesVista,
        // El comprobante muestra solo lo entregado: se descuentan las unidades faltantes.
        lineas: g.lineas
          .filter((l) => unidadesEntregadas(l) > 0)
          .map((l) => (unidadesFalt(l) > 0 ? { ...l, unidades: unidadesEntregadas(l), total: unidadesEntregadas(l) * Number(l.precio || 0) } : l)),
      });
    } catch (e) { alert("No se pudo generar el PDF: " + e.message); }
    setDescargando(null);
  };

  const guardarPedido = async () => {
    setError("");
    if (!cliente.trim()) { setError("Completá el nombre del cliente."); return; }
    // Si hay un producto elegido con unidades que todavía no se sumó al pedido, entra solo:
    // así con un único producto alcanza con "Guardar pedido".
    const lineas = [...carrito];
    if (productoSel && Number(unidades) > 0) {
      lineas.push({
        id: `${productoSel.id}-${Date.now()}`,
        productoNombre: productoSel.nombre,
        unidades: Number(unidades),
        precio,
        total: totalLinea,
        enStock: loTengoEnStock,
      });
    } else if (productoSel && !(Number(unidades) > 0)) {
      setError("Poné las unidades del producto elegido (mayor a 0).");
      return;
    }
    if (lineas.length === 0) { setError("Elegí un producto y unidades para guardar el pedido."); return; }
    setGuardando(true);
    try {
      const sinStock = [];
      for (const linea of lineas) {
        const r = await sheets.addPedidoSheet(vendor.sheetUrl, {
          fecha, categoria, cliente: cliente.trim(), producto: linea.productoNombre, unidades: linea.unidades, precio: linea.precio, enStock: linea.enStock,
        });
        if (linea.enStock && r && r.stockActualizado === false) sinStock.push(linea.productoNombre);
      }
      if (sinStock.length) alert("Pedido guardado. Ojo: no encontré en tu solapa Stock (\"A la venta\") estos productos, revisalos a mano: " + sinStock.join(", "));
      setCliente("");
      setCarrito([]);
      setProductoId("");
      setUnidades("");
      setLoTengoEnStock(false);
      // Si el pedido se cargó en el mismo mes que se está viendo abajo, lo refrescamos.
      if (mesActual === mesVista) refrescar();
    } catch (err) {
      setError("No se pudo guardar el pedido: " + err.message);
    }
    setGuardando(false);
  };

  // Agrupa líneas consecutivas del mismo día y cliente como un mismo pedido.
  // Así, si dos clientes distintos comparten nombre pero se cargaron en
  // momentos distintos (con otras líneas en el medio), no quedan mezclados.
  const vista = useMemo(() => {
    if (!pedidosDelMes) return null;
    const referencia = new Date(mesConsulta + "-01T00:00:00");
    const ordenadas = [...pedidosDelMes].sort((a, b) => a.fila - b.fila);
    const ordenes = [];
    let actual = null;
    ordenadas.forEach((p) => {
      if (actual && actual.dia === p.dia && actual.cliente === p.cliente) {
        actual.lineas.push(p);
      } else {
        actual = { dia: p.dia, cliente: p.cliente, categoria: p.categoria, lineas: [p] };
        ordenes.push(actual);
      }
    });

    // Cada línea va a donde corresponde: lo que sigue sin despachar queda en
    // pendientes (por semana del pedido); lo despachado se agrupa por FECHA DE
    // DESPACHO, así un pedido puede salir en envíos distintos sin mezclarse.
    const pendientesPorSemana = new Map();
    const despachosPorClave = new Map();
    const pendientesPorPedido = new Map();
    ordenes.forEach((orden) => {
      const { key, label } = infoSemana(orden.dia, referencia);
      const ordenKey = `${orden.dia}|${orden.cliente}`;
      const pend = orden.lineas.filter((l) => !l.despachado);
      if (pend.length > 0) {
        if (!pendientesPorSemana.has(key)) pendientesPorSemana.set(key, { key, label, ordenes: [] });
        pendientesPorSemana.get(key).ordenes.push({ ...orden, lineas: pend, lineasOrden: orden.lineas });
        pendientesPorPedido.set(ordenKey, [...(pendientesPorPedido.get(ordenKey) || []), ...pend]);
      }
      const porGrupo = new Map();
      orden.lineas.filter((l) => l.despachado).forEach((l) => {
        const gk = l.fechaDespacho ? "D:" + l.fechaDespacho : key;
        if (!porGrupo.has(gk)) porGrupo.set(gk, { label: l.fechaDespacho ? etiquetaDespacho(l.fechaDespacho) : label, sort: l.fechaDespacho || key, lineas: [] });
        porGrupo.get(gk).lineas.push(l);
      });
      porGrupo.forEach((g, gk) => {
        if (!despachosPorClave.has(gk)) despachosPorClave.set(gk, { key: gk, label: g.label, sort: g.sort, ordenes: [], ordenKeys: new Set() });
        const dest = despachosPorClave.get(gk);
        dest.ordenes.push({ ...orden, lineas: g.lineas });
        dest.ordenKeys.add(ordenKey);
      });
    });

    const gruposPendientes = Array.from(pendientesPorSemana.values()).sort((a, b) => a.key.localeCompare(b.key));
    const semanasCompletas = Array.from(despachosPorClave.values()).sort((a, b) => b.sort.localeCompare(a.sort)).map((g) => {
      // Faltantes del despacho: solo lo marcado como faltante en sus líneas.
      const lineasGrupo = g.ordenes.flatMap((o) => o.lineas);
      const m = new Map();
      lineasGrupo.forEach((l) => sumarFaltante(m, l.producto, unidadesFalt(l)));
      return { ...g, faltantes: textoFaltantes(m) };
    });
    return { gruposPendientes, semanasCompletas, ordenes };
  }, [pedidosDelMes, mesConsulta]);

  // Una línea de pedido (con edición y anulación). En el buscador, las líneas que ya no se pueden tocar van en solo lectura.
  const renderLinea = (l, soloLectura = false) => (
    <div key={l.fila}>
                                  {editandoLinea === l.fila ? (
                                    <div style={{ margin: "8px 0", padding: 10, background: TOKENS.cream, borderRadius: 8 }}>
                                      <div className="ec-field"><label>Categoría</label>
                                        <select value={edLinea.categoria} onChange={(e) => {
                                          const nueva = e.target.value;
                                          const sel = products.find((p) => p.id === edLinea.productoId);
                                          setEdLinea({ ...edLinea, categoria: nueva, productoId: sel && !db.tienePrecio(sel, nueva) ? "" : edLinea.productoId });
                                        }}>
                                          {db.CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                      </div>
                                      <div className="ec-field"><label>Cliente</label><input value={edLinea.cliente} onChange={(e) => setEdLinea({ ...edLinea, cliente: e.target.value })} /></div>
                                      <div className="ec-field"><label>Producto</label>
                                        <ProductPicker products={products} categoria={edLinea.categoria} value={edLinea.productoId} onChange={(v) => setEdLinea({ ...edLinea, productoId: v })} placeholder="Escribí para buscar..." />
                                      </div>
                                      <div className="ec-field"><label>Unidades</label><input type="number" min="1" value={edLinea.unidades} onChange={(e) => setEdLinea({ ...edLinea, unidades: e.target.value })} /></div>
                                      {errorLinea && <div className="ec-error">{errorLinea}</div>}
                                      <div className="ec-row-actions">
                                        <button className="ec-btn ec-btn-primary" disabled={guardandoLinea} onClick={() => guardarEdicionLinea(l)}>
                                          {guardandoLinea ? <Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={14} />} Guardar
                                        </button>
                                        <button className="ec-btn ec-btn-ghost" onClick={() => setEditandoLinea(null)}>Cancelar</button>
                                      </div>
                                    </div>
                                  ) : (
                                    <>
                                      <div className="ec-linea">
                                        <span>{l.producto} × {unidadesEntregadas(l)} {l.estado === "DESPACHADO" ? "✓" : l.estado === "EN PROCESO" ? "⏳" : ""}{Number(l.precio) > 0 && <span style={{ color: TOKENS.textSoft, fontSize: 12 }}> · {fmtMoney(l.precio)} c/u</span>}</span>
                                        <span style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                          {fmtMoney(l.total)}
                                          {anulandoFila === l.fila ? (
                                            <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: TOKENS.danger, fontSize: 12 }}><Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} />Borrando...</span>
                                          ) : !soloLectura ? (
                                            <>
                                              <button type="button" disabled={anulandoFila !== null} onClick={() => empezarEdicion(l)} style={{ background: "none", border: "none", cursor: anulandoFila !== null ? "default" : "pointer", opacity: anulandoFila !== null ? 0.35 : 1, color: TOKENS.textSoft, padding: 0 }} aria-label="Editar"><Pencil size={13} /></button>
                                              <button type="button" disabled={anulandoFila !== null} onClick={() => anularLinea(l)} style={{ background: "none", border: "none", cursor: anulandoFila !== null ? "default" : "pointer", opacity: anulandoFila !== null ? 0.35 : 1, color: TOKENS.danger, padding: 0 }} aria-label="Anular"><X size={14} /></button>
                                            </>
                                          ) : null}
                                        </span>
                                      </div>
                                      {unidadesFalt(l) > 0 && <div className="ec-note warn"><AlertTriangle size={12} style={{ marginRight: 5, verticalAlign: -2 }} />Faltan {unidadesFalt(l)} de {l.unidades} u.: {l.producto}</div>}
                                    </>
                                  )}
                                </div>
  );

  // Buscador de clientes: todos los pedidos del mes de quien coincida con lo escrito.
  const terminoBusqueda = normalizarBusqueda(busqueda);
  const lineaEditable = (l) => l.estado === "PENDIENTE" || (String(l.estado || "").trim() === "" && !l.fechaDespacho);
  // Corregir el nombre del cliente de un pedido (todas sus líneas). Solo si todas siguen pendientes.
  const lineasDelPedido = (g) => g.lineasOrden || g.lineas;
  const claveOrden = (g) => `${g.dia}|${g.cliente}|${lineasDelPedido(g)[0].fila}`;
  const puedeRenombrar = (g) => lineasDelPedido(g).every(lineaEditable);
  const botonRenombrar = (g) => (puedeRenombrar(g) ? (
    <button type="button" aria-label="Corregir nombre del cliente" onClick={() => setRenombrando({ clave: claveOrden(g), valor: g.cliente, guardando: false, error: "" })}
      style={{ background: TOKENS.cream, border: `1px solid ${TOKENS.border}`, borderRadius: 6, cursor: "pointer", color: TOKENS.olive, padding: "2px 7px", marginLeft: 8, verticalAlign: "middle", fontSize: 11, fontWeight: 600, fontFamily: "inherit", display: "inline-flex", alignItems: "center", gap: 4 }}>
      <Pencil size={11} /> Editar nombre
    </button>
  ) : null);
  const guardarRenombre = async (g) => {
    const nuevo = renombrando.valor.trim();
    if (!nuevo) { setRenombrando({ ...renombrando, error: "Escribí el nombre del cliente." }); return; }
    if (nuevo === g.cliente) { setRenombrando(null); return; }
    setRenombrando({ ...renombrando, guardando: true, error: "" });
    try {
      await sheets.renombrarClienteSheet(vendor.sheetUrl, mesVista, {
        lineas: lineasDelPedido(g).map((l) => ({ fila: l.fila, producto: l.producto })),
        clienteAnterior: g.cliente, clienteNuevo: nuevo,
      });
      await refrescar();
      setRenombrando(null);
    } catch (e) {
      if (/load failed|failed to fetch|networkerror/i.test(e.message || "")) { await refrescar(); setRenombrando(null); }
      else setRenombrando((r) => (r ? { ...r, guardando: false, error: e.message } : r));
    }
  };
  const editorRenombre = (g) => (renombrando && renombrando.clave === claveOrden(g) ? (
    <div style={{ margin: "8px 0", padding: 10, background: TOKENS.cream, borderRadius: 8 }}>
      <div className="ec-field"><label>Nombre del cliente</label>
        <input value={renombrando.valor} onChange={(e) => setRenombrando({ ...renombrando, valor: e.target.value })} />
      </div>
      {renombrando.error && <div className="ec-error">{renombrando.error}</div>}
      <div className="ec-row-actions">
        <button className="ec-btn ec-btn-primary" disabled={renombrando.guardando} onClick={() => guardarRenombre(g)}>
          {renombrando.guardando ? <Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={14} />} Guardar
        </button>
        <button className="ec-btn ec-btn-ghost" disabled={renombrando.guardando} onClick={() => setRenombrando(null)}>Cancelar</button>
      </div>
    </div>
  ) : null);

  // Sumar un producto a un pedido ya cargado (solo si todas sus líneas siguen pendientes).
  const botonAgregar = (g) => (puedeRenombrar(g) && !(agregando && agregando.clave === claveOrden(g)) ? (
    <button type="button" className="ec-btn ec-btn-ghost" style={{ margin: "6px 0", padding: "5px 10px", fontSize: 12 }}
      onClick={() => setAgregando({ clave: claveOrden(g), productoId: "", unidades: "", enStock: false, guardando: false, error: "" })}>
      <Plus size={13} /> Agregar producto a este pedido
    </button>
  ) : null);
  const guardarAgregado = async (g) => {
    const prod = products.find((p) => p.id === agregando.productoId);
    const unid = Number(agregando.unidades);
    if (!prod || !(unid > 0)) { setAgregando({ ...agregando, error: "Elegí un producto y unidades (mayor a 0)." }); return; }
    const lineas = lineasDelPedido(g);
    const ultima = lineas[lineas.length - 1];
    setAgregando({ ...agregando, guardando: true, error: "" });
    try {
      const r = await sheets.agregarLineaPedidoSheet(vendor.sheetUrl, mesVista, {
        filaRef: ultima.fila, cliente: g.cliente, productoRef: ultima.producto,
        producto: prod.nombre, unidades: unid, precio: db.precioPorUnidades(prod, g.categoria, unid), enStock: agregando.enStock,
      });
      if (agregando.enStock && r && r.stockActualizado === false) alert("Producto agregado. Ojo: no encontré ese producto en tu solapa Stock (\"A la venta\"), revisalo a mano.");
      await refrescar();
      setAgregando(null);
    } catch (e) {
      if (/load failed|failed to fetch|networkerror/i.test(e.message || "")) { await refrescar(); setAgregando(null); }
      else setAgregando((x) => (x ? { ...x, guardando: false, error: e.message } : x));
    }
  };
  const editorAgregar = (g) => (agregando && agregando.clave === claveOrden(g) ? (
    <div style={{ margin: "8px 0", padding: 10, background: TOKENS.cream, borderRadius: 8 }}>
      <div className="ec-field"><label>Producto a sumar</label>
        <ProductPicker products={products} categoria={g.categoria} value={agregando.productoId} onChange={(v) => setAgregando({ ...agregando, productoId: v })} placeholder="Escribí para buscar un producto..." />
        <label style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 8, marginTop: 8, fontSize: 13, fontWeight: 500, cursor: "pointer", width: "auto" }}>
          <span>Lo tengo en stock</span>
          <input type="checkbox" checked={agregando.enStock} onChange={(e) => setAgregando({ ...agregando, enStock: e.target.checked })} style={{ width: 18, height: 18, padding: 0, margin: 0, flex: "none" }} />
        </label>
      </div>
      <div className="ec-field"><label>Unidades</label><input type="number" min="1" value={agregando.unidades} onChange={(e) => setAgregando({ ...agregando, unidades: e.target.value })} /></div>
      {agregando.error && <div className="ec-error">{agregando.error}</div>}
      <div className="ec-row-actions">
        <button className="ec-btn ec-btn-primary" disabled={agregando.guardando} onClick={() => guardarAgregado(g)}>
          {agregando.guardando ? <Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={14} />} Agregar
        </button>
        <button className="ec-btn ec-btn-ghost" disabled={agregando.guardando} onClick={() => setAgregando(null)}>Cancelar</button>
      </div>
    </div>
  ) : null);

  let vistaBusqueda = null;
  if (terminoBusqueda && vista) {
    const palabras = terminoBusqueda.split(/\s+/).filter(Boolean);
    const coinciden = vista.ordenes.filter((o) => {
      const c = normalizarBusqueda(o.cliente);
      return palabras.every((w) => c.includes(w));
    });
    const porCliente = new Map();
    [...coinciden].reverse().forEach((o) => { // los más recientes primero
      if (!porCliente.has(o.cliente)) porCliente.set(o.cliente, []);
      porCliente.get(o.cliente).push(o);
    });
    vistaBusqueda = coinciden.length === 0 ? (
      <div className="ec-empty">No encontré pedidos de “{busqueda.trim()}” en {mesVista}.</div>
    ) : (
      <>
        <div style={{ fontSize: 12.5, color: TOKENS.textSoft, margin: "0 2px 8px" }}>
          {coinciden.length} pedido(s) de {porCliente.size} cliente(s) en {mesVista}
        </div>
        {Array.from(porCliente.entries()).map(([nombreCliente, ordenesCliente]) => {
          const totalCliente = ordenesCliente.reduce((acc, o) => acc + o.lineas.reduce((a2, l) => a2 + Number(l.total || 0), 0), 0);
          return (
            <div className="ec-pedido-row" key={nombreCliente}>
              <div className="ec-pedido-top">
                <div>
                  <div className="ec-pedido-cliente">{nombreCliente}</div>
                  <div className="ec-pedido-meta">{ordenesCliente.length} pedido(s) · {fmtMoney(totalCliente)}</div>
                </div>
              </div>
              <div style={{ marginTop: 10, borderTop: `1px solid ${TOKENS.border}`, paddingTop: 8 }}>
                {ordenesCliente.map((g, i) => {
                  const subtotal = g.lineas.reduce((acc, l) => acc + Number(l.total || 0), 0);
                  const fechasDesp = Array.from(new Set(g.lineas.filter((l) => l.despachado && l.fechaDespacho).map((l) => l.fechaDespacho))).map(etiquetaDespacho).join(" · ");
                  return (
                    <div key={g.dia + "-" + i} style={{ marginBottom: 12 }}>
                      <div className="ec-pedido-top">
                        <div>
                          <div className="ec-pedido-meta" style={{ fontWeight: 600 }}>Día {g.dia} · {g.categoria}{botonRenombrar(g)}</div>
                          {fechasDesp && <div className="ec-pedido-meta">{fechasDesp}</div>}
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <button type="button" onClick={() => descargarPdf(g)} disabled={descargando === g.cliente + "-" + g.dia} className="ec-btn ec-btn-ghost" style={{ padding: "5px 8px" }} aria-label="Descargar comprobante">
                            {descargando === g.cliente + "-" + g.dia ? <Loader2 size={13} style={{ animation: "spin 0.9s linear infinite" }} /> : <FileDown size={13} />}
                          </button>
                          <span className={`ec-badge ${claseBadgeEstado(estadoAgregado(g.lineas))}`}>{etiquetaEstado(estadoAgregado(g.lineas))}</span>
                        </div>
                      </div>
                      {editorRenombre(g)}
                      {g.lineas.map((l) => renderLinea(l, !lineaEditable(l)))}
                      {botonAgregar(g)}
                      {editorAgregar(g)}
                      <div className="ec-subtotal"><span>Subtotal</span><span>{fmtMoney(subtotal)}</span></div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </>
    );
  }

  if (!vendor.sheetUrl) return null;

  return (
    <>
      <div className="ec-pedidos-grid">
      <div>
      <div className="ec-card">
        <h3><ClipboardList size={16} /> Nuevo pedido — {mesActual}</h3>
        <div onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); agregarAlCarrito(); } }}>
          <FechaField label="Fecha" value={fecha} onChange={setFecha} />
          <div className="ec-field"><label>Categoría</label>
            <select value={categoria} onChange={(e) => {
              const nueva = e.target.value;
              setCategoria(nueva);
              // Si el producto elegido no tiene precio en la nueva categoría, se limpia la elección.
              const sel = products.find((p) => p.id === productoId);
              if (sel && !db.tienePrecio(sel, nueva)) setProductoId("");
            }}>
              {db.CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="ec-field"><label>Cliente</label><input value={cliente} onChange={(e) => setCliente(e.target.value)} placeholder="Nombre del cliente" /></div>

          {carrito.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              {carrito.map((l) => (
                <div className="ec-linea" key={l.id}>
                  <span>{l.productoNombre} × {l.unidades}{l.enStock && <b style={{ marginLeft: 6, background: "#fff176", padding: "1px 6px", borderRadius: 4, fontSize: 11 }}>EN STOCK</b>}</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {fmtMoney(l.total)}
                    <button type="button" onClick={() => quitarDelCarrito(l.id)} style={{ background: "none", border: "none", cursor: "pointer", color: TOKENS.danger, padding: 0 }}>
                      <X size={14} />
                    </button>
                  </span>
                </div>
              ))}
              <div className="ec-subtotal"><span>Total del pedido</span><span>{fmtMoney(totalCarrito)}</span></div>
            </div>
          )}

          <div className="ec-field"><label>Producto</label>
            {products.length === 0 ? (
              <input disabled value="Sin productos cargados" />
            ) : (
              <ProductPicker products={products} categoria={categoria} value={productoId} onChange={setProductoId} placeholder="Escribí para buscar un producto..." />
            )}
            <label style={{ display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 8, marginTop: 8, fontSize: 13, fontWeight: 500, cursor: "pointer", width: "auto" }}>
              <span>Lo tengo en stock</span>
              <input type="checkbox" checked={loTengoEnStock} onChange={(e) => setLoTengoEnStock(e.target.checked)} style={{ width: 18, height: 18, padding: 0, margin: 0, flex: "none" }} />
            </label>
          </div>
          <div className="ec-row2">
            <div className="ec-field"><label>Unidades</label><input type="number" min="1" value={unidades} onChange={(e) => setUnidades(e.target.value)} placeholder="0" /></div>
            <div className="ec-field"><label>Precio{descPct > 0 ? ` (−${descPct}%)` : ""}</label><input value={fmtMoney(precio)} disabled /></div>
          </div>
          {error && <div className="ec-error">{error}</div>}
          <button className="ec-btn ec-btn-ghost ec-btn-block" type="button" onClick={agregarAlCarrito} style={{ marginBottom: 10 }}>
            <Plus size={15} /> Agregar producto al pedido
          </button>
          <button className="ec-btn ec-btn-primary ec-btn-block" disabled={guardando} type="button" onClick={guardarPedido}>
            {guardando ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={15} />} Guardar pedido
          </button>
        </div>
      </div>
      </div>

      <div>
      <div className="ec-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.textSoft }}>VER PEDIDOS DE</span>
          <BotonRecargar onClick={refrescar} />
        </div>
        <MesField value={mesConsulta} onChange={setMesConsulta} />
        <div className="ec-field" style={{ marginTop: 10, marginBottom: 0 }}>
          <label>Buscar cliente</label>
          <div style={{ position: "relative" }}>
            <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: TOKENS.textSoft, pointerEvents: "none" }} />
            <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Nombre del cliente..." style={{ paddingLeft: 32, paddingRight: 32 }} />
            {busqueda && (
              <button type="button" onClick={() => setBusqueda("")} aria-label="Borrar búsqueda" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: TOKENS.textSoft, padding: 4 }}>
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {errorDelMes && <div className="ec-error">{errorDelMes}</div>}
      {vistaBusqueda ? vistaBusqueda : vista === null ? <Spinner label="Cargando pedidos de la planilla..." /> : (vista.gruposPendientes.length === 0 && vista.semanasCompletas.length === 0) ? (
        <div className="ec-empty">Todavía no hay pedidos cargados en {mesVista}.</div>
      ) : (
        <>
          {vista.gruposPendientes.length > 0 && (() => {
            const todasOrdenes = vista.gruposPendientes.flatMap((s) => s.ordenes);
            const todasLineas = todasOrdenes.flatMap((o) => o.lineas);
            const total = todasLineas.reduce((acc, l) => acc + Number(l.total || 0), 0);
            const abierta = semanaAbierta === "pendientes";
            return (
              <div className="ec-pedido-row" style={{ borderColor: TOKENS.rust }}>
                <div className="ec-pedido-top" style={{ cursor: "pointer" }} onClick={() => setSemanaAbierta(abierta ? null : "pendientes")}>
                  <div>
                    <div className="ec-pedido-cliente">Pendientes acumulados</div>
                    <div className="ec-pedido-meta">{todasOrdenes.length} pedido(s) sin despachar · {fmtMoney(total)}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className={`ec-badge ${claseBadgeEstado(estadoAgregado(todasLineas))}`}>{etiquetaEstado(estadoAgregado(todasLineas))}</span>
                    <ChevronRight size={16} style={{ transform: abierta ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} />
                  </div>
                </div>
                {abierta && (
                  <div style={{ marginTop: 10, borderTop: `1px solid ${TOKENS.border}`, paddingTop: 8 }}>
                    {vista.gruposPendientes.map((sem) => (
                      <div key={sem.key} style={{ marginBottom: 14 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: TOKENS.textSoft, marginBottom: 6 }}>{sem.label.toUpperCase()}</div>
                        {sem.ordenes.map((g, i) => {
                          const subtotal = g.lineas.reduce((acc, l) => acc + Number(l.total || 0), 0);
                          return (
                            <div key={i} style={{ marginBottom: 10 }}>
                              <div className="ec-pedido-top">
                                <div><div className="ec-pedido-cliente">{g.cliente}{botonRenombrar(g)}</div><div className="ec-pedido-meta">Día {g.dia} · {g.categoria}</div></div>
                                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                                  <button type="button" onClick={() => descargarPdf(g)} disabled={descargando === g.cliente + "-" + g.dia} className="ec-btn ec-btn-ghost" style={{ padding: "5px 8px" }} aria-label="Descargar comprobante">
                                    {descargando === g.cliente + "-" + g.dia ? <Loader2 size={13} style={{ animation: "spin 0.9s linear infinite" }} /> : <FileDown size={13} />}
                                  </button>
                                  <span className={`ec-badge ${claseBadgeEstado(estadoAgregado(g.lineas))}`}>{etiquetaEstado(estadoAgregado(g.lineas))}</span>
                                </div>
                              </div>
                              {editorRenombre(g)}
                              {g.lineas.map((l) => renderLinea(l))}
                              {botonAgregar(g)}
                              {editorAgregar(g)}
                              <div className="ec-subtotal"><span>Subtotal</span><span>{fmtMoney(subtotal)}</span></div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {vista.semanasCompletas.map((sem) => {
            const todasLineas = sem.ordenes.flatMap((o) => o.lineas);
            const total = todasLineas.reduce((acc, l) => acc + Number(l.total || 0), 0);
            const abierta = semanaAbierta === sem.key;
            return (
              <div className="ec-pedido-row" key={sem.key}>
                <div className="ec-pedido-top" style={{ cursor: "pointer" }} onClick={() => setSemanaAbierta(abierta ? null : sem.key)}>
                  <div>
                    <div className="ec-pedido-cliente">{sem.label}</div>
                    <div className="ec-pedido-meta">{sem.ordenes.length} pedido(s) · {fmtMoney(total)}</div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="ec-badge ec-badge-desp">Despachado</span>
                    <ChevronRight size={16} style={{ transform: abierta ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} />
                  </div>
                </div>
                <ResumenDespacho
                  faltantes={sem.faltantes}
                  despacho={((pedidosDelMes && pedidosDelMes.despachos) || []).find((d) => d.semana === sem.key && d.mes.toLowerCase() === mesVista.toLowerCase())}
                />
                {abierta && (
                  <div style={{ marginTop: 10, borderTop: `1px solid ${TOKENS.border}`, paddingTop: 8 }}>
                    {sem.ordenes.map((g, i) => {
                      const subtotal = g.lineas.reduce((acc, l) => acc + Number(l.total || 0), 0);
                      return (
                        <div key={i} style={{ marginBottom: 12 }}>
                          <div className="ec-pedido-top">
                            <div><div className="ec-pedido-cliente">{g.cliente}</div><div className="ec-pedido-meta">Día {g.dia} · {g.categoria}</div></div>
                            <button type="button" onClick={() => descargarPdf(g)} disabled={descargando === g.cliente + "-" + g.dia} className="ec-btn ec-btn-ghost" style={{ padding: "5px 8px" }} aria-label="Descargar comprobante">
                              {descargando === g.cliente + "-" + g.dia ? <Loader2 size={13} style={{ animation: "spin 0.9s linear infinite" }} /> : <FileDown size={13} />}
                            </button>
                          </div>
                          {g.lineas.map((l) => (
                            <div key={l.fila}>
                              <div className="ec-linea"><span>{l.producto} × {unidadesEntregadas(l)}{Number(l.precio) > 0 && <span style={{ color: TOKENS.textSoft, fontSize: 12 }}> · {fmtMoney(l.precio)} c/u</span>}</span><span>{fmtMoney(l.total)}</span></div>
                              {unidadesFalt(l) > 0 && <div className="ec-note warn"><AlertTriangle size={12} style={{ marginRight: 5, verticalAlign: -2 }} />Faltan {unidadesFalt(l)} de {l.unidades} u.: {l.producto}</div>}
                            </div>
                          ))}
                          <div className="ec-subtotal"><span>Subtotal</span><span>{fmtMoney(subtotal)}</span></div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
      </div>
      </div>
    </>
  );
}

function ObjetivoTab(props) {
  return (
    <ObjetivoContenido {...props} />
  );
}

function ObjetivoContenido({ vendor, pedidos, loadError, mesRealNombre, mesRealClave }) {
  const [objetivoInfo, setObjetivoInfo] = useState(null);
  const [error, setError] = useState("");
  const [mesSel, setMesSel] = useState(mesRealClave);
  const [pedidosPropios, setPedidosPropios] = useState(null);
  const [errorPropio, setErrorPropio] = useState("");

  const nombreSolapaSel = sheets.nombreMesDeValor(mesSel);
  const esMesReal = nombreSolapaSel === mesRealNombre;

  useEffect(() => {
    if (!vendor.sheetUrl) return;
    setObjetivoInfo(null);
    setError("");
    (async () => {
      try { setObjetivoInfo(await sheets.fetchObjetivoDesdeSheet(vendor.sheetUrl, nombreSolapaSel)); }
      catch (e) { setError(e.message); }
    })();
  }, [vendor.sheetUrl, vendor.nombre, nombreSolapaSel]);

  const cargarMesPropio = useCallback(async () => {
    if (!vendor.sheetUrl || esMesReal) return;
    setErrorPropio("");
    try { setPedidosPropios(await sheets.fetchPedidosSheet(vendor.sheetUrl, nombreSolapaSel)); }
    catch (e) { setErrorPropio(e.message); }
  }, [vendor.sheetUrl, nombreSolapaSel, esMesReal]);

  useEffect(() => { if (!esMesReal) cargarMesPropio(); }, [cargarMesPropio, esMesReal]);

  const pedidosDelMes = esMesReal ? pedidos : pedidosPropios;
  const errorDelMes = esMesReal ? loadError : errorPropio;

  if (objetivoInfo === null || pedidosDelMes === null) return (
    <div className="ec-card">
      <h3><Target size={16} /> Objetivo</h3>
      <div style={{ maxWidth: 220 }}><MesField label="Mes" value={mesSel} onChange={setMesSel} /></div>
      <Spinner label="Calculando objetivo..." />
    </div>
  );
  if (error || errorDelMes) return (
    <div className="ec-card">
      <h3><Target size={16} /> Objetivo</h3>
      <div style={{ maxWidth: 220 }}><MesField label="Mes" value={mesSel} onChange={setMesSel} /></div>
      <div className="ec-error">{error || errorDelMes}</div>
    </div>
  );
  if (!objetivoInfo.encontrado) return (
    <div className="ec-card">
      <h3><Target size={16} /> Objetivo</h3>
      <div style={{ maxWidth: 220, marginBottom: 12 }}><MesField label="Mes" value={mesSel} onChange={setMesSel} /></div>
      <div className="ec-error">No pude encontrar el objetivo de {nombreSolapaSel} en el "Resumen del trimestre" de tu Panel de control. Avisale al administrador para que revise esa solapa.</div>
    </div>
  );

  const objetivo = Number(objetivoInfo.objetivo || 0);

  const porCategoria = {};
  db.CATEGORIAS.forEach((c) => (porCategoria[c] = 0));
  pedidosDelMes.forEach((p) => {
    const t = Number(p.total || 0);
    porCategoria[p.categoria] = (porCategoria[p.categoria] || 0) + t;
  });

  // Minorista y Comercio se miden juntos contra el objetivo, con premio
  // escalonado. Mayorista y Granel van juntos aparte, comisión fija.
  const minoristaComercio = (porCategoria.Minorista || 0) + (porCategoria.Comercio || 0);
  const mayoristaGranel = (porCategoria.Mayorista || 0) + (porCategoria.Granel || 0);
  const totalVentas = minoristaComercio + mayoristaGranel;
  const baseComision = vendor.comision || 0;
  // Comisión base: Minorista al % del vendedor y Comercio al 10% fijo.
  const comisionBase = (porCategoria.Minorista || 0) * baseComision + (porCategoria.Comercio || 0) * 0.10;
  // Tasa base promedio según la mezcla de Minorista/Comercio vendida (para las proyecciones).
  const tasaBaseEfectiva = minoristaComercio > 0 ? comisionBase / minoristaComercio : baseComision;

  const comisionMayorista = mayoristaGranel * (mayoristaGranel > 5000000 && objetivo > 0 ? 0.06 : 0.05);

  let comisionMinorista;
  let escalon;
  if (objetivo > 0) {
    if (totalVentas < objetivo * 0.8) {
      comisionMinorista = comisionBase;
      escalon = "base";
    } else if (totalVentas < objetivo) {
      comisionMinorista = comisionBase + minoristaComercio * 0.035;
      escalon = "80%";
    } else if (Math.round(totalVentas * 100) === Math.round(objetivo * 100)) {
      comisionMinorista = comisionBase + minoristaComercio * 0.05;
      escalon = "objetivo";
    } else {
      // Igual que la planilla de premios: 5% sobre Minorista+Comercio, más 0,5%
      // de lo que Minorista+Comercio supere el objetivo (el exceso no cuenta Mayorista/Granel).
      const excesoMin = Math.max(minoristaComercio - objetivo, 0);
      comisionMinorista = comisionBase + minoristaComercio * 0.05 + 0.005 * excesoMin;
      escalon = "superado";
    }
  } else {
    comisionMinorista = comisionBase;
    escalon = "sin objetivo";
  }
  const bonoEquipo = objetivoInfo.equipoBonus || 0;
  const comisionTotal = comisionMinorista + comisionMayorista + bonoEquipo;

  const pct = objetivo > 0 ? Math.min(100, Math.round((totalVentas / objetivo) * 100)) : 0;
  const restante = Math.max(0, objetivo - totalVentas);
  const primerNombre = (vendor.nombre || "").trim().split(" ")[0];

  let mensajeMotivador = "";
  if (objetivo > 0) {
    if (escalon === "base") {
      const proximoUmbral = objetivo * 0.8;
      const falta = proximoUmbral - totalVentas;
      // Si lo que falta se vende como Minorista/Comercio, el extra del 3,5% se calcula sobre esas ventas.
      const minProyectado = minoristaComercio + falta;
      const comisionProyectada = minProyectado * tasaBaseEfectiva + minProyectado * 0.035;
      const ganancia = comisionProyectada - comisionMinorista;
      mensajeMotivador = `¡Vamos ${primerNombre}! Te faltan ${fmtMoney(falta)} en ventas para llegar al 80% del objetivo — ahí tu comisión sube a ${fmtMoney(comisionProyectada)} (+${fmtMoney(ganancia)}).`;
    } else if (escalon === "80%") {
      const falta = objetivo - totalVentas;
      const minProyectado = minoristaComercio + falta;
      const comisionProyectada = minProyectado * tasaBaseEfectiva + minProyectado * 0.05;
      const ganancia = comisionProyectada - comisionMinorista;
      mensajeMotivador = `¡Ya casi ${primerNombre}! Te faltan ${fmtMoney(falta)} para cumplir el objetivo — tu comisión pasaría a ${fmtMoney(comisionProyectada)} (+${fmtMoney(ganancia)}).`;
    } else if (escalon === "objetivo") {
      mensajeMotivador = `¡Objetivo cumplido, ${primerNombre}! De acá en más, cada peso extra que vendas suma premio creciente a tu comisión.`;
    } else {
      const exceso = totalVentas - objetivo;
      mensajeMotivador = `¡Vas superando el objetivo por ${fmtMoney(exceso)}, ${primerNombre}! Seguí vendiendo — cada peso extra te suma más premio.`;
    }
  }

  return (
    <div className="ec-card">
      <h3><Target size={16} /> Objetivo de {nombreSolapaSel}</h3>
      <div style={{ maxWidth: 220, marginBottom: 16 }}><MesField label="Mes a consultar" value={mesSel} onChange={setMesSel} /></div>
      {objetivo > 0 ? (
        <>
          <div className="ec-big-num">{fmtMoney(totalVentas)}</div>
          <div className="ec-sub" style={{ marginBottom: 14 }}>vendido en total sobre una meta de {fmtMoney(objetivo)}</div>
          <div className="ec-progress-track"><div className="ec-progress-fill" style={{ width: `${pct}%` }} /></div>
          <div className="ec-sub" style={{ marginTop: 8 }}>
            {pct}% cumplido{restante > 0 ? ` · falta ${fmtMoney(restante)}` : ""}
          </div>
          <div className="ec-note" style={{ marginTop: 10, background: TOKENS.cream, borderLeft: `3px solid ${TOKENS.olive}`, fontWeight: 500 }}>{mensajeMotivador}</div>
        </>
      ) : (
        <div className="ec-empty" style={{ padding: "10px 0 4px" }}>Todavía no te cargaron un objetivo para este mes — cobrás tu comisión base sin escalones.</div>
      )}
      <div className="ec-summary-grid" style={{ marginTop: 14 }}>
        {db.CATEGORIAS.map((c) => (
          <div className="ec-summary-item" key={c}><div className="label">{c.toUpperCase()}</div><div className="value">{fmtMoney(porCategoria[c])}</div></div>
        ))}
      </div>
      <div className="ec-summary-grid" style={{ marginTop: 10 }}>
        <div className="ec-summary-item"><div className="label">COMISIÓN MINORISTA/COMERCIO</div><div className="value">{fmtMoney(comisionMinorista)}</div></div>
        <div className="ec-summary-item"><div className="label">COMISIÓN MAYORISTA/GRANEL</div><div className="value">{fmtMoney(comisionMayorista)}</div></div>
      </div>
      {objetivoInfo.equipoBonus !== null && objetivoInfo.equipoBonus !== undefined && (
        <div className="ec-summary-item" style={{ marginTop: 10 }}>
          <div className="label">BONO DE EQUIPO</div>
          <div className="value">{fmtMoney(bonoEquipo)}</div>
        </div>
      )}
      <div className="ec-summary-item" style={{ marginTop: 10 }}>
        <div className="label">TU COMISIÓN TOTAL DE {nombreSolapaSel.toUpperCase()}</div>
        <div className="value">{fmtMoney(comisionTotal)}</div>
      </div>
    </div>
  );
}

// ---------- TÉRMINOS Y CONDICIONES (firma en pantalla) ----------

// Pantalla completa para firmar con el dedo o el mouse. Se abre desde FirmaPad, así el teclado
// ya está cerrado y la pantalla no se mueve mientras se firma. Devuelve la firma con onListo(dataUrl).
function FirmaModal({ onListo, onCancelar }) {
  const canvasRef = React.useRef(null);
  const trazos = React.useRef([]);        // lista de trazos; cada uno es una lista de puntos {x, y} en px de pantalla
  const actual = React.useRef(null);      // trazo que se está dibujando
  const [hayTrazo, setHayTrazo] = useState(false);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return undefined;

    const estilo = (ctx) => { ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = "#14253A"; ctx.fillStyle = "#14253A"; };
    const dibujarTodo = () => {
      const ctx = c.getContext("2d");
      ctx.clearRect(0, 0, c.clientWidth, c.clientHeight);
      estilo(ctx);
      trazos.current.forEach((t) => {
        if (t.length === 1) { ctx.beginPath(); ctx.arc(t[0].x, t[0].y, 1.4, 0, Math.PI * 2); ctx.fill(); return; }
        ctx.beginPath(); ctx.moveTo(t[0].x, t[0].y);
        for (let i = 1; i < t.length; i++) ctx.lineTo(t[i].x, t[i].y);
        ctx.stroke();
      });
    };
    // Ajusta la resolución del lienzo a su tamaño real (también si gira el celular) sin perder lo dibujado.
    const ajustar = () => {
      const w = c.clientWidth, h = c.clientHeight;
      if (!w || !h) return;
      const ratio = window.devicePixelRatio || 1;
      const nw = Math.round(w * ratio), nh = Math.round(h * ratio);
      if (c.width === nw && c.height === nh) return;
      c.width = nw; c.height = nh;
      c.getContext("2d").setTransform(ratio, 0, 0, ratio, 0, 0);
      dibujarTodo();
    };
    ajustar();

    const punto = (e) => {
      const r = c.getBoundingClientRect();
      const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
      return { x: t.clientX - r.left, y: t.clientY - r.top };
    };
    const empezar = (e) => {
      if (e.cancelable) e.preventDefault();
      if (e.pointerId !== undefined && c.setPointerCapture) { try { c.setPointerCapture(e.pointerId); } catch (err) {} }
      actual.current = [punto(e)];
      trazos.current.push(actual.current);
      dibujarTodo();
      setHayTrazo(true);
    };
    const mover = (e) => {
      if (!actual.current) return;
      if (e.cancelable) e.preventDefault();
      actual.current.push(punto(e));
      dibujarTodo();
    };
    const terminar = (e) => {
      if (!actual.current) return;
      if (e && e.cancelable) e.preventDefault();
      actual.current = null;
    };

    const opt = { passive: false };
    const eventos = window.PointerEvent
      ? [["pointerdown", empezar], ["pointermove", mover], ["pointerup", terminar], ["pointercancel", terminar]]
      : [["touchstart", empezar], ["touchmove", mover], ["touchend", terminar], ["touchcancel", terminar],
         ["mousedown", empezar], ["mousemove", mover], ["mouseup", terminar]];
    eventos.forEach(([n, f]) => c.addEventListener(n, f, opt));

    window.addEventListener("resize", ajustar);
    window.addEventListener("orientationchange", ajustar);
    const obs = window.ResizeObserver ? new ResizeObserver(ajustar) : null;
    if (obs) obs.observe(c);

    // Mientras se firma, la pantalla de atrás no se mueve.
    const overflowAntes = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    c.__borrar = () => { trazos.current = []; actual.current = null; dibujarTodo(); setHayTrazo(false); };
    return () => {
      eventos.forEach(([n, f]) => c.removeEventListener(n, f, opt));
      window.removeEventListener("resize", ajustar);
      window.removeEventListener("orientationchange", ajustar);
      if (obs) obs.disconnect();
      document.body.style.overflow = overflowAntes;
    };
  }, []);

  const listo = () => { if (hayTrazo) onListo(canvasRef.current.toDataURL("image/png")); };

  return (
    <div role="dialog" aria-modal="true" aria-label="Firma" style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 2000, background: "#fff", display: "flex", flexDirection: "column", touchAction: "none", userSelect: "none", WebkitUserSelect: "none" }}>
      <div style={{ padding: "16px 16px 8px", fontSize: 15, fontWeight: 600, color: TOKENS.text }}>Firmá con el dedo en el recuadro</div>
      <div style={{ flex: 1, minHeight: 0, padding: "0 16px" }}>
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: "100%", border: `1.5px dashed ${TOKENS.textSoft}`, borderRadius: 10, background: "#fff", touchAction: "none", display: "block" }}
        />
      </div>
      <div style={{ display: "flex", gap: 8, padding: 16, flexWrap: "wrap" }}>
        <button type="button" className="ec-btn ec-btn-primary" disabled={!hayTrazo} onClick={listo} style={{ opacity: hayTrazo ? 1 : 0.5 }}><Check size={15} /> Listo</button>
        <button type="button" className="ec-btn ec-btn-ghost" onClick={() => { if (canvasRef.current && canvasRef.current.__borrar) canvasRef.current.__borrar(); }}>Borrar</button>
        <button type="button" className="ec-btn ec-btn-ghost" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

// Campo de firma dentro del formulario: botón que abre la pantalla de firma y vista previa de lo firmado.
// Avisa con onChange(dataUrl | null).
function FirmaPad({ onChange }) {
  const [abierta, setAbierta] = useState(false);
  const [img, setImg] = useState(null);
  return (
    <div>
      {img ? (
        <div style={{ border: `1.5px solid ${TOKENS.border}`, borderRadius: 8, background: "#fff", padding: 8 }}>
          <img src={img} alt="Tu firma" style={{ width: "100%", maxHeight: 140, objectFit: "contain", display: "block" }} />
        </div>
      ) : (
        <button type="button" onClick={() => setAbierta(true)} style={{ width: "100%", height: 120, border: `1.5px dashed ${TOKENS.textSoft}`, borderRadius: 8, background: "#fff", color: TOKENS.textSoft, fontSize: 14, fontFamily: "inherit", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <Pencil size={16} /> Tocá acá para firmar
        </button>
      )}
      <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
        {img && <button type="button" className="ec-btn ec-btn-ghost" onClick={() => setAbierta(true)}>Firmar de nuevo</button>}
        {img && <button type="button" className="ec-btn ec-btn-ghost" onClick={() => { setImg(null); onChange(null); }}>Borrar firma</button>}
      </div>
      {abierta && <FirmaModal onCancelar={() => setAbierta(false)} onListo={(d) => { setImg(d); onChange(d); setAbierta(false); }} />}
    </div>
  );
}

function TerminosTexto() {
  return (
    <div style={{ maxHeight: 260, overflowY: "auto", border: `1px solid ${TOKENS.border}`, borderRadius: 8, padding: 12, background: TOKENS.cream, fontSize: 13, lineHeight: 1.5, marginBottom: 12 }}>
      {TERMINOS_CLAUSULAS.map(([tit, txt]) => (
        <div key={tit} style={{ marginBottom: 10 }}><b>{tit}</b><div>{txt}</div></div>
      ))}
    </div>
  );
}

function TerminosCard({ vendor }) {
  const [firmado, setFirmado] = useState(undefined); // undefined = cargando, null = nunca firmó
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(vendor.nombre || "");
  const [dni, setDni] = useState("");
  const [acepto, setAcepto] = useState(false);
  const [firma, setFirma] = useState(null);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [avisoMail, setAvisoMail] = useState(""); // "", "ok" o "error": envío del documento firmado a administración
  const [mailCopia, setMailCopia] = useState(""); // mail (opcional) donde el vendedor quiere recibir su copia
  const [avisoCopia, setAvisoCopia] = useState(""); // "", "ok" o "error": envío de la copia al mail del vendedor
  const [copiaA, setCopiaA] = useState("");

  useEffect(() => {
    let vivo = true;
    db.fetchTerminosVendedor(vendor.id).then((r) => { if (vivo) setFirmado(r); }).catch(() => { if (vivo) setFirmado(null); });
    return () => { vivo = false; };
  }, [vendor.id]);

  const vigente = firmado && firmado.version === TERMINOS_VERSION;

  const descargar = (f) => descargarTerminosFirmados({
    titulo: TERMINOS_TITULO, clausulas: TERMINOS_CLAUSULAS, version: f.version,
    nombre: f.nombre, dni: f.dni, firma: f.firma, aceptadoEn: f.aceptadoEn,
  }).catch((e) => alert("No se pudo generar el PDF: " + e.message));

  const firmar = async () => {
    setError("");
    const dniLimpio = dni.replace(/\D/g, "");
    if (!nombre.trim()) { setError("Completá tu nombre y apellido."); return; }
    if (dniLimpio.length < 7 || dniLimpio.length > 9) { setError("Ingresá un DNI válido (solo números)."); return; }
    const mailLimpio = mailCopia.trim();
    if (!mailLimpio) { setError("Ingresá tu mail: ahí te enviamos la copia de lo que firmás."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mailLimpio)) { setError("El mail no parece válido. Revisalo."); return; }
    if (!acepto) { setError("Tenés que tildar que leíste y aceptás los términos."); return; }
    if (!firma) { setError("Tocá el recuadro de firma y firmá con el dedo."); return; }
    setGuardando(true);
    try {
      const f = await db.guardarTerminos({ vendorId: vendor.id, version: TERMINOS_VERSION, nombre: nombre.trim(), dni: dniLimpio, firma });
      setFirmado(f);
      setAbierto(false);
      // El documento firmado se manda por mail a administración (la firma ya quedó guardada).
      try {
        const { nombreArchivo, base64 } = await terminosFirmadosBase64({
          titulo: TERMINOS_TITULO, clausulas: TERMINOS_CLAUSULAS, version: f.version,
          nombre: f.nombre, dni: f.dni, firma: f.firma, aceptadoEn: f.aceptadoEn,
        });
        const r = await sheets.enviarTerminosFirmadosSheet({ vendedor: vendor.nombre, version: f.version, nombreArchivo, base64, copiaA: mailLimpio });
        setAvisoMail("ok");
        setCopiaA(mailLimpio);
        setAvisoCopia(r && r.copiaEnviada ? "ok" : "error");
      } catch (e) { setAvisoMail("error"); setCopiaA(mailLimpio); setAvisoCopia("error"); }
      descargar(f);
    } catch (e) { setError("No se pudo guardar la firma: " + e.message); }
    setGuardando(false);
  };

  return (
    <div className="ec-card">
      <h3><ShieldCheck size={16} /> Términos y condiciones</h3>
      {firmado === undefined ? (
        <Spinner label="Cargando..." />
      ) : !abierto ? (
        <>
          {vigente ? (
            <div className="ec-sub" style={{ marginBottom: 10, color: TOKENS.olive, fontWeight: 600 }}>
              ✓ Firmados el {new Date(firmado.aceptadoEn).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}
              {avisoMail === "ok" && <div style={{ fontWeight: 400, color: TOKENS.text }}>Se envió una copia firmada a administración.</div>}
              {avisoCopia === "ok" && <div style={{ fontWeight: 400, color: TOKENS.text }}>También te mandamos una copia a {copiaA}. Si no la ves, revisá la carpeta de spam.</div>}
              {avisoCopia === "error" && <div className="ec-error" style={{ fontWeight: 400, marginTop: 6 }}>No se pudo enviar la copia a {copiaA}. Verificá que el mail esté bien escrito; mientras tanto podés descargarla con el botón de abajo.</div>}
              {avisoMail === "error" && <div className="ec-error" style={{ fontWeight: 400, marginTop: 6 }}>Tu firma quedó guardada, pero no se pudo enviar la copia a administración. Avisales para que la descarguen.</div>}
            </div>
          ) : (
            <div className="ec-sub" style={{ marginBottom: 10 }}>
              {firmado ? "Hay una nueva versión de los términos para firmar." : "Todavía no firmaste los términos y condiciones."}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {!vigente && <button className="ec-btn ec-btn-primary" type="button" onClick={() => setAbierto(true)}>Leer y firmar</button>}
            {vigente && <button className="ec-btn ec-btn-ghost" type="button" onClick={() => descargar(firmado)}><FileDown size={14} /> Descargar mi copia (PDF)</button>}
            {vigente && <button className="ec-btn ec-btn-ghost" type="button" onClick={() => setAbierto(true)}>Ver términos</button>}
          </div>
        </>
      ) : (
        <>
          <TerminosTexto />
          {!vigente && (
            <>
              <div className="ec-field"><label>Nombre y apellido</label><input value={nombre} onChange={(e) => setNombre(e.target.value)} /></div>
              <div className="ec-field"><label>DNI</label><input inputMode="numeric" value={dni} onChange={(e) => setDni(e.target.value)} placeholder="Solo números" /></div>
              <div className="ec-field"><label>Tu mail (te enviamos una copia de lo que firmás)</label><input type="email" inputMode="email" autoCapitalize="none" value={mailCopia} onChange={(e) => setMailCopia(e.target.value)} placeholder="tumail@ejemplo.com" /></div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, margin: "4px 0 12px", cursor: "pointer" }}>
                <input type="checkbox" checked={acepto} onChange={(e) => setAcepto(e.target.checked)} />
                Leí y acepto los términos y condiciones
              </label>
              <div className="ec-sub" style={{ marginBottom: 6 }}>Firma:</div>
              <FirmaPad onChange={setFirma} />
              {error && <div className="ec-error" style={{ marginTop: 10 }}>{error}</div>}
            </>
          )}
          <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
            {!vigente && (
              <button className="ec-btn ec-btn-primary" type="button" disabled={guardando} onClick={firmar}>
                {guardando ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={15} />} Firmar y guardar
              </button>
            )}
            <button className="ec-btn ec-btn-ghost" type="button" onClick={() => setAbierto(false)}>Cerrar</button>
          </div>
        </>
      )}
    </div>
  );
}

function TerminosAdmin({ vendors }) {
  const [firmas, setFirmas] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { db.fetchTerminosTodos().then(setFirmas).catch((e) => setError(e.message)); }, []);
  if (error) return <div className="ec-card"><div className="ec-error">{error}</div></div>;
  if (!firmas) return <div className="ec-card"><Spinner label="Cargando firmas..." /></div>;
  const ultima = {};
  firmas.forEach((f) => { if (!ultima[f.vendorId]) ultima[f.vendorId] = f; });
  const filas = vendors.map((v) => ({ v, f: ultima[v.id] || null }));
  const pendientes = filas.filter((x) => !x.f || x.f.version !== TERMINOS_VERSION).length;
  return (
    <div className="ec-card">
      <h3><ShieldCheck size={16} /> Términos y condiciones (versión {TERMINOS_VERSION})</h3>
      <div className="ec-sub" style={{ marginBottom: 12 }}>{pendientes} de {vendors.length} vendedores sin firmar la versión vigente.</div>
      <div style={{ overflowX: "auto" }}>
        <table className="ec-table">
          <thead><tr><th>Vendedor</th><th>Estado</th><th>DNI</th><th>Fecha</th><th></th></tr></thead>
          <tbody>
            {filas.map(({ v, f }) => {
              const ok = f && f.version === TERMINOS_VERSION;
              return (
                <tr key={v.id}>
                  <td>{v.nombre}</td>
                  <td>{ok ? "✓ Firmado" : f ? "Versión vieja" : "Pendiente"}</td>
                  <td>{f ? f.dni : "–"}</td>
                  <td>{f ? new Date(f.aceptadoEn).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" }) : "–"}</td>
                  <td>{f && <button className="ec-btn ec-btn-ghost" type="button" onClick={() => descargarTerminosFirmados({ titulo: TERMINOS_TITULO, clausulas: TERMINOS_CLAUSULAS, version: f.version, nombre: f.nombre, dni: f.dni, firma: f.firma, aceptadoEn: f.aceptadoEn })}><FileDown size={13} /> PDF</button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- PREMIOS (admin): se cargan por mes y se habilitan cuando corresponde ----------

const MESES_NOMBRE = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

function PremiosAdmin({ vendors }) {
  const hoy = new Date();
  const ant = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1); // por defecto, el mes anterior
  const [mesNombre, setMesNombre] = useState(MESES_NOMBRE[ant.getMonth()]);
  const [anio, setAnio] = useState(String(ant.getFullYear()));
  const [vals, setVals] = useState({});
  const [premios, setPremios] = useState(null);
  const [aplic, setAplic] = useState([]);
  const [filtro, setFiltro] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editVals, setEditVals] = useState({ objetivo: "", equipo: "" });
  const [errL, setErrL] = useState("");
  const [msgL, setMsgL] = useState("");

  const mes = `${mesNombre} ${anio.trim()}`;
  const recargar = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([db.fetchPremiosTodos(), db.fetchPremiosAplicaciones()]);
      setPremios(p); setAplic(a);
    } catch (e) { setError("No se pudieron leer los premios: " + e.message + ". ¿Corriste agregar-premios.sql en Supabase?"); setPremios([]); }
  }, []);
  useEffect(() => { recargar(); }, [recargar]);

  const nombreDe = (id) => (vendors.find((v) => v.id === id) || {}).nombre || "(vendedor borrado)";
  const num = parseMontoInput;
  const yaCargado = (vid) => (premios || []).some((p) => p.vendorId === vid && p.mes.toLowerCase() === mes.toLowerCase());
  const ordenados = [...vendors].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  const guardar = async () => {
    setError(""); setMsg("");
    if (!/^\d{4}$/.test(anio.trim())) { setError("Poné el año con 4 números."); return; }
    const lista = ordenados.filter((v) => !yaCargado(v.id))
      .map((v) => ({ vendorId: v.id, mes, objetivo: num((vals[v.id] || {}).objetivo), equipo: num((vals[v.id] || {}).equipo) }))
      .filter((x) => x.objetivo > 0 || x.equipo > 0);
    if (lista.length === 0) { setError("No hay montos nuevos para guardar."); return; }
    setGuardando(true);
    try {
      await db.addPremios(lista);
      setVals({});
      setMsg(`Se cargaron ${lista.length} premios de ${mes}. Quedan sin habilitar: habilitalos abajo cuando corresponda.`);
      await recargar();
      setFiltro(mes);
    } catch (e) { setError("No se pudo guardar: " + e.message); }
    setGuardando(false);
  };

  const totalDe = (p) => p.objetivo + p.equipo;
  const usadoDe = (p) => p.usadoObjetivo + p.usadoEquipo;
  const estadoDe = (p) => {
    if (usadoDe(p) >= totalDe(p)) return "Aplicado";
    if (p.habilitado) return usadoDe(p) > 0 ? "Habilitado · aplicado en parte" : "Habilitado";
    return "Cargado (sin habilitar)";
  };
  // Los avisos de la tabla de abajo (habilitar, editar, borrar) se muestran en esa misma tabla.
  const cambiarHabilitado = async (ids, valor) => {
    setErrL(""); setMsgL("");
    try { await db.setPremioHabilitado(ids, valor); await recargar(); } catch (e) { setErrL("No se pudo cambiar: " + e.message); }
  };
  const empezarEdicion = (p) => { setErrL(""); setMsgL(""); setEditId(p.id); setEditVals({ objetivo: String(p.objetivo || ""), equipo: String(p.equipo || "") }); };
  const guardarEdicion = async (p) => {
    setErrL(""); setMsgL("");
    const nObj = num(editVals.objetivo), nEq = num(editVals.equipo);
    if (nObj < p.usadoObjetivo) { setErrL(`Ya se aplicaron ${fmtMoney2(p.usadoObjetivo)} del premio de objetivo: el nuevo monto no puede ser menor. Si te equivocaste, primero deshacé la aplicación (link "deshacer" en la columna Aplicado).`); return; }
    if (nEq < p.usadoEquipo) { setErrL(`Ya se aplicaron ${fmtMoney2(p.usadoEquipo)} del premio de equipo: el nuevo monto no puede ser menor. Si te equivocaste, primero deshacé la aplicación (link "deshacer" en la columna Aplicado).`); return; }
    if (nObj === 0 && nEq === 0) { setErrL("Los dos montos están en 0. Si no corresponde premio, borralo."); return; }
    try {
      await db.updatePremioMontos(p, nObj, nEq);
      setEditId(null);
      setMsgL(`Premio de ${nombreDe(p.vendorId)} (${p.mes}) corregido: objetivo ${fmtMoney2(nObj)}, equipo ${nEq > 0 ? fmtMoney2(nEq) : "–"}.`);
      await recargar();
    } catch (e) { setErrL("No se pudo corregir: " + e.message); }
  };
  // Deshace una aplicación: el premio vuelve a quedar disponible y se limpia la planilla del vendedor.
  const [deshaciendo, setDeshaciendo] = useState(null);
  const deshacerAplicacion = async (p, a) => {
    const v = vendors.find((x) => x.id === p.vendorId);
    const monto = a.montoObjetivo + a.montoEquipo;
    if (!confirm(`¿Deshacer la aplicación de ${fmtMoney2(monto)} del premio de ${nombreDe(p.vendorId)} (${p.mes}) en la rendición del ${a.fechaRendicion}?\n\nSe saca de la planilla (Transferencias y Observaciones) y el premio vuelve a quedar disponible para que el vendedor lo aplique de nuevo.`)) return;
    setErrL(""); setMsgL(""); setDeshaciendo(a.id);
    let reserva = null;
    try {
      reserva = await db.quitarAplicacionPremio(a);
      if (v && v.sheetUrl) {
        await sheets.deshacerPremioSheet(v.sheetUrl, { fecha: a.fechaRendicion, monto, mes: p.mes, objetivo: a.montoObjetivo > 0, equipo: a.montoEquipo > 0 });
      }
      setMsgL(`Aplicación deshecha: ${fmtMoney2(monto)} de ${nombreDe(p.vendorId)} volvieron a estar disponibles.`);
    } catch (e) {
      if (reserva) { try { await db.restaurarAplicacionPremio(reserva); } catch (e2) { /* sigue */ } }
      setErrL("No se pudo deshacer: " + e.message);
    }
    setDeshaciendo(null);
    await recargar();
  };
  const borrar = async (p) => {
    if (!confirm(`¿Borrar el premio de ${nombreDe(p.vendorId)} (${p.mes})?`)) return;
    setErrL(""); setMsgL("");
    try { await db.deletePremio(p.id); await recargar(); } catch (e) { setErrL("No se pudo borrar: " + e.message); }
  };

  const meses = [...new Set((premios || []).map((p) => p.mes))];
  const visibles = (premios || []).filter((p) => !filtro || p.mes === filtro);
  const paraHabilitar = visibles.filter((p) => !p.habilitado && usadoDe(p) < totalDe(p));

  return (
    <>
      <div className="ec-card">
        <h3><Trophy size={16} /> Cargar premios del mes</h3>
        <div className="ec-sub" style={{ marginBottom: 12 }}>Poné los montos de cada vendedor. Si no tiene equipo o no cumplió, dejalo vacío o en 0. Al guardar quedan sin habilitar: el vendedor los ve cuando los habilitás.</div>
        <div className="ec-row2">
          <div className="ec-field"><label>Mes</label>
            <select value={mesNombre} onChange={(e) => setMesNombre(e.target.value)}>{MESES_NOMBRE.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          </div>
          <div className="ec-field"><label>Año</label><input inputMode="decimal" value={anio} onChange={(e) => setAnio(e.target.value)} /></div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table className="ec-table">
            <thead><tr><th>Vendedor</th><th>Premio objetivo ($)</th><th>Premio equipo ($)</th></tr></thead>
            <tbody>
              {ordenados.map((v) => {
                const cargado = yaCargado(v.id);
                return (
                  <tr key={v.id}>
                    <td>{v.nombre}</td>
                    {cargado ? <td colSpan={2} style={{ color: TOKENS.textSoft }}>Ya cargado para {mes}</td> : (
                      <>
                        <td><input style={{ width: 120 }} inputMode="decimal" placeholder="0" value={(vals[v.id] || {}).objetivo || ""} onChange={(e) => setVals({ ...vals, [v.id]: { ...(vals[v.id] || {}), objetivo: e.target.value } })} /></td>
                        <td><input style={{ width: 120 }} inputMode="decimal" placeholder="0" value={(vals[v.id] || {}).equipo || ""} onChange={(e) => setVals({ ...vals, [v.id]: { ...(vals[v.id] || {}), equipo: e.target.value } })} /></td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {error && <div className="ec-error" style={{ marginTop: 10 }}>{error}</div>}
        {msg && <div className="ec-ok">{msg}</div>}
        <button className="ec-btn ec-btn-primary" type="button" disabled={guardando} style={{ marginTop: 12 }} onClick={guardar}>
          {guardando ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={15} />} Guardar premios
        </button>
      </div>

      <div className="ec-card">
        <h3><Trophy size={16} /> Premios cargados</h3>
        {errL && <div className="ec-error" style={{ marginBottom: 10 }}>{errL}</div>}
        {msgL && <div className="ec-ok" style={{ marginBottom: 10 }}>{msgL}</div>}
        {premios === null ? <Spinner label="Cargando..." /> : premios.length === 0 ? <div className="ec-empty">Todavía no hay premios cargados.</div> : (
          <>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
              <select value={filtro} onChange={(e) => setFiltro(e.target.value)}>
                <option value="">Todos los meses</option>
                {meses.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              {paraHabilitar.length > 0 && (
                <button className="ec-btn ec-btn-primary" type="button" onClick={() => { if (confirm(`¿Habilitar ${paraHabilitar.length} premios? Los vendedores los van a ver y podrán aplicarlos.`)) cambiarHabilitado(paraHabilitar.map((p) => p.id), true); }}>
                  Habilitar todos los cargados ({paraHabilitar.length})
                </button>
              )}
            </div>
            <div style={{ overflowX: "auto" }}>
              <table className="ec-table">
                <thead><tr><th>Vendedor</th><th>Mes</th><th>Objetivo</th><th>Equipo</th><th>Estado</th><th>Aplicado</th><th></th></tr></thead>
                <tbody>
                  {visibles.map((p) => {
                    const aps = aplic.filter((a) => a.premioId === p.id);
                    return (
                      <tr key={p.id}>
                        <td>{nombreDe(p.vendorId)}</td>
                        <td>{p.mes}</td>
                        {editId === p.id ? (
                          <>
                            <td><input style={{ width: 100 }} inputMode="decimal" value={editVals.objetivo} onChange={(e) => setEditVals({ ...editVals, objetivo: e.target.value })} /></td>
                            <td><input style={{ width: 100 }} inputMode="decimal" placeholder="0" value={editVals.equipo} onChange={(e) => setEditVals({ ...editVals, equipo: e.target.value })} /></td>
                          </>
                        ) : (
                          <>
                            <td>{fmtMoney2(p.objetivo)}</td>
                            <td>{p.equipo > 0 ? fmtMoney2(p.equipo) : "–"}</td>
                          </>
                        )}
                        <td>{estadoDe(p)}</td>
                        <td>{usadoDe(p) > 0 ? fmtMoney2(usadoDe(p)) : "–"}{aps.map((a) => (
                          <div key={a.id} style={{ fontSize: 11.5, color: TOKENS.textSoft }}>
                            rendición {a.fechaRendicion}: {fmtMoney2(a.montoObjetivo + a.montoEquipo)}{" "}
                            <button type="button" disabled={deshaciendo === a.id} onClick={() => deshacerAplicacion(p, a)} style={{ background: "none", border: "none", padding: 0, color: TOKENS.danger, textDecoration: "underline", cursor: "pointer", fontSize: 11.5 }}>
                              {deshaciendo === a.id ? "deshaciendo..." : "deshacer"}
                            </button>
                          </div>
                        ))}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {editId === p.id ? (
                            <>
                              <button className="ec-btn ec-btn-primary" type="button" onClick={() => guardarEdicion(p)}><Check size={13} /> Guardar</button>{" "}
                              <button className="ec-btn ec-btn-ghost" type="button" onClick={() => setEditId(null)}>Cancelar</button>
                            </>
                          ) : (
                            <>
                              <button className="ec-btn ec-btn-ghost" type="button" onClick={() => empezarEdicion(p)}><Pencil size={13} /> Editar</button>{" "}
                              {usadoDe(p) < totalDe(p) && <button className="ec-btn ec-btn-ghost" type="button" onClick={() => cambiarHabilitado([p.id], !p.habilitado)}>{p.habilitado ? "Deshabilitar" : "Habilitar"}</button>}{" "}
                              {usadoDe(p) === 0 && <button className="ec-btn ec-btn-ghost" type="button" aria-label="Borrar premio" onClick={() => borrar(p)}><Trash2 size={13} /></button>}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </>
  );
}

// Muestra un valor de la solapa Equipo tal cual viene: si es un número, con
// formato de plata; si es texto ("–", "OBJETIVO LOGRADO 👏", etc.), tal cual.
function valorEquipo(v) {
  if (typeof v === "number") return fmtMoney(v);
  const s = String(v || "").trim();
  return s === "" ? "–" : s;
}

function EquipoTab({ vendor, mesRealNombre, mesRealClave }) {
  const [mesSel, setMesSel] = useState(mesRealClave);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState("");
  const nombreSolapaSel = sheets.nombreMesDeValor(mesSel);

  useEffect(() => {
    if (!vendor.sheetUrl) return;
    setInfo(null);
    setError("");
    (async () => {
      try { setInfo(await sheets.fetchEquipoDesdeSheet(vendor.sheetUrl, nombreSolapaSel)); }
      catch (e) { setError(e.message); }
    })();
  }, [vendor.sheetUrl, nombreSolapaSel]);

  if (!vendor.sheetUrl) return null;

  return (
    <div className="ec-card">
      <h3><Users size={16} /> Mi equipo</h3>
      <div style={{ maxWidth: 220, marginBottom: 16 }}><MesField label="Mes a consultar" value={mesSel} onChange={setMesSel} /></div>
      {error ? (
        <div className="ec-error">{error}</div>
      ) : info === null ? (
        <Spinner label="Cargando tu equipo..." />
      ) : !info.tieneEquipo ? (
        <div className="ec-empty">No tenés un equipo a cargo.</div>
      ) : info.error ? (
        <div className="ec-error">{info.error}</div>
      ) : info.miembros.length === 0 ? (
        <div className="ec-empty">Todavía no hay nadie cargado en tu equipo.</div>
      ) : (
        <>
          {(() => {
            const ventasEquipo = info.miembros.reduce((acc, m) => acc + (typeof m.ventas === "number" ? m.ventas : 0), 0);
            const objetivoEquipo = info.miembros.reduce((acc, m) => acc + (typeof m.objetivo === "number" ? m.objetivo : 0), 0);
            const pctEquipo = objetivoEquipo > 0 ? Math.min(100, Math.round((ventasEquipo / objetivoEquipo) * 100)) : 0;
            const restanteEquipo = Math.max(0, objetivoEquipo - ventasEquipo);
            return (
              <div className="ec-card" style={{ background: TOKENS.cream, marginBottom: 14 }}>
                <div className="label" style={{ marginBottom: 6 }}>AVANCE DEL EQUIPO — {nombreSolapaSel.toUpperCase()}</div>
                <div className="ec-big-num">{fmtMoney(ventasEquipo)}</div>
                <div className="ec-sub" style={{ marginBottom: 10 }}>vendido entre todo el equipo sobre una meta conjunta de {fmtMoney(objetivoEquipo)}</div>
                <div className="ec-progress-track"><div className="ec-progress-fill" style={{ width: `${pctEquipo}%` }} /></div>
                <div className="ec-sub" style={{ marginTop: 8 }}>{pctEquipo}% cumplido{restanteEquipo > 0 ? ` · falta ${fmtMoney(restanteEquipo)}` : ""}</div>
              </div>
            );
          })()}
          {info.miembros.map((m, i) => {
          const ventasNum = typeof m.ventas === "number" ? m.ventas : 0;
          const objetivoNum = typeof m.objetivo === "number" ? m.objetivo : 0;
          const pct = objetivoNum > 0 ? Math.min(100, Math.round((ventasNum / objetivoNum) * 100)) : 0;
          return (
            <div className="ec-pedido-row" key={i}>
              <div className="ec-pedido-cliente">{m.nombre}</div>
              <div className="ec-summary-grid" style={{ marginTop: 10 }}>
                <div className="ec-summary-item"><div className="label">VENTAS DE {nombreSolapaSel.toUpperCase()}</div><div className="value">{valorEquipo(m.ventas)}</div></div>
                <div className="ec-summary-item"><div className="label">OBJETIVO</div><div className="value">{valorEquipo(m.objetivo)}</div></div>
              </div>
              {objetivoNum > 0 && <div className="ec-progress-track" style={{ marginTop: 10 }}><div className="ec-progress-fill" style={{ width: `${pct}%` }} /></div>}
              <div className="ec-sub" style={{ marginTop: 8 }}>Restante para el objetivo: {valorEquipo(m.restante)}</div>
              <div className="ec-sub">Rendiciones: {valorEquipo(m.rendiciones)}</div>
            </div>
          );
          })}
        </>
      )}
    </div>
  );
}

function StockTab({ vendor, products, stock, loadError, onChanged }) {
  const [fecha, setFecha] = useState(fechaHoy);
  const [productoId, setProductoId] = useState("");
  const [unidades, setUnidades] = useState("");
  const [observacion, setObservacion] = useState("");
  const [saving, setSaving] = useState(false);
  const [procesando, setProcesando] = useState(null); // fila que se está marcando (hasta que la lista se actualiza)
  const [error, setError] = useState("");

  const productoSel = products.find((p) => p.id === productoId);

  const agregar = async () => {
    setError("");
    if (!productoSel || !unidades || Number(unidades) <= 0) { setError("Elegí un producto y una cantidad mayor a 0."); return; }
    setSaving(true);
    try {
      await sheets.addStockSheet(vendor.sheetUrl, { fecha, producto: productoSel.nombre, unidades: Number(unidades), observacion });
      setUnidades(""); setObservacion(""); setProductoId("");
      onChanged();
    } catch (e) { setError("No se pudo guardar: " + e.message); }
    setSaving(false);
  };
  const marcarEstado = async (s, estado) => {
    const texto = estado === "Vendido" ? "vendido" : "devuelto a casa central";
    if (!confirm(`¿Marcar ${s.producto} × ${s.unidades} como ${texto}? Ya no figurará más en tu stock.`)) return;
    setError("");
    setProcesando(s.fila);
    try { await sheets.updateStockEstadoSheet(vendor.sheetUrl, s.fila, estado); await onChanged(); }
    catch (e) { setError(e.message); }
    setProcesando(null);
  };
  const norm = (e) => String(e || "").trim().toLowerCase();
  const enStock = (s) => norm(s.estado) !== "vendido" && norm(s.estado) !== "devuelto";

  if (!vendor.sheetUrl) return null;

  return (
    <>
      <div className="ec-card">
        <h3><Package size={16} /> Registrar mercadería de más</h3>
        <div className="ec-sub" style={{ marginBottom: 12 }}>Si en un envío te llegó algo de más, registralo acá. Cuando lo vendas o lo devuelvas a casa central, marcalo y deja de figurar en tu stock.</div>
        <FechaField label="Fecha" value={fecha} onChange={setFecha} />
        <div className="ec-field"><label>Producto</label>
          <ProductPicker products={products} value={productoId} onChange={setProductoId} placeholder="Escribí para buscar un producto..." />
        </div>
        <div className="ec-field"><label>Unidades</label><input type="number" min="1" value={unidades} onChange={(e) => setUnidades(e.target.value)} placeholder="0" /></div>
        <div className="ec-field"><label>Observación (opcional)</label><input value={observacion} onChange={(e) => setObservacion(e.target.value)} /></div>
        {error && <div className="ec-error">{error}</div>}
        <button className="ec-btn ec-btn-primary ec-btn-block" onClick={agregar} disabled={saving} type="button">
          {saving ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Plus size={15} />} Registrar
        </button>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "18px 0 10px" }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.textSoft }}>REGISTROS</span>
        <BotonRecargar onClick={onChanged} />
      </div>
      {loadError && <div className="ec-error">{loadError}</div>}
      {stock === null ? <Spinner label="Cargando..." /> : stock.length === 0 ? (
        <div className="ec-empty">Todavía no registraste mercadería de más.</div>
      ) : (
        <>
          {(() => {
            const vigentes = [...stock].reverse().filter(enStock);
            const cerrados = [...stock].reverse().filter((s) => !enStock(s));
            const tarjeta = (s, activo) => (
              <div className="ec-pedido-row" key={s.fila} style={activo ? undefined : { opacity: 0.65 }}>
                <div className="ec-pedido-top">
                  <div><div className="ec-pedido-cliente">{s.producto} × {s.unidades}</div><div className="ec-pedido-meta">{s.fecha}</div></div>
                  <span className={`ec-badge ${norm(s.estado) === "vendido" ? "ec-badge-desp" : activo ? "ec-badge-pend" : ""}`}>{s.estado}</span>
                </div>
                {s.observacion && <div className="ec-note">{s.observacion}</div>}
                {activo && procesando === s.fila && (
                  <div style={{ display: "flex", alignItems: "center", gap: 7, marginTop: 8, fontSize: 13, color: TOKENS.textSoft }}>
                    <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> Actualizando...
                  </div>
                )}
                {activo && procesando !== s.fila && (
                  <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "nowrap" }}>
                    <button type="button" className="ec-btn ec-btn-ghost" style={{ flex: 1, padding: "5px 8px", fontSize: 13, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, whiteSpace: "nowrap" }} disabled={procesando !== null} onClick={() => marcarEstado(s, "Vendido")}>
                      Vendido <Check size={15} color="#2E9E4F" strokeWidth={3} />
                    </button>
                    <button type="button" className="ec-btn ec-btn-ghost" style={{ flex: 1, padding: "5px 8px", fontSize: 13, display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 5, whiteSpace: "nowrap" }} disabled={procesando !== null} onClick={() => marcarEstado(s, "Devuelto")}>
                      Devuelto <Check size={15} color="#D32F2F" strokeWidth={3} />
                    </button>
                  </div>
                )}
              </div>
            );
            return (
              <>
                {vigentes.length === 0 ? <div className="ec-empty">No tenés mercadería en stock ahora.</div> : vigentes.map((s) => tarjeta(s, true))}
                {cerrados.length > 0 && (
                  <>
                    <div style={{ fontSize: 13, fontWeight: 600, color: TOKENS.textSoft, margin: "18px 0 10px" }}>YA NO ESTÁN EN STOCK (vendidos o devueltos)</div>
                    {cerrados.map((s) => tarjeta(s, false))}
                  </>
                )}
              </>
            );
          })()}
        </>
      )}
    </>
  );
}

// Rendición vencida: tiene más de 20 días desde su fecha y todavía no tiene pago ni estado de pago.
const DIAS_RENDICION_VENCIDA = 20;
function diasDeRendicion(fechaTexto) {
  const m = String(fechaTexto || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const hoy = new Date(fechaHoy() + "T00:00:00");
  const f = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return Math.round((hoy - f) / 86400000);
}
function rendicionVencida(r) {
  if (String(r.montoPagado || "").trim() !== "") return null;
  if (String(r.estadoColor || "").trim() !== "") return null;
  if (/^\s*(reca|mp)\s*$/i.test(String(r.estado || ""))) return null;
  const aRendir = String(r.aRendir || "").replace(/[^0-9]/g, "");
  if (!aRendir || Number(aRendir) === 0) return null;
  const dias = diasDeRendicion(r.fecha);
  return dias !== null && dias > DIAS_RENDICION_VENCIDA ? dias : null;
}

// Achica la foto antes de mandarla (máx. 1600 px, JPEG) para que viaje rápido; los PDF se mandan tal cual.
function leerArchivoComprobante(file) {
  return new Promise((resolve, reject) => {
    const aBase64 = (blob) => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result).split(",")[1]); fr.onerror = () => reject(new Error("No se pudo leer el archivo.")); fr.readAsDataURL(blob); };
    if (file.type === "application/pdf") {
      if (file.size > 8 * 1024 * 1024) return reject(new Error("El PDF pesa más de 8 MB."));
      return aBase64(file);
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? aBase64(b) : reject(new Error("No se pudo procesar la imagen."))), "image/jpeg", 0.8);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("El archivo no es una imagen ni un PDF.")); };
    img.src = url;
  });
}

function BotonComprobante({ vendor, rendicion, enviadoEl, onEnviado }) {
  const [estado, setEstado] = useState("idle"); // idle | leyendo | listo | enviando
  const [err, setErr] = useState("");
  const [adjunto, setAdjunto] = useState(null); // { base64, mime, nombre, nombreOriginal }
  const inputRef = useRef(null);
  const elegir = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setErr(""); setEstado("leyendo");
    try {
      const esPdf = file.type === "application/pdf";
      const base64 = await leerArchivoComprobante(file);
      setAdjunto({ base64, mime: esPdf ? "application/pdf" : "image/jpeg", nombre: esPdf ? (file.name || "comprobante.pdf") : "comprobante.jpg", nombreOriginal: file.name || (esPdf ? "comprobante.pdf" : "comprobante.jpg") });
      setEstado("listo");
    } catch (ex) { setErr(ex.message || "No se pudo leer el archivo."); setEstado("idle"); }
  };
  const cancelar = () => { setAdjunto(null); setErr(""); setEstado("idle"); };
  const enviar = async () => {
    if (!adjunto) return;
    setErr(""); setEstado("enviando");
    try {
      const r = await sheets.enviarComprobanteSheet({ vendedor: vendor.nombre, fechaRendicion: rendicion.fecha, nombreArchivo: adjunto.nombre, mime: adjunto.mime, base64: adjunto.base64 });
      setAdjunto(null); setEstado("idle");
      onEnviado && onEnviado(rendicion.fecha, (r && r.enviadoEl) || "hoy");
    } catch (ex) { setErr(ex.message || "No se pudo enviar."); setEstado("listo"); }
  };
  const input = <input ref={inputRef} type="file" accept="image/*,application/pdf" style={{ display: "none" }} onChange={elegir} />;
  if (adjunto && (estado === "listo" || estado === "enviando")) {
    const ocupado = estado === "enviando";
    return (
      <div style={{ marginTop: 8 }}>
        {input}
        <div className="ec-note" style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 6, wordBreak: "break-all" }}>
          <FileDown size={14} style={{ flexShrink: 0 }} /><span>{adjunto.nombreOriginal}</span>
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
          <button className="ec-btn ec-btn-ghost" disabled={ocupado} onClick={cancelar} style={{ flex: 1, justifyContent: "center" }}>Cambiar archivo</button>
          <button className="ec-btn ec-btn-primary" disabled={ocupado} onClick={enviar} style={{ flex: 1, justifyContent: "center" }}>
            {ocupado ? <><Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> Enviando...</> : <><Check size={14} /> Enviar</>}
          </button>
        </div>
        {err && <div className="ec-error" style={{ marginTop: 6 }}>{err}</div>}
      </div>
    );
  }
  return (
    <div style={{ marginTop: 8 }}>
      {input}
      {enviadoEl && <div className="ec-note" style={{ marginTop: 0, marginBottom: 8 }}><Check size={12} style={{ marginRight: 5, verticalAlign: -2 }} />Recibimos tu comprobante el {enviadoEl}.</div>}
      <button className="ec-btn ec-btn-ghost" disabled={estado === "leyendo"} onClick={() => inputRef.current && inputRef.current.click()} style={{ width: "100%", justifyContent: "center" }}>
        {estado === "leyendo" ? <><Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> Cargando...</> : <><Upload size={14} /> {enviadoEl ? "Adjuntar otro comprobante" : "Adjuntar comprobante de pago"}</>}
      </button>
      {err && <div className="ec-error" style={{ marginTop: 6 }}>{err}</div>}
    </div>
  );
}

// ---------- PREMIOS: el vendedor los aplica a su próxima rendición pendiente ----------

const COLOR_PREMIO = "#C8891B";

// Convierte un monto tal como se ve en la planilla en número: "$ 765.000", "$ 50,000", "$3,270.00", "-$ 1.234,50"...
// (la planilla puede mostrar los miles con punto o con coma, y los decimales al revés).
function montoDeTexto(t) {
  let s = String(t == null ? "" : t).trim();
  const neg = /-/.test(s) || /^\(.*\)$/.test(s);
  s = s.replace(/[^0-9.,]/g, "");
  if (!s) return 0;
  const ultimoPunto = s.lastIndexOf(".");
  const ultimaComa = s.lastIndexOf(",");
  let dec = "";
  if (ultimoPunto >= 0 && ultimaComa >= 0) dec = ultimoPunto > ultimaComa ? "." : ",";
  else {
    const sep = ultimoPunto >= 0 ? "." : ultimaComa >= 0 ? "," : "";
    if (sep) {
      const cantidad = s.split(sep).length - 1;
      const despues = s.length - s.lastIndexOf(sep) - 1;
      if (cantidad === 1 && despues !== 3) dec = sep; // "12,5" o "3.27" son decimales; "50,000" y "765.000" son miles
    }
  }
  let n;
  if (dec) {
    const i = s.lastIndexOf(dec);
    n = Number(s.slice(0, i).replace(/[.,]/g, "") + "." + s.slice(i + 1).replace(/[.,]/g, ""));
  } else {
    n = Number(s.replace(/[.,]/g, ""));
  }
  n = n || 0;
  return neg ? -n : n;
}
// Lo que queda por rendir: el número real que manda la planilla; si no viniera, se lee del texto.
function montoARendir(r) {
  return typeof r.aRendirNum === "number" ? r.aRendirNum : montoDeTexto(r.aRendir);
}
function ordenDeFecha(txt) {
  const m = String(txt || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : 0;
}

// La rendición a la que se aplica el premio: la pendiente más vieja (sin pago ni estado) que tenga algo para rendir.
function rendicionParaPremio(rendiciones) {
  const pendientes = (rendiciones || []).filter((r) => {
    if (String(r.montoPagado || "").trim() !== "") return false;
    if (String(r.estadoColor || "").trim() !== "") return false;
    if (/^\s*(reca|mp)\s*$/i.test(String(r.estado || ""))) return false;
    return montoARendir(r) > 0;
  });
  pendientes.sort((a, b) => ordenDeFecha(a.fecha) - ordenDeFecha(b.fecha));
  return pendientes[0] || null;
}

// Reparte los premios disponibles (del más viejo al más nuevo) hasta el monto a rendir. Lo que sobra queda para la próxima.
function planPremios(premios, aRendir) {
  let tope = Math.max(Math.round(aRendir * 100) / 100, 0);
  let disponible = 0;
  const items = [];
  premios.forEach((p) => {
    const dO = Math.max(Math.round((p.objetivo - p.usadoObjetivo) * 100) / 100, 0);
    const dE = Math.max(Math.round((p.equipo - p.usadoEquipo) * 100) / 100, 0);
    disponible += dO + dE;
    const mO = Math.min(dO, tope); tope = Math.round((tope - mO) * 100) / 100;
    const mE = Math.min(dE, tope); tope = Math.round((tope - mE) * 100) / 100;
    if (mO + mE > 0) items.push({ premio: p, dO, dE, montoObjetivo: mO, montoEquipo: mE });
  });
  const total = items.reduce((s, i) => s + i.montoObjetivo + i.montoEquipo, 0);
  return { items, total: Math.round(total * 100) / 100, restante: Math.round((disponible - total) * 100) / 100 };
}

// "Octubre 2026" -> "octubre" (con el año solo si no es el año actual).
function mesParaCartel(mes) {
  const partes = String(mes || "").trim().split(/\s+/);
  if (partes.length > 1 && partes[partes.length - 1] === fechaHoy().slice(0, 4)) partes.pop();
  return partes.join(" ").toLowerCase();
}

// Texto que queda en OBSERVACIONES de la planilla. Lo que está en 0 no aparece.
function textoObservacionPremio(items) {
  const partes = [];
  items.forEach((i) => {
    const mes = String(i.premio.mes || "").toUpperCase();
    if (i.montoObjetivo > 0) partes.push(`PREMIO OBJETIVO ${mes} ${fmtMoney2(i.montoObjetivo)}`);
    if (i.montoEquipo > 0) partes.push(`PREMIO EQUIPO ${mes} ${fmtMoney2(i.montoEquipo)}`);
  });
  return partes.join(" + ");
}

function PremioAplicar({ vendor, rendiciones, onChanged }) {
  const [premios, setPremios] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState(null);

  const cargar = useCallback(() => db.fetchPremiosDisponibles(vendor.id).then(setPremios).catch(() => setPremios([])), [vendor.id]);
  useEffect(() => { cargar(); }, [cargar, rendiciones]);

  const destino = rendicionParaPremio(rendiciones);
  const plan = destino && premios.length > 0 ? planPremios(premios, montoARendir(destino)) : null;
  const hayPremio = plan && plan.items.length > 0;

  const aplicar = async () => {
    if (!hayPremio || aplicando) return;
    setAplicando(true); setError("");
    const reservas = [];
    try {
      // Primero se descuenta del premio (con control para que nunca se aplique dos veces) y después se escribe en la planilla.
      for (const it of plan.items) {
        reservas.push(await db.reservarAplicacionPremio({ premio: it.premio, montoObjetivo: it.montoObjetivo, montoEquipo: it.montoEquipo, fechaRendicion: destino.fecha }));
      }
      await sheets.aplicarPremioSheet(vendor.sheetUrl, { fecha: destino.fecha, monto: plan.total, observacion: textoObservacionPremio(plan.items) });
      setHecho({ total: plan.total, fecha: destino.fecha });
      setAbierto(false);
      await cargar();
      if (onChanged) onChanged();
    } catch (e) {
      for (const r of reservas) { try { await db.deshacerAplicacionPremio(r); } catch (e2) { /* sigue */ } }
      setError("No se pudo aplicar el premio: " + e.message);
    }
    setAplicando(false);
  };

  return (
    <>
      {hecho && <div className="ec-note" style={{ background: "#E6F3EA", color: "#1E6B3C", fontWeight: 600, marginBottom: 12 }}>✓ Aplicamos tu premio de {fmtMoney2(hecho.total)} a tu rendición del {hecho.fecha}.</div>}
      {hayPremio && (
        <div style={{ background: "#FFF6E0", border: "1px solid #EBCB84", borderRadius: 10, padding: 14, marginBottom: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600, fontSize: 14.5 }}><Trophy size={18} color={COLOR_PREMIO} /> Tenés un premio para aplicar</div>
          <div style={{ fontSize: 24, fontWeight: 700, color: "#5C4207", margin: "6px 0 2px" }}>{fmtMoney2(plan.total + plan.restante)}</div>
          <div style={{ fontSize: 12.5, color: "#7A5A12" }}>Se descuenta de tu rendición del {destino.fecha}</div>
          <button className="ec-btn" type="button" style={{ width: "100%", background: COLOR_PREMIO, color: "#fff", marginTop: 10, letterSpacing: 0.4 }} onClick={() => { setError(""); setAbierto(true); }}>APLICAR PREMIO</button>
        </div>
      )}
      {abierto && hayPremio && (
        <div style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(20,37,58,0.6)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }}>
          <div role="dialog" aria-modal="true" style={{ background: "#fff", borderRadius: 14, padding: "24px 18px 18px", width: "100%", maxWidth: 380, maxHeight: "90vh", overflowY: "auto", textAlign: "center" }}>
            <Trophy size={44} color={COLOR_PREMIO} />
            <div className="ec-serif" style={{ fontSize: 22, fontWeight: 700, color: TOKENS.olive, margin: "6px 0 14px" }}>¡Felicitaciones!</div>
            {plan.items.map((it) => (
              <React.Fragment key={it.premio.id}>
                {it.dO > 0 && <p style={{ margin: "0 0 10px", fontSize: 14, lineHeight: 1.45, textAlign: "left", background: TOKENS.cream, borderRadius: 8, padding: "10px 12px" }}>Tu premio por haber logrado el <b style={{ color: TOKENS.olive }}>objetivo del mes de {mesParaCartel(it.premio.mes)}</b> es de <b style={{ color: TOKENS.olive }}>{fmtMoney2(it.dO)}</b>.</p>}
                {it.dE > 0 && <p style={{ margin: "0 0 10px", fontSize: 14, lineHeight: 1.45, textAlign: "left", background: TOKENS.cream, borderRadius: 8, padding: "10px 12px" }}>Tu premio por <b style={{ color: TOKENS.olive }}>equipo del mes de {mesParaCartel(it.premio.mes)}</b> es de <b style={{ color: TOKENS.olive }}>{fmtMoney2(it.dE)}</b>.</p>}
              </React.Fragment>
            ))}
            <div style={{ fontSize: 13, color: TOKENS.textSoft, margin: "4px 0 2px" }}>Se descuenta de tu rendición del {destino.fecha}: <b>{fmtMoney2(plan.total)}</b>.</div>
            {plan.restante > 0 && <div style={{ fontSize: 13, color: TOKENS.textSoft }}>Te quedan <b>{fmtMoney2(plan.restante)}</b> para tu próxima rendición.</div>}
            <div style={{ fontSize: 14, margin: "12px 0 4px" }}>Gracias por el compromiso.</div>
            {error && <div className="ec-error" style={{ marginTop: 10, textAlign: "left" }}>{error}</div>}
            <button className="ec-btn" type="button" disabled={aplicando} style={{ width: "100%", background: COLOR_PREMIO, color: "#fff", marginTop: 12, letterSpacing: 0.4 }} onClick={aplicar}>
              {aplicando ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : null} CERRAR
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function RendicionesTab({ vendor, rendiciones, error, onChanged }) {
  // Comprobantes ya enviados (para no dejar adjuntar dos veces el de la misma rendición).
  const [comprobantes, setComprobantes] = useState({});
  const [abiertas, setAbiertas] = useState({}); // rendiciones desplegadas (por fecha)
  useEffect(() => {
    let vivo = true;
    sheets.fetchComprobantesSheet({ vendedor: vendor.nombre }).then((m) => { if (vivo) setComprobantes(m); }).catch(() => {});
    return () => { vivo = false; };
  }, [vendor.nombre, rendiciones]);
  if (!vendor.sheetUrl) return null;
  if (error) return <div className="ec-error">{error}</div>;
  if (rendiciones === null) return <Spinner label="Cargando rendiciones..." />;

  // Rendición pagada: un cuadradito de color según el estado de pago (A verde, B amarillo, C rojo).
  // Rendición impaga: la etiqueta PENDIENTE.
  const COLOR_PAGO = { A: "#2E9E5B", B: "#F2B01E", C: "#D64545" };
  const TITULO_PAGO = { A: "Pagada a término", B: "Pagada con demora intermedia", C: "Pagada fuera de término" };
  const estadoDePago = (r) => {
    const letra = String(r.estadoColor || "").trim().toUpperCase();
    if (COLOR_PAGO[letra]) return (
      <span title={TITULO_PAGO[letra]} aria-label={TITULO_PAGO[letra]} style={{ display: "inline-block", width: 18, height: 18, borderRadius: 4, background: COLOR_PAGO[letra], flexShrink: 0 }} />
    );
    if (String(r.montoPagado || "").trim() !== "") return null; // tiene un pago cargado pero todavía sin estado
    const diasVenc = rendicionVencida(r);
    if (diasVenc !== null) return <span className="ec-badge" style={{ background: "#FBE3E0", color: TOKENS.danger }}>VENCIDA · {diasVenc} días</span>;
    return <span className="ec-badge ec-badge-pend">PENDIENTE</span>;
  };

  return (
    <>
      <PremioAplicar vendor={vendor} rendiciones={rendiciones} onChanged={onChanged} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: TOKENS.textSoft }}>HISTORIAL DE RENDICIONES</span>
        <BotonRecargar onClick={onChanged} />
      </div>
      {rendiciones.length === 0 ? (
        <div className="ec-empty">Todavía no hay rendiciones cargadas.</div>
      ) : (
        // Las más nuevas arriba y las más viejas abajo (por la fecha de la rendición).
        rendiciones.map((r, i) => {
          const m = String(r.fecha || "").match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
          return { r, orden: m ? Number(m[3]) * 10000 + Number(m[2]) * 100 + Number(m[1]) : 0, i };
        }).sort((x, y) => y.orden - x.orden || y.i - x.i).map(({ r, i }) => {
          const abierta = !!abiertas[i];
          const pagada = String(r.montoPagado || "").trim() !== "";
          return (
            <div className="ec-pedido-row" key={i}>
              <button type="button" aria-expanded={abierta} onClick={() => setAbiertas((o) => ({ ...o, [i]: !o[i] }))}
                style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "space-between", gap: 8, background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left", font: "inherit", color: "inherit" }}>
                <div>
                  <div className="ec-pedido-cliente">{r.fecha}</div>
                  <div className="ec-pedido-meta">{pagada ? `Pagado ${r.montoPagado}` : `A rendir ${r.aRendir}`}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {estadoDePago(r)}
                  <ChevronRight size={16} style={{ transform: abierta ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} />
                </div>
              </button>
              {abierta && (
                <div style={{ marginTop: 10 }}>
                  <div className="ec-pedido-meta" style={{ marginBottom: 6 }}>Vendido {r.totalVendido} · Comisión {r.comision}</div>
                  <div className="ec-linea"><span>Transferencias</span><span>{r.transferencias}</span></div>
                  <div className="ec-linea"><span>Envío</span><span>{r.envio}</span></div>
                  <div className="ec-subtotal"><span>A rendir</span><span>{r.aRendir}</span></div>
                  {r.montoPagado && <div className="ec-note">Pagado: {r.montoPagado} {r.fechaPago ? `el ${r.fechaPago}` : ""}</div>}
                  {r.observaciones && <div className="ec-note">{r.observaciones}</div>}
                  {!pagada && <BotonComprobante vendor={vendor} rendicion={r} enviadoEl={comprobantes[r.fecha]} onEnviado={(f, d) => setComprobantes((c) => ({ ...c, [f]: d }))} />}
                </div>
              )}
            </div>
          );
        })
      )}
    </>
  );
}

// ---------------- ADMIN APP ----------------

function AdminApp({ vendors, products, onLogout, refreshVendors, refreshProducts, soloPedidos }) {
  const [tab, setTab] = useState(soloPedidos ? "pedidos" : "vendedores");
  return (
    <div className="ec-admin-shell">
      <div className="ec-topbar">
        <div><div style={{ display: "flex", alignItems: "center", gap: 8 }}><img src="/logo.png" alt="El Castaño" style={{ height: 20 }} /><span className="ec-serif" style={{ fontSize: 14, color: TOKENS.textSoft }}>· Admin</span></div><div className="ec-sub" style={{ marginTop: 4 }}>{soloPedidos ? "Pedidos de vendedores" : "Panel de gestión de vendedores"}</div></div>
        <button className="ec-btn ec-btn-ghost" onClick={onLogout}><LogOut size={14} /> Salir</button>
      </div>
      <div className="ec-admin-tabs">
        {!soloPedidos && <button className={`ec-admin-tab ${tab === "vendedores" ? "active" : ""}`} onClick={() => setTab("vendedores")}><Users size={14} /> Vendedores</button>}
        {!soloPedidos && <button className={`ec-admin-tab ${tab === "productos" ? "active" : ""}`} onClick={() => setTab("productos")}><Boxes size={14} /> Productos</button>}
        {!soloPedidos && <button className={`ec-admin-tab ${tab === "objetivos" ? "active" : ""}`} onClick={() => setTab("objetivos")}><Target size={14} /> Objetivos</button>}
        <button className={`ec-admin-tab ${tab === "pedidos" ? "active" : ""}`} onClick={() => setTab("pedidos")}><ListChecks size={14} /> Pedidos</button>
        {!soloPedidos && <button className={`ec-admin-tab ${tab === "catalogos" ? "active" : ""}`} onClick={() => setTab("catalogos")}><BookOpen size={14} /> Catálogos</button>}
        {!soloPedidos && <button className={`ec-admin-tab ${tab === "premios" ? "active" : ""}`} onClick={() => setTab("premios")}><Trophy size={14} /> Premios</button>}
        {!soloPedidos && <button className={`ec-admin-tab ${tab === "terminos" ? "active" : ""}`} onClick={() => setTab("terminos")}><ShieldCheck size={14} /> Términos</button>}
      </div>
      <div className="ec-content" style={{ paddingBottom: 40 }}>
        {!soloPedidos && tab === "vendedores" && <VendedoresAdmin vendors={vendors} refreshVendors={refreshVendors} />}
        {!soloPedidos && tab === "productos" && <ProductosAdmin products={products} refreshProducts={refreshProducts} />}
        {!soloPedidos && tab === "objetivos" && <ObjetivosAdmin vendors={vendors} />}
        {tab === "pedidos" && <PedidosAdmin vendors={vendors} />}
        {!soloPedidos && tab === "catalogos" && <CatalogosAdmin />}
        {!soloPedidos && tab === "premios" && <PremiosAdmin vendors={vendors} />}
        {!soloPedidos && tab === "terminos" && <TerminosAdmin vendors={vendors} />}
      </div>
    </div>
  );
}

function VendedoresAdmin({ vendors, refreshVendors }) {
  const [form, setForm] = useState({ nombre: "", usuario: "", password: "", comision: "10", sheetUrl: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editVals, setEditVals] = useState({});

  const agregar = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError("");
    if (!form.nombre.trim() || !form.usuario.trim() || !form.password.trim()) { setError("Completá nombre, usuario y contraseña."); return; }
    if (vendors.some((v) => v.usuario.toLowerCase() === form.usuario.trim().toLowerCase())) { setError("Ya existe un vendedor con ese usuario."); return; }
    setSaving(true);
    try {
      await db.addVendor({ nombre: form.nombre.trim(), usuario: form.usuario.trim(), password: form.password, comision: (Number(form.comision) || 0) / 100, sheetUrl: form.sheetUrl.trim() });
      setForm({ nombre: "", usuario: "", password: "", comision: "10", sheetUrl: "" });
      refreshVendors();
    } catch (err) { setError("No se pudo guardar: " + err.message); }
    setSaving(false);
  };

  const startEdit = (v) => { setEditId(v.id); setEditVals({ ...v, comisionPct: Math.round(v.comision * 100) }); };
  const saveEdit = async () => {
    try {
      await db.updateVendor(editId, { nombre: editVals.nombre, usuario: editVals.usuario, password: editVals.password, comision: (Number(editVals.comisionPct) || 0) / 100, sheetUrl: editVals.sheetUrl });
      setEditId(null); refreshVendors();
    } catch (err) { setError("No se pudo guardar el cambio: " + err.message); }
  };
  const eliminar = async (id) => {
    const v = vendors.find((x) => x.id === id);
    if (!confirm(`¿Borrar al vendedor "${v ? v.nombre : ""}"? Se pierde su ficha y su acceso a la app (la planilla de Google no se borra). Esto no se puede deshacer.`)) return;
    try { await db.deleteVendor(id); refreshVendors(); } catch (err) { setError("No se pudo borrar: " + err.message); }
  };

  return (
    <>
      <div className="ec-card">
        <h3><Plus size={16} /> Nuevo vendedor</h3>
        <div onKeyDown={(e) => { if (e.key === "Enter") agregar(e); }}>
          <div className="ec-row2">
            <div className="ec-field"><label>Nombre</label><input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></div>
            <div className="ec-field"><label>Usuario</label><input value={form.usuario} onChange={(e) => setForm({ ...form, usuario: e.target.value })} /></div>
          </div>
          <div className="ec-row2">
            <div className="ec-field"><label>Contraseña</label><input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></div>
            <div className="ec-field"><label>Comisión (%)</label><input type="number" min="0" max="100" value={form.comision} onChange={(e) => setForm({ ...form, comision: e.target.value })} /></div>
          </div>
          <div className="ec-field"><label>Link de su planilla de Google Sheets</label><input value={form.sheetUrl} onChange={(e) => setForm({ ...form, sheetUrl: e.target.value })} placeholder="https://docs.google.com/spreadsheets/d/..." /></div>
          {error && <div className="ec-error">{error}</div>}
          <button className="ec-btn ec-btn-primary" disabled={saving} type="button" onClick={agregar}>Agregar vendedor</button>
        </div>
      </div>
      <div className="ec-card">
        <h3><Users size={16} /> Vendedores ({vendors.length})</h3>
        <div style={{ overflowX: "auto" }}>
        <table className="ec-table">
          <thead><tr><th>Nombre</th><th>Usuario</th><th>Comisión</th><th>Planilla</th><th></th></tr></thead>
          <tbody>
            {vendors.map((v) => editId === v.id ? (
              <tr key={v.id}>
                <td><input value={editVals.nombre} onChange={(e) => setEditVals({ ...editVals, nombre: e.target.value })} />
                  <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, marginTop: 6, cursor: "pointer" }}><input type="checkbox" checked={!!editVals.es_regalo} onChange={(e) => setEditVals({ ...editVals, es_regalo: e.target.checked })} /> Regalo por compra</label></td>
                <td><input value={editVals.usuario} onChange={(e) => setEditVals({ ...editVals, usuario: e.target.value })} /></td>
                <td><input type="number" style={{ width: 70 }} value={editVals.comisionPct} onChange={(e) => setEditVals({ ...editVals, comisionPct: e.target.value })} /></td>
                <td><input style={{ width: 160 }} value={editVals.sheetUrl} onChange={(e) => setEditVals({ ...editVals, sheetUrl: e.target.value })} /></td>
                <td className="ec-row-actions">
                  <button className="ec-btn ec-btn-primary" style={{ padding: "6px 9px" }} onClick={saveEdit}><Check size={13} /></button>
                  <button className="ec-btn ec-btn-ghost" style={{ padding: "6px 9px" }} onClick={() => setEditId(null)}><X size={13} /></button>
                </td>
              </tr>
            ) : (
              <tr key={v.id}>
                <td>{v.nombre}</td><td>{v.usuario}</td><td>{Math.round(v.comision * 100)}%</td>
                <td>{v.sheetUrl ? <a href={v.sheetUrl} target="_blank" rel="noreferrer" style={{ color: TOKENS.olive }}><ExternalLink size={13} /></a> : <span style={{ color: TOKENS.danger, fontSize: 12 }}>Sin planilla</span>}</td>
                <td className="ec-row-actions">
                  <button className="ec-btn ec-btn-ghost" style={{ padding: "6px 9px" }} onClick={() => startEdit(v)}>Editar</button>
                  <button className="ec-btn ec-btn-ghost" style={{ padding: "6px 9px", color: TOKENS.danger }} onClick={() => eliminar(v.id)}>Borrar</button>
                </td>
              </tr>
            ))}
            {vendors.length === 0 && <tr><td colSpan={5} className="ec-empty">Todavía no hay vendedores cargados.</td></tr>}
          </tbody>
        </table>
        </div>
      </div>
    </>
  );
}

// Busca la solapa más apropiada ("Precios" si existe, si no la primera) y
// dentro de ella detecta cuál es la fila real de encabezados (puede no ser
// la primera, como en los archivos de El Castaño que arrancan con un título).
// Reconoce nombres de columna alternativos (Nombre / Nombre producto / Producto,
// Granel / Granel/Industrias, etc.) para no obligar a reformatear el archivo.
function parseCatalogWorkbook(wb) {
  const nombreSolapa = wb.SheetNames.find((n) => n.trim().toLowerCase() === "precios") || wb.SheetNames[0];
  const ws = wb.Sheets[nombreSolapa];
  const filas = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });

  const ALIAS = {
    nombre: ["nombre producto", "nombre", "producto"],
    sku: ["sku"],
    minorista: ["minorista"],
    mayorista: ["mayorista"],
    granel: ["granel/industrias", "granel"],
    comercios: ["comercios"],
  };

  let headerRowIdx = -1;
  let colIndex = {};
  for (let i = 0; i < Math.min(filas.length, 15); i++) {
    const celdas = filas[i].map((c) => String(c).trim().toLowerCase());
    const tieneNombre = celdas.some((c) => ALIAS.nombre.includes(c));
    if (!tieneNombre) continue;
    const encontrar = (alias) => {
      const idx = celdas.findIndex((c) => alias.includes(c));
      return idx;
    };
    colIndex = {
      nombre: encontrar(ALIAS.nombre),
      sku: encontrar(ALIAS.sku),
      minorista: encontrar(ALIAS.minorista),
      mayorista: encontrar(ALIAS.mayorista),
      granel: encontrar(ALIAS.granel),
      comercios: encontrar(ALIAS.comercios),
    };
    headerRowIdx = i;
    break;
  }
  if (headerRowIdx === -1) return { solapa: nombreSolapa, filas: [] };

  const num = (v) => {
    if (v === "" || v === null || v === undefined) return 0;
    if (typeof v === "number") return v;
    const limpio = String(v).replace(/[^0-9.,-]/g, "").replace(",", ".");
    return Number(limpio) || 0;
  };

  // Una celda con un 0 escrito (no vacía) se marca: sirve para poner un precio en 0 cuando se actualiza un solo formato.
  const esCeroEscrito = (v) => v !== "" && v !== null && v !== undefined && /\d/.test(String(v)) && num(v) === 0;

  const resultado = [];
  for (let i = headerRowIdx + 1; i < filas.length; i++) {
    const fila = filas[i];
    const nombre = colIndex.nombre >= 0 ? String(fila[colIndex.nombre] || "").trim() : "";
    if (!nombre) continue;
    resultado.push({
      nombre,
      sku: colIndex.sku >= 0 ? String(fila[colIndex.sku] || "").trim() : "",
      minorista: colIndex.minorista >= 0 ? num(fila[colIndex.minorista]) : 0,
      mayorista: colIndex.mayorista >= 0 ? num(fila[colIndex.mayorista]) : 0,
      granel: colIndex.granel >= 0 ? num(fila[colIndex.granel]) : 0,
      comercios: colIndex.comercios >= 0 ? num(fila[colIndex.comercios]) : 0,
      ceros: {
        minorista: colIndex.minorista >= 0 && esCeroEscrito(fila[colIndex.minorista]),
        mayorista: colIndex.mayorista >= 0 && esCeroEscrito(fila[colIndex.mayorista]),
        granel: colIndex.granel >= 0 && esCeroEscrito(fila[colIndex.granel]),
        comercios: colIndex.comercios >= 0 && esCeroEscrito(fila[colIndex.comercios]),
      },
    });
  }
  const columnas = ["minorista", "mayorista", "granel", "comercios"].filter((k) => colIndex[k] >= 0);
  return { solapa: nombreSolapa, filas: resultado, columnas };
}

// ---------- CATÁLOGOS ----------

function CatalogosTab() {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { db.fetchCatalogos().then(setLista).catch((e) => setError(e.message)); }, []);

  return (
    <div className="ec-card">
      <h3><BookOpen size={16} /> Catálogos</h3>
      <div className="ec-sub" style={{ marginBottom: 12 }}>Descargalos desde acá.</div>
      {error && <div className="ec-error">{error}</div>}
      {lista === null && !error ? <Spinner label="Cargando..." /> : lista && lista.length === 0 ? (
        <div className="ec-empty">Todavía no hay catálogos cargados.</div>
      ) : (lista || []).map((c) => (
        <div className="ec-pedido-row" key={c.id}>
          <div className="ec-pedido-cliente" style={{ marginBottom: 8 }}>{c.nombre}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <a className="ec-btn ec-btn-ghost" style={{ flex: 1, padding: "6px 10px", justifyContent: "center", textDecoration: "none" }} href={c.url} download={`${c.nombre}.pdf`} target="_blank" rel="noopener noreferrer"><FileDown size={14} /> Descargar</a>
          </div>
        </div>
      ))}
    </div>
  );
}

function CatalogosAdmin() {
  const [lista, setLista] = useState(null);
  const [error, setError] = useState("");
  const [nombre, setNombre] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [claveInput, setClaveInput] = useState(0);
  const [ocupado, setOcupado] = useState(null); // "nuevo" o id del catálogo que se está procesando
  const [editando, setEditando] = useState(null); // { id, nombre }

  const cargar = useCallback(async () => {
    try { setLista(await db.fetchCatalogos()); } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const validarPdf = (f) => {
    if (!f) return "Elegí un archivo PDF.";
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) return "El archivo tiene que ser un PDF.";
    if (f.size > 50 * 1024 * 1024) return "El PDF pesa más de 50 MB (el máximo permitido).";
    return "";
  };

  const agregar = async () => {
    setError("");
    if (!nombre.trim()) { setError("Escribí el nombre del catálogo."); return; }
    const err = validarPdf(archivo);
    if (err) { setError(err); return; }
    setOcupado("nuevo");
    try {
      await db.addCatalogo(nombre.trim(), archivo, (lista || []).length + 1);
      setNombre(""); setArchivo(null); setClaveInput((k) => k + 1);
      await cargar();
    } catch (e) { setError("No se pudo subir: " + e.message); }
    setOcupado(null);
  };

  const reemplazar = async (c, f) => {
    setError("");
    const err = validarPdf(f);
    if (err) { setError(err); return; }
    setOcupado(c.id);
    try { await db.reemplazarCatalogo(c, f); await cargar(); }
    catch (e) { setError("No se pudo reemplazar: " + e.message); }
    setOcupado(null);
  };

  const borrar = async (c) => {
    if (!confirm(`¿Borrar el catálogo "${c.nombre}"? Los vendedores dejan de verlo.`)) return;
    setError(""); setOcupado(c.id);
    try { await db.eliminarCatalogo(c); await cargar(); }
    catch (e) { setError("No se pudo borrar: " + e.message); }
    setOcupado(null);
  };

  const guardarNombre = async () => {
    if (!editando || !editando.nombre.trim()) return;
    setOcupado(editando.id);
    try { await db.renombrarCatalogo(editando.id, editando.nombre.trim()); setEditando(null); await cargar(); }
    catch (e) { setError("No se pudo renombrar: " + e.message); }
    setOcupado(null);
  };

  return (
    <>
      <div className="ec-card">
        <h3><BookOpen size={16} /> Agregar catálogo</h3>
        <div className="ec-field"><label>Nombre (lo que ve el vendedor)</label><input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Catálogo minorista" /></div>
        <div className="ec-field"><label>Archivo PDF (hasta 50 MB)</label><input key={claveInput} type="file" accept="application/pdf" onChange={(e) => setArchivo(e.target.files && e.target.files[0] ? e.target.files[0] : null)} /></div>
        {error && <div className="ec-error">{error}</div>}
        <button className="ec-btn ec-btn-primary" type="button" disabled={ocupado === "nuevo"} onClick={agregar}>
          {ocupado === "nuevo" ? <><Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> Subiendo...</> : <><Upload size={15} /> Subir catálogo</>}
        </button>
      </div>
      <div className="ec-card">
        <h3>Catálogos cargados</h3>
        {lista === null ? <Spinner label="Cargando..." /> : lista.length === 0 ? <div className="ec-empty">Todavía no cargaste ninguno.</div> : lista.map((c) => (
          <div className="ec-pedido-row" key={c.id}>
            {editando && editando.id === c.id ? (
              <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                <input style={{ flex: 1, padding: 8, border: `1px solid ${TOKENS.border}`, borderRadius: 8, fontFamily: "inherit", fontSize: 14 }} value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} />
                <button type="button" className="ec-btn ec-btn-primary" onClick={guardarNombre}><Check size={14} /></button>
                <button type="button" className="ec-btn ec-btn-ghost" onClick={() => setEditando(null)}><X size={14} /></button>
              </div>
            ) : (
              <div className="ec-pedido-cliente" style={{ marginBottom: 8 }}>
                {c.nombre}
                <button type="button" onClick={() => setEditando({ id: c.id, nombre: c.nombre })} style={{ background: "none", border: "none", cursor: "pointer", color: TOKENS.textSoft, marginLeft: 8 }} aria-label="Cambiar nombre"><Pencil size={13} /></button>
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <a className="ec-btn ec-btn-ghost" style={{ padding: "6px 10px", textDecoration: "none" }} href={c.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14} /> Ver</a>
              <label className="ec-btn ec-btn-ghost" style={{ padding: "6px 10px", cursor: "pointer" }}>
                {ocupado === c.id ? <Loader2 size={14} style={{ animation: "spin 0.9s linear infinite" }} /> : <Upload size={14} />} Reemplazar PDF
                <input type="file" accept="application/pdf" style={{ display: "none" }} disabled={ocupado !== null} onChange={(e) => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) reemplazar(c, f); }} />
              </label>
              <button type="button" className="ec-btn ec-btn-ghost" style={{ padding: "6px 10px", color: TOKENS.danger }} disabled={ocupado !== null} onClick={() => borrar(c)}><Trash2 size={14} /> Borrar</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function ProductosAdmin({ products, refreshProducts }) {
  const [form, setForm] = useState({ nombre: "", precio_minorista: "", precio_mayorista: "", precio_granel: "", precio_comercios: "", es_regalo: false, sku: "" });
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [editId, setEditId] = useState(null);
  const [editVals, setEditVals] = useState({});
  const [filtro, setFiltro] = useState("");
  const [uploading, setUploading] = useState(false);
  const [camposElegidos, setCamposElegidos] = useState({ minorista: true, mayorista: true, granel: true, comercios: true });

  const agregar = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError("");
    if (!form.nombre.trim()) return;
    try { await db.addProduct(form); setForm({ nombre: "", precio_minorista: "", precio_mayorista: "", precio_granel: "", precio_comercios: "", es_regalo: false, sku: "" }); refreshProducts(); }
    catch (err) { setError("No se pudo guardar: " + err.message); }
  };
  const startEdit = (p) => { setEditId(p.id); setEditVals({ ...p }); };
  const saveEdit = async () => { try { await db.updateProduct(editId, editVals); setEditId(null); refreshProducts(); } catch (err) { setError(err.message); } };
  const eliminar = async (id) => {
    const p = products.find((x) => x.id === id);
    if (!confirm(`¿Borrar el producto "${p ? p.nombre : ""}" del catálogo? Los vendedores dejan de poder cargarlo. Esto no se puede deshacer.`)) return;
    try { await db.deleteProduct(id); refreshProducts(); } catch (err) { setError(err.message); }
  };

  const manejarArchivo = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setError(""); setOk(""); setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const { solapa, filas: parseadas, columnas } = parseCatalogWorkbook(wb);
      const campos = Object.keys(camposElegidos).filter((k) => camposElegidos[k]);
      if (parseadas.length === 0) {
        setError(`No encontré filas con nombre de producto en la solapa "${solapa}". Revisá que tenga una columna Nombre (o "Nombre producto"/"Producto").`);
      } else if (campos.length === 0) {
        setError("Elegí al menos un precio para actualizar.");
      } else if (campos.some((c) => !columnas.includes(c))) {
        setError(`El archivo no tiene la columna de: ${campos.filter((c) => !columnas.includes(c)).join(", ")}. Destildala o revisá el archivo.`);
      } else {
        const res = await db.bulkUpsertProducts(parseadas, products, campos);
        const msg = `Leí la solapa "${solapa}": actualicé ${res.guardados} producto(s).` + ((res.noEncontrados || []).length ? ` No se encontró ese SKU en la app (no se crean): ${res.noEncontrados.length}.` : "")
          + ((res.sinPrecio || []).length ? ` Sin precio en el Excel (no se tocaron): ${res.sinPrecio.length}.` : "")
          + ((res.duplicados || []).length ? ` SKU repetidos en el Excel: ${[...new Set(res.duplicados)].slice(0, 10).join(", ")}.` : "");
        setOk(msg);
        refreshProducts();
      }
    } catch (err) { setError("No se pudo leer el archivo: " + err.message); }
    setUploading(false);
    e.target.value = "";
  };

  const completarSkus = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setError(""); setOk(""); setUploading(true);
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const { filas: parseadas, columnas } = parseCatalogWorkbook(wb);
      if (!parseadas.some((f) => f.sku)) setError("El archivo no tiene una columna SKU con datos.");
      else {
        const res = await db.assignSkusDesdeExcel(parseadas, products);
        setOk(`Completé el SKU de ${res.asignados} producto(s). Siguen sin SKU: ${res.sinSku.length}` + (res.sinSku.length ? ` (${res.sinSku.slice(0, 8).join(", ")}${res.sinSku.length > 8 ? "…" : ""})` : "") + ".");
        refreshProducts();
      }
    } catch (err) { setError("No se pudo leer el archivo: " + err.message); }
    setUploading(false);
    e.target.value = "";
  };

  const filtrados = useMemo(() => {
    const q = filtro.trim().toLowerCase();
    const base = q ? products.filter((p) => p.nombre.toLowerCase().includes(q)) : products;
    return base.slice(0, 100);
  }, [filtro, products]);

  return (
    <>
      <div className="ec-card">
        <h3><Upload size={16} /> Carga masiva desde Excel</h3>
        <div className="ec-sub" style={{ marginBottom: 12 }}>
          Detecta sola la solapa "Precios" (si existe) y la fila de encabezados, aunque no sea la primera.
          Reconoce columnas Nombre / "Nombre producto" / Producto, y Minorista, Mayorista, Comercios,
          Granel o "Granel/Industrias". Si el nombre ya existe (sin importar mayúsculas/minúsculas),
          actualiza sus precios; si es nuevo, lo agrega. Ideal para subir tu archivo de precios tal cual.
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Qué precios actualizar</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {[["minorista", "Minorista"], ["mayorista", "Mayorista"], ["granel", "Granel"], ["comercios", "Comercios"]].map(([k, l]) => (
              <label key={k} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 14, cursor: "pointer" }}>
                <input type="checkbox" checked={camposElegidos[k]} onChange={(e) => setCamposElegidos({ ...camposElegidos, [k]: e.target.checked })} /> {l}
              </label>
            ))}
          </div>
          <div className="ec-sub" style={{ marginTop: 6 }}>Si destildás alguno, ese precio no se toca. La carga masiva solo actualiza productos que ya existen (busca solo por SKU); no crea productos nuevos. </div>
        </div>
        <label className="ec-btn ec-btn-primary" style={{ cursor: "pointer" }}>
          <Upload size={15} /> {uploading ? "Cargando..." : "Elegir archivo Excel"}
          <input type="file" accept=".xlsx,.xls" onChange={manejarArchivo} style={{ display: "none" }} disabled={uploading} />
        </label>
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px dashed " + TOKENS.border }}>
          <div className="ec-sub" style={{ marginBottom: 8 }}>Una sola vez: completa el SKU de los productos de la app que todavía no lo tienen. Usa el nombre solo para saber a qué producto le toca cada SKU.</div>
          <label className="ec-btn ec-btn-ghost" style={{ cursor: "pointer" }}>
            <Upload size={15} /> {uploading ? "Cargando..." : "Completar SKU desde Excel"}
            <input type="file" accept=".xlsx,.xls" onChange={completarSkus} style={{ display: "none" }} disabled={uploading} />
          </label>
        </div>
        {error && <div className="ec-error">{error}</div>}
        {ok && <div className="ec-ok">{ok}</div>}
      </div>

      <div className="ec-card">
        <h3><Boxes size={16} /> Catálogo de productos ({products.length})</h3>
        <div className="ec-sub" style={{ marginBottom: 12 }}>
          Importante: el nombre tiene que quedar escrito EXACTAMENTE como figura en la planilla de cada vendedor (solapa "Datos - Activos"), porque así es como se va a guardar en la columna Producto.
        </div>
        <div onKeyDown={(e) => { if (e.key === "Enter") agregar(e); }} style={{ marginBottom: 16 }}>
          <div className="ec-field"><label>Nombre del producto</label><input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></div>
          <div className="ec-field"><label>SKU</label><input value={form.sku || ""} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="Ej: P1MIX000882" /></div>
          <div className="ec-row2">
            <div className="ec-field"><label>Precio Minorista</label><input type="number" value={form.precio_minorista} onChange={(e) => setForm({ ...form, precio_minorista: e.target.value })} /></div>
            <div className="ec-field"><label>Precio Mayorista</label><input type="number" value={form.precio_mayorista} onChange={(e) => setForm({ ...form, precio_mayorista: e.target.value })} /></div>
          </div>
          <div className="ec-row2">
            <div className="ec-field"><label>Precio Granel</label><input type="number" value={form.precio_granel} onChange={(e) => setForm({ ...form, precio_granel: e.target.value })} /></div>
            <div className="ec-field"><label>Precio Comercios</label><input type="number" value={form.precio_comercios} onChange={(e) => setForm({ ...form, precio_comercios: e.target.value })} /></div>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, marginBottom: 12, cursor: "pointer" }}>
            <input type="checkbox" checked={!!form.es_regalo} onChange={(e) => setForm({ ...form, es_regalo: e.target.checked })} />
            Regalo por compra (precio $0: se ofrece en todas las categorías)
          </label>
          <button className="ec-btn ec-btn-primary" type="button" onClick={agregar}><Plus size={15} /> Agregar producto</button>
        </div>

        <div className="ec-field" style={{ maxWidth: 320 }}>
          <label>Buscar en el catálogo</label>
          <input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Escribí para filtrar por nombre..." />
        </div>

        <div style={{ overflowX: "auto" }}>
        <table className="ec-table">
          <thead><tr><th>Producto</th><th>Minorista</th><th>Mayorista</th><th>Granel</th><th>Comercios</th><th></th></tr></thead>
          <tbody>
            {filtrados.map((p) => editId === p.id ? (
              <tr key={p.id}>
                <td><input value={editVals.nombre} onChange={(e) => setEditVals({ ...editVals, nombre: e.target.value })} /></td>
                <td><input type="number" style={{ width: 90 }} value={editVals.precio_minorista} onChange={(e) => setEditVals({ ...editVals, precio_minorista: Number(e.target.value) })} /></td>
                <td><input type="number" style={{ width: 90 }} value={editVals.precio_mayorista} onChange={(e) => setEditVals({ ...editVals, precio_mayorista: Number(e.target.value) })} /></td>
                <td><input type="number" style={{ width: 90 }} value={editVals.precio_granel} onChange={(e) => setEditVals({ ...editVals, precio_granel: Number(e.target.value) })} /></td>
                <td><input type="number" style={{ width: 90 }} value={editVals.precio_comercios} onChange={(e) => setEditVals({ ...editVals, precio_comercios: Number(e.target.value) })} /></td>
                <td className="ec-row-actions">
                  <button className="ec-btn ec-btn-primary" style={{ padding: "6px 9px" }} onClick={saveEdit}><Check size={13} /></button>
                  <button className="ec-btn ec-btn-ghost" style={{ padding: "6px 9px" }} onClick={() => setEditId(null)}><X size={13} /></button>
                </td>
              </tr>
            ) : (
              <tr key={p.id}>
                <td>{p.nombre}{p.es_regalo && <span className="ec-badge ec-badge-pend" style={{ marginLeft: 6 }}>REGALO</span>}{p.sku && <div style={{ fontSize: 11, color: TOKENS.textSoft }}>{p.sku}</div>}</td><td>{fmtMoney(p.precio_minorista)}</td><td>{fmtMoney(p.precio_mayorista)}</td><td>{fmtMoney(p.precio_granel)}</td><td>{fmtMoney(p.precio_comercios)}</td>
                <td className="ec-row-actions">
                  <button className="ec-btn ec-btn-ghost" style={{ padding: "6px 9px" }} onClick={() => startEdit(p)}>Editar</button>
                  <button className="ec-btn ec-btn-ghost" style={{ padding: "6px 9px", color: TOKENS.danger }} onClick={() => eliminar(p.id)}>Borrar</button>
                </td>
              </tr>
            ))}
            {products.length === 0 && <tr><td colSpan={6} className="ec-empty">Todavía no hay productos cargados.</td></tr>}
          </tbody>
        </table>
        {products.length > 100 && (
          <div className="ec-sub" style={{ marginTop: 8 }}>
            Mostrando {filtrados.length} de {products.length} productos — usá el buscador para encontrar uno puntual.
          </div>
        )}
        </div>
      </div>
    </>
  );
}
function ObjetivosAdmin({ vendors }) {
  const [mes, setMes] = useState(currentMonthKey());
  const [objetivos, setObjetivos] = useState(null);
  const [valores, setValores] = useState({});
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [uploading, setUploading] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const rows = await db.fetchObjetivos(mes);
      setObjetivos(rows);
      const v = {};
      rows.forEach((r) => (v[r.vendor_id] = r.objetivo));
      setValores(v);
    } catch (e) { setError(e.message); }
  }, [mes]);
  useEffect(() => { cargar(); }, [cargar]);

  const guardarUno = async (vendorId) => {
    setError(""); setOk("");
    try { await db.upsertObjetivo(vendorId, mes, Number(valores[vendorId]) || 0); setOk("Guardado."); cargar(); }
    catch (e) { setError(e.message); }
  };

  const manejarArchivo = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setError(""); setOk(""); setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { defval: "" });
      const parseadas = rows.map((r) => ({
        vendorNombre: r.Vendedor ?? r.vendedor ?? "",
        mes: String(r.Mes ?? r.mes ?? "").trim(),
        objetivo: r.Objetivo ?? r.objetivo ?? 0,
      })).filter((r) => r.vendorNombre && r.mes);
      if (parseadas.length === 0) {
        setError("El archivo no tiene filas con columnas Vendedor, Mes y Objetivo.");
      } else {
        const res = await db.bulkUpsertObjetivos(parseadas, vendors);
        setOk(`Se guardaron ${res.guardados} objetivo(s).` + (res.noEncontrados.length ? ` No se encontró vendedor para: ${res.noEncontrados.join(", ")}.` : ""));
        cargar();
      }
    } catch (err) { setError("No se pudo leer el archivo: " + err.message); }
    setUploading(false);
    e.target.value = "";
  };

  return (
    <>
      <div className="ec-card">
        <h3><Upload size={16} /> Carga masiva desde Excel</h3>
        <div className="ec-sub" style={{ marginBottom: 12 }}>El archivo tiene que tener las columnas <b>Vendedor</b>, <b>Mes</b> (formato AAAA-MM, ej 2026-09) y <b>Objetivo</b>.</div>
        <label className="ec-btn ec-btn-primary" style={{ cursor: "pointer" }}>
          <Upload size={15} /> {uploading ? "Cargando..." : "Elegir archivo Excel"}
          <input type="file" accept=".xlsx,.xls" onChange={manejarArchivo} style={{ display: "none" }} disabled={uploading} />
        </label>
        {error && <div className="ec-error">{error}</div>}
        {ok && <div className="ec-ok">{ok}</div>}
      </div>
      <div className="ec-card">
        <h3><Target size={16} /> Objetivos por vendedor</h3>
        <div className="ec-field" style={{ maxWidth: 200 }}><label>Mes</label><input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></div>
        {objetivos === null ? <Spinner label="Cargando..." /> : (
          <div style={{ overflowX: "auto" }}>
          <table className="ec-table">
            <thead><tr><th>Vendedor</th><th>Objetivo</th><th></th></tr></thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td>{v.nombre}</td>
                  <td><input type="number" style={{ width: 130 }} value={valores[v.id] ?? ""} onChange={(e) => setValores({ ...valores, [v.id]: e.target.value })} /></td>
                  <td><button className="ec-btn ec-btn-ghost" style={{ padding: "6px 9px" }} onClick={() => guardarUno(v.id)}>Guardar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </>
  );
}

function PedidosAdmin({ vendors }) {
  const [vendorId, setVendorId] = useState(vendors[0]?.id || "");
  const [mes, setMes] = useState(sheets.mesDeFecha(fechaHoy()));
  const [pedidos, setPedidos] = useState(null);
  const [error, setError] = useState("");
  const [ok, setOk] = useState("");
  const [preparando, setPreparando] = useState(false);
  const [despachandoSemana, setDespachandoSemana] = useState(null);
  const [formSemana, setFormSemana] = useState(null);
  const [cajasInput, setCajasInput] = useState("");
  const [notaInput, setNotaInput] = useState("");
  const [editingRow, setEditingRow] = useState(null);
  const [editVals, setEditVals] = useState({});
  const [semanaAbierta, setSemanaAbierta] = useState(null);
  const [confirmProd, setConfirmProd] = useState(null); // clave del grupo que espera confirmación
  const [enviandoProd, setEnviandoProd] = useState(null);
  const [generandoDetalle, setGenerandoDetalle] = useState(null);

  const vendor = vendors.find((v) => v.id === vendorId);
  const NOMBRES_MESES = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  const referencia = new Date(new Date().getFullYear(), NOMBRES_MESES.indexOf(mes), 1);

  const cargar = useCallback(async () => {
    if (!vendor || !vendor.sheetUrl) { setPedidos([]); return; }
    setError("");
    try { setPedidos(await sheets.fetchPedidosSheet(vendor.sheetUrl, mes)); }
    catch (e) { setError(e.message); setPedidos([]); }
  }, [vendor, mes]);
  useEffect(() => { cargar(); }, [cargar]);

  // Lo despachado se agrupa por fecha de despacho; lo que sigue sin despachar,
  // por semana del pedido (clave "P:").
  const semanas = useMemo(() => {
    if (!pedidos) return null;
    const mapa = new Map();
    pedidos.forEach((p) => {
      const { key, label } = infoSemana(p.dia, referencia);
      let gk, glabel, sort;
      if (p.despachado) {
        gk = p.fechaDespacho ? "D:" + p.fechaDespacho : key;
        glabel = p.fechaDespacho ? etiquetaDespacho(p.fechaDespacho) : label;
        sort = "0" + (p.fechaDespacho || key);
      } else {
        gk = "P:" + key;
        glabel = `${label} · Sin despachar`;
        sort = "1" + key; // los pendientes primero
      }
      if (!mapa.has(gk)) mapa.set(gk, { key: gk, label: glabel, sort, lineas: [] });
      mapa.get(gk).lineas.push(p);
    });
    return Array.from(mapa.values()).sort((a, b) => (a.sort[0] !== b.sort[0] ? b.sort[0].localeCompare(a.sort[0]) : b.sort.localeCompare(a.sort)));
  }, [pedidos, mes]);

  const prepararColumnas = async () => {
    if (!vendor || !vendor.sheetUrl) return;
    setError(""); setOk(""); setPreparando(true);
    try {
      await sheets.prepararColumnasSheet(vendor.sheetUrl, mes);
      setOk(`Listo — columnas Despachado/Faltante preparadas en ${mes} para ${vendor.nombre}.`);
      cargar();
    } catch (e) { setError("No se pudo preparar: " + e.message); }
    setPreparando(false);
  };

  const startEdit = (p) => { setEditingRow(p.fila); setEditVals({ estado: p.estado, faltante: p.faltante }); };
  const guardarFila = async (p) => {
    try {
      await sheets.updatePedidoSheet(vendor.sheetUrl, mes, p.fila, editVals);
      setEditingRow(null);
      setPedidos(await sheets.fetchPedidosSheet(vendor.sheetUrl, mes));
    } catch (e) { setError("No se pudo guardar: " + e.message); }
  };

  const despachoDe = (key) => ((pedidos && pedidos.despachos) || []).find((d) => d.semana === key && d.mes.toLowerCase() === mes.toLowerCase());

  // Líneas que todavía no se enviaron a producción (sin estado o PENDIENTE).
  const lineasPendientes = (sem) => sem.lineas.filter((l) => !l.estado || l.estado === "PENDIENTE");

  // Genera el PDF de detalle del grupo (con el cálculo de bolsas para armar los pedidos).
  // Si falta el gramaje de algún producto, no calcula nada y avisa cuál es.
  const generarDetalle = async (sem, modo = "descargar") => {
    setError(""); setOk(""); setGenerandoDetalle(sem.key + modo);
    try {
      const lineas = sem.lineas.filter((l) => String(l.producto || "").trim());
      const b = calcularBolsas(lineas);
      if (b.sinGramaje.length) {
        setError("No puedo calcular las bolsas porque falta el gramaje de: " + b.sinGramaje.join(", ") + ". Avisame cuánto pesa cada uno y lo cargo.");
      } else {
        await descargarDetallePedido({ vendorNombre: vendor.nombre, fecha: hoyAR(), lineas, bolsasTexto: textoBolsas(b) }, modo);
        const partes = [`${modo === "imprimir" ? "Detalle listo para imprimir" : "Detalle descargado"}. Bolsas: ${textoBolsas(b)}.`];
        partes.push(b.sinBolsa.length ? "Sin bolsa: " + b.sinBolsa.map((c) => c.cliente).join(", ") + "." : "Todos los clientes minoristas llevan bolsa.");
        if (b.variasBolsas.length) partes.push("Más de una bolsa: " + b.variasBolsas.map((c) => `${c.cliente} (${textoBolsas(c)})`).join(", ") + ".");
        if (b.fuera.length) partes.push("Fuera de bolsa: " + b.fuera.map((f) => `${f.producto} (${f.cliente})`).join(", ") + ".");
        setOk(partes.join("\n"));
      }
    } catch (e) { setError("No se pudo generar el detalle: " + e.message); }
    setGenerandoDetalle(null);
  };

  // Pasa las líneas pendientes del grupo a EN PROCESO y las copia a la planilla general.
  const enviarAProduccion = async (sem) => {
    setError(""); setOk(""); setEnviandoProd(sem.key);
    try {
      const pend = lineasPendientes(sem);
      const r = await sheets.enviarAProduccionSheet(vendor.sheetUrl, {
        mes, vendedor: vendor.nombre,
        lineas: pend.map((l) => ({ fila: l.fila, cliente: l.cliente, producto: l.producto })),
      });
      setConfirmProd(null);
      setPedidos(await sheets.fetchPedidosSheet(vendor.sheetUrl, mes));
      setOk(`Enviado a producción: ${r.enviadas} línea(s) pasaron a En proceso y se copiaron a la planilla general (desde la fila ${r.filaGeneral}).` + (r.saltadas ? ` ${r.saltadas} no se enviaron porque ya no estaban pendientes.` : ""));
    } catch (e) {
      setError("No se pudo enviar a producción: " + e.message);
      setPedidos(await sheets.fetchPedidosSheet(vendor.sheetUrl, mes).catch(() => pedidos));
    }
    setEnviandoProd(null);
  };

  const abrirDespacho = (semana) => {
    const d = despachoDe(semana.key);
    setCajasInput(d && d.cajas ? String(d.cajas) : "");
    setNotaInput(d ? d.nota : "");
    setFormSemana(semana.key);
  };

  // Guarda cajas y nota de la semana y, si corresponde, marca todas las
  // líneas como DESPACHADO. Los datos se guardan primero, así el aviso que
  // sale unos minutos después ya los incluye.
  const confirmarDespacho = async (semana, despachar) => {
    setError(""); setOk(""); setDespachandoSemana(semana.key);
    try {
      // Lo pendiente se despacha hoy: se marcan primero las líneas (la planilla les
      // pone la fecha de hoy) y después se guardan las cajas y la nota de ese despacho.
      const esPendiente = semana.key.indexOf("P:") === 0;
      if (despachar) {
        const pendientes = semana.lineas.filter((l) => l.estado !== "DESPACHADO");
        for (const linea of pendientes) {
          await sheets.updatePedidoSheet(vendor.sheetUrl, mes, linea.fila, { estado: "DESPACHADO" });
        }
      }
      await sheets.guardarDespachoSheet(vendor.sheetUrl, {
        mes, semana: esPendiente ? "D:" + hoyAR() : semana.key, cajas: cajasInput === "" ? "" : Number(cajasInput), nota: notaInput.trim(),
      });
      setPedidos(await sheets.fetchPedidosSheet(vendor.sheetUrl, mes));
      setFormSemana(null);
      setOk(despachar ? "Despachado. Al vendedor le llega el aviso en unos minutos." : "Datos del despacho guardados.");
    } catch (e) { setError("No se pudo guardar el despacho: " + e.message); }
    setDespachandoSemana(null);
  };

  return (
    <div className="ec-card">
      <h3><ListChecks size={16} /> Pedidos por vendedor</h3>
      <div className="ec-row2">
        <div className="ec-field"><label>Vendedor</label>
          <select value={vendorId} onChange={(e) => setVendorId(e.target.value)}>{vendors.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}</select>
        </div>
        <div className="ec-field"><label>Mes</label>
          <select value={mes} onChange={(e) => setMes(e.target.value)}>
            {NOMBRES_MESES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      </div>
      <div className="ec-row-actions" style={{ marginBottom: 10, flexWrap: "wrap" }}>
        <button className="ec-btn ec-btn-ghost" disabled={preparando || !vendor?.sheetUrl} onClick={prepararColumnas}>
          {preparando ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={15} />} Preparar columnas de esta solapa
        </button>
      </div>
      {vendor && !vendor.sheetUrl && <div className="ec-error">Este vendedor todavía no tiene planilla vinculada.</div>}
      {error && <div className="ec-error">{error}</div>}
      {ok && <div className="ec-ok" style={{ whiteSpace: "pre-line" }}>{ok}</div>}
      {semanas === null ? <Spinner label="Cargando..." /> : semanas.length === 0 ? (
        <div className="ec-empty">No hay pedidos cargados en {mes} para este vendedor.</div>
      ) : (
        semanas.map((sem) => {
          const total = sem.lineas.reduce((acc, l) => acc + Number(l.total || 0), 0);
          const estado = estadoAgregado(sem.lineas);
          const abierta = semanaAbierta === sem.key;
          return (
            <div className="ec-pedido-row" key={sem.key}>
              <div className="ec-pedido-top" style={{ cursor: "pointer" }} onClick={() => setSemanaAbierta(abierta ? null : sem.key)}>
                <div>
                  <div className="ec-pedido-cliente">{sem.label}</div>
                  <div className="ec-pedido-meta" style={{ fontSize: 17, fontWeight: 700, color: TOKENS.text, marginTop: 2 }}>{sem.lineas.length} línea(s) · {fmtMoney(total)}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span className={`ec-badge ${claseBadgeEstado(estado)}`}>{etiquetaEstado(estado)}</span>
                  <ChevronRight size={16} style={{ transform: abierta ? "rotate(90deg)" : "none", transition: "transform 0.15s" }} />
                </div>
              </div>
              <ResumenDespacho faltantes={sem.key.indexOf("D:") === 0 ? faltantesDeDespacho(pedidos, sem.key.slice(2)) : faltantesDe(sem.lineas)} despacho={despachoDe(sem.key)} />
              {sem.key.indexOf("P:") === 0 && lineasPendientes(sem).length > 0 && (
                confirmProd === sem.key ? (
                  <div className="ec-note" style={{ marginTop: 10 }}>
                    <div>Se pasan <b>{lineasPendientes(sem).length} línea(s)</b> a <b>En proceso</b> y se copian a la planilla general. Después el vendedor ya no puede modificarlas.</div>
                    <div className="ec-row-actions" style={{ marginTop: 8 }}>
                      <button className="ec-btn ec-btn-primary" disabled={enviandoProd === sem.key} onClick={() => enviarAProduccion(sem)}>
                        {enviandoProd === sem.key ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={15} />} Confirmar envío
                      </button>
                      <button className="ec-btn ec-btn-ghost" disabled={enviandoProd === sem.key} onClick={() => setConfirmProd(null)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <button className="ec-btn ec-btn-primary" style={{ marginTop: 10, marginRight: 12 }} onClick={() => setConfirmProd(sem.key)}>
                    <Check size={15} /> Enviar a producción ({lineasPendientes(sem).length})
                  </button>
                )
              )}
              <button className="ec-btn ec-btn-ghost" style={{ marginTop: 10, marginRight: 12 }} disabled={!!generandoDetalle} onClick={() => generarDetalle(sem, "descargar")}>
                {generandoDetalle === sem.key + "descargar" ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <FileDown size={15} />} Detalle
              </button>
              <button className="ec-btn ec-btn-ghost" style={{ marginTop: 10, marginRight: 12 }} disabled={!!generandoDetalle} onClick={() => generarDetalle(sem, "imprimir")}>
                {generandoDetalle === sem.key + "imprimir" ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Printer size={15} />} Imprimir
              </button>
              {formSemana === sem.key ? (
                <div style={{ marginTop: 10 }}>
                  <div className="ec-row2">
                    <div className="ec-field"><label>Cajas</label><input type="number" min="0" value={cajasInput} onChange={(e) => setCajasInput(e.target.value)} placeholder="0" /></div>
                    <div className="ec-field"><label>Nota (opcional)</label><input value={notaInput} onChange={(e) => setNotaInput(e.target.value)} /></div>
                  </div>
                  <div className="ec-row-actions">
                    <button className="ec-btn ec-btn-primary" disabled={despachandoSemana === sem.key} onClick={() => confirmarDespacho(sem, estado !== "DESPACHADO")}>
                      {despachandoSemana === sem.key ? <Loader2 size={15} style={{ animation: "spin 0.9s linear infinite" }} /> : <Check size={15} />} {estado !== "DESPACHADO" ? "Confirmar despacho" : "Guardar datos"}
                    </button>
                    <button className="ec-btn ec-btn-ghost" onClick={() => setFormSemana(null)}>Cancelar</button>
                  </div>
                </div>
              ) : (
                <button className={estado !== "DESPACHADO" ? "ec-btn ec-btn-primary" : "ec-btn ec-btn-ghost"} style={{ marginTop: 10 }} onClick={() => abrirDespacho(sem)}>
                  {estado !== "DESPACHADO" ? <><Check size={15} /> Despachar lo pendiente</> : "Editar cajas y nota"}
                </button>
              )}
              {abierta && (
                <div style={{ marginTop: 10, borderTop: `1px solid ${TOKENS.border}`, paddingTop: 8 }}>
                  {sem.lineas.map((p) => (
                    <div key={p.fila} style={{ marginBottom: 10 }}>
                      <div className="ec-pedido-top">
                        <div><div className="ec-pedido-cliente">{p.cliente}</div><div className="ec-pedido-meta">{p.producto} · {p.unidades} u. · {p.categoria} · Día {p.dia} · {fmtMoney(p.total)}</div></div>
                        {editingRow !== p.fila && <span className={`ec-badge ${claseBadgeEstado(p.estado)}`}>{etiquetaEstado(p.estado)}</span>}
                      </div>
                      {editingRow === p.fila ? (
                        <div style={{ marginTop: 10 }}>
                          <div className="ec-field"><label>Estado</label>
                            <select className="ec-select-inline" value={editVals.estado} onChange={(e) => setEditVals({ ...editVals, estado: e.target.value })}>
                              <option value="PENDIENTE">Pendiente</option>
                              <option value="EN PROCESO">En proceso</option>
                              <option value="DESPACHADO">Despachado</option>
                            </select>
                          </div>
                          <div className="ec-field"><label>¿Faltante?</label>
                            <select className="ec-select-inline" value={editVals.faltante ? "si" : "no"} onChange={(e) => setEditVals({ ...editVals, faltante: e.target.value === "si" })}>
                              <option value="no">No</option><option value="si">Sí</option>
                            </select>
                          </div>
                          <div className="ec-row-actions">
                            <button className="ec-btn ec-btn-primary" onClick={() => guardarFila(p)}>Guardar</button>
                            <button className="ec-btn ec-btn-ghost" onClick={() => setEditingRow(null)}>Cancelar</button>
                          </div>
                        </div>
                      ) : (
                        <>
                          {unidadesFalt(p) > 0 && <div className="ec-note warn"><AlertTriangle size={12} style={{ marginRight: 5, verticalAlign: -2 }} />Faltan {unidadesFalt(p)} de {p.unidades} u.: {p.producto}</div>}
                          <button className="ec-btn ec-btn-ghost" style={{ marginTop: 8, padding: "6px 10px" }} onClick={() => startEdit(p)}>Editar estado <ChevronRight size={13} /></button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
// ---------------- ROOT ----------------

function AppInner() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [vendors, setVendors] = useState([]);
  const [products, setProducts] = useState([]);
  // La sesión del vendedor queda guardada en el celular hasta que toque
  // "Salir". La del administrador no se guarda.
  const [session, setSession] = useState(() => {
    try {
      const guardado = localStorage.getItem("ec_vendor_id");
      return guardado ? { role: "vendor", vendorId: guardado } : null;
    } catch (e) { return null; }
  });
  const loginVendedor = (vendorId) => {
    try { localStorage.setItem("ec_vendor_id", vendorId); } catch (e) {}
    setSession({ role: "vendor", vendorId });
  };
  const cerrarSesion = () => {
    try { localStorage.removeItem("ec_vendor_id"); } catch (e) {}
    setSession(null);
  };

  const refreshVendors = useCallback(async () => setVendors(await db.fetchVendors()), []);
  const refreshProducts = useCallback(async () => setProducts(await db.fetchProducts()), []);

  useEffect(() => {
    (async () => {
      try {
        const [v, p] = await Promise.all([db.fetchVendors(), db.fetchProducts()]);
        setVendors(v); setProducts(p);
      } catch (e) {
        setLoadError("No se pudo conectar con la base de datos. Revisá VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY. Detalle: " + e.message);
      }
      setLoading(false);
    })();
  }, []);

  const activeVendor = session?.role === "vendor" ? vendors.find((v) => v.id === session.vendorId) : null;

  return (
    <>
      <GlobalStyle />
      {loading ? (
        <div className="ec-shell"><Spinner label="Cargando la aplicación..." /></div>
      ) : loadError ? (
        <div className="ec-shell"><div className="ec-content"><div className="ec-card">
          <h3 style={{ color: TOKENS.danger }}><AlertTriangle size={16} /> Error de conexión</h3>
          <div style={{ fontSize: 13, color: TOKENS.textSoft }}>{loadError}</div>
        </div></div></div>
      ) : session === null ? (
        <LoginScreen vendors={vendors} onVendorLogin={loginVendedor} onAdminLogin={() => setSession({ role: "admin" })} onPedidosLogin={() => setSession({ role: "admin", soloPedidos: true })} />
      ) : session.role === "admin" ? (
        <AdminApp vendors={vendors} products={products} onLogout={cerrarSesion} refreshVendors={refreshVendors} refreshProducts={refreshProducts} soloPedidos={!!session.soloPedidos} />
      ) : activeVendor ? (
        <VendorApp vendor={activeVendor} products={products} onLogout={cerrarSesion} />
      ) : (
        <div className="ec-shell"><div className="ec-empty">
          Tu usuario ya no existe. Contactá al administrador.
          <div style={{ marginTop: 12 }}><button className="ec-btn ec-btn-ghost" onClick={cerrarSesion}>Volver al inicio</button></div>
        </div></div>
      )}
    </>
  );
}

// Mantiene la app al día. Cuando hay una versión nueva:
//  - si no hay nada a medias (pedido en carga o edición), se actualiza sola al volver a abrirla;
//  - si hay algo a medias, muestra un cartel para actualizar cuando el vendedor quiera.
// Si no toca el cartel, la versión nueva se aplica igual la próxima vez que abra la app de cero.
function useActualizacionAutomatica() {
  const [hayNueva, setHayNueva] = useState(false);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let nueva = false;
    const aplicarSiLibre = () => {
      if (nueva && !window.__ecOcupado) window.location.reload();
    };
    const alCambiarControlador = () => {
      if (!navigator.serviceWorker.controller || nueva) return;
      nueva = true;
      setHayNueva(true);
      if (document.visibilityState === "hidden") aplicarSiLibre();
    };
    navigator.serviceWorker.addEventListener("controllerchange", alCambiarControlador);
    const alVolver = () => {
      if (document.visibilityState !== "visible") return;
      aplicarSiLibre();
      navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
    };
    alVolver();
    document.addEventListener("visibilitychange", alVolver);
    const intervalo = setInterval(() => {
      if (document.visibilityState === "visible") navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
    }, 30 * 60 * 1000);
    return () => {
      navigator.serviceWorker.removeEventListener("controllerchange", alCambiarControlador);
      document.removeEventListener("visibilitychange", alVolver);
      clearInterval(intervalo);
    };
  }, []);
  return hayNueva;
}

function CartelActualizacion() {
  return (
    <div style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 9999, background: TOKENS.primary || "#003C69", color: "#fff", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, fontSize: 14, boxShadow: "0 2px 8px rgba(0,0,0,0.2)" }}>
      <span>Hay una versión nueva de la app</span>
      <button onClick={() => window.location.reload()} style={{ background: "#fff", color: TOKENS.primary || "#003C69", border: "none", borderRadius: 8, padding: "6px 12px", fontWeight: 600, cursor: "pointer" }}>Actualizar</button>
    </div>
  );
}

export default function App() {
  const hayNueva = useActualizacionAutomatica();
  return (<ErrorBoundary>{hayNueva && <CartelActualizacion />}<AppInner /></ErrorBoundary>);
}
