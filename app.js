// Carga del .env en la primera línea del primer módulo: varios archivos leen
// process.env al evaluarse (ej. el cliente de Twilio en services/telemedicina.js)
// y no debe depender del orden de imports que Database.js se cargue antes.
import 'dotenv/config';
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import path from "path";
import { fileURLToPath } from "url";
import productoRoute from "./view/productoRoutes.js";
import tituloRoutes from "./view/tituloRoutes.js";
import textosRoutes from "./view/textosRoutes.js";
import categoriaRoutes from "./view/categoriaRoutes.js";
import publicacionesRoutes from "./view/publicacionesRoutes.js";
// Grupo sin uso (2026-10-23): el formulario publico de contacto envia por
// /correo/contacto. Nadie consume /contacto; se deja de montar. El controller
// queda en el repo por si se necesita reactivar.
// import contactoRouter from "./view/contactoRoutes.js";
import mercadoPagoRouter from "./view/mercadoPagoRoutes.js";
import pedidosRoutes from "./view/pedidosRoutes.js";
import cuponesRoutes from "./view/cuponesRoutes.js";
import correosRoutes from "./view/correosRoutes.js";
import cloudflareRoutes from "./view/CloudflareRoutes.js";
import subCategoriasRoutes from "./view/subCategoriaRoutes.js";
import reservaPacienteRoutes from "./view/reservaPacienteRoutes.js";
import pacienteRoutes from "./view/pacientesRoutes.js";
import fichaRoutes from "./view/fichaRoutes.js";
import carruselPortadaRoutes from "./view/carruselPortadaRoutes.js";
import subSubCategoriaRoutes from "./view/subSubCategoriaRoutes.js";
import especificacionProductoRoutes from "./view/especificacionProductoRoutes.js";
import notificacionAgendamientoRoutes from "./view/notificacionAgendamientoRoutes.js";
import profesionalesRoutes from "./view/profesionalesRoutes.js";
import DistribucionProfesionalRoutes from "./view/distribucionProfesionalRoutes.js";
import serviciosProfesionalesRoutes from "./view/serviciosProfesionalesRoutes.js";
import tarifasProfesionalRoutes from "./view/tarifasProfesionalRoutes.js";
import odontogramaRoutes from "./view/odontogramaRoutes.js";
import { ejecutarRecordatoriosAutomaticos, limpiarNotificacionesInappAntiguas } from "./services/notificacionPreviaDia.js";
import { notificacionAgendamiento } from "./services/notificacionWhatsApp.js";
import notificacionesPushRoutes from "./view/notificacionesPushRoutes.js";
import bloqueoAgendaRoutes from "./view/bloqueoAgendaRoutes.js";
import publicacionesTituloDescripcionRoutes from "./view/publicacionesTtiloDescripcionRoutes.js";
import fichaPlantillaRoutes from "./view/fichaPlantillaRoutes.js";
import fichaCategoriaRoutes from "./view/fichaCategoriaRoutes.js";
import fichaCampoRoutes from "./view/fichaCampoRoutes.js";
import examenesRoutes from "./view/examenesClinicosRoutes.js";
import recetasPacientesRoutes from "./view/recetasPacientesRoutes.js";
import datosEmpresaRoutes from "./view/datosEmpresaRoutes.js";
import archivoPacienteRoutes from "./view/archivoPacienteRoutes.js";
import persistence from "./view/mercadoPagoPersistenceRoutes.js";
import ReservaPacientes from "./model/ReservaPacientes.js";
import cotizacionPacienteRoutes from "./view/cotizacionPacienteRoutes.js";
import envioCotizacionRoutes from "./view/envioCotizacionRoutes.js";
import detalleCotizaciones from "./view/detalleCotizacionRoutes.js"
import resenasRoutes from "./view/resenasRoutes.js";
import healthMetricsRoutes from "./view/healthMetricsRoutes.js";
// Consentimientos de la reserva pública (política de privacidad, Ley 21.719): docs/firma, Fase 2
import consentimientosRoutes from "./view/consentimientosRoutes.js";
// Verificación pública de constancias y documentos (destino del QR): docs/firma, Fase 3
import verificacionRoutes from "./view/verificacionRoutes.js";
// Procedimientos del consentimiento informado (anexos creados por la clínica): docs/firma, Fase 2b
import procedimientosRoutes from "./view/procedimientosRoutes.js";
// Firma (grafía) del profesional con reverificación de Clerk: docs/firma, Fases 5 y 6
import firmaProfesionalRoutes from "./view/firmaProfesionalRoutes.js";
// Documentos con firma electrónica y aceptación del paciente con código: docs/firma, Fase 7
import documentosRoutes from "./view/documentosRoutes.js";
import { revisarVencimientos } from "./services/firma/vencimientoDocumentos.js";
import telemedicinaRoutes from "./view/telemedicinaRoutes.js";
import { exigirSesionClerk } from "./middleware/exigirSesionClerk.js";
import DataBase from "./config/Database.js";
import categoriaAtencionRoutes from "./view/categoriaAtencionRoutes.js";




const app = express();
// No anunciar el framework ni su versión en cada respuesta.
app.disable("x-powered-by");


app.set('trust proxy', 1);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));


// CORS: solo el front de ESTA instancia puede llamar al backend desde un navegador.
// CORS_ORIGENES = orígenes exactos separados por coma, p. ej.
//   https://desarrollo.agendaclinicas.cl,http://localhost:3000
// Si falta, se usa URL_PUBLICA_SITIO. Antes del 14-11 se aceptaba cualquier origen.
// Una petición sin Origin (servidor a servidor: Mercado Pago, Twilio, cron, curl) pasa
// igual: CORS lo aplica el navegador, no reemplaza la sesión (Authorization: Bearer).
// Sin cookies: la sesión nunca viaja en cookies, así que no hace falta credentials.
const origenesPermitidos = new Set(
    String(process.env.CORS_ORIGENES || process.env.URL_PUBLICA_SITIO || "")
        .split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean)
);
if (!origenesPermitidos.size) console.error("[CORS] sin CORS_ORIGENES ni URL_PUBLICA_SITIO: ningún navegador podrá llamar al backend");
const corsConfig = {
    origin: (origen, listo) => listo(null, !origen || origenesPermitidos.has(origen)),
    methods: ['GET','POST','PUT','DELETE','OPTIONS'],
    allowedHeaders: ['Content-Type','Authorization']
};

app.use(cors(corsConfig));
app.get("/", (req, res) => { res.send("Hola mundo"); });
app.use("/pedidos", pedidosRoutes);
app.use("/bloqueoAgenda", bloqueoAgendaRoutes);
app.use("/odontograma", exigirSesionClerk, odontogramaRoutes);
app.use("/profesionales", profesionalesRoutes);
app.use("/distribucionProfesional", exigirSesionClerk, DistribucionProfesionalRoutes);
app.use("/resenas", resenasRoutes);
app.use("/serviciosProfesionales", exigirSesionClerk, serviciosProfesionalesRoutes);
app.use("/tarifasProfesional", tarifasProfesionalRoutes);
app.use("/especificacionProducto", exigirSesionClerk, especificacionProductoRoutes);
app.use("/subsubcategorias", exigirSesionClerk, subSubCategoriaRoutes);
app.use("/carruselPortada", carruselPortadaRoutes);
app.use("/pacientes", exigirSesionClerk, pacienteRoutes);
app.use('/ficha', exigirSesionClerk, fichaRoutes);
app.use("/reservaPacientes", reservaPacienteRoutes);
app.use("/cloudflare", exigirSesionClerk, cloudflareRoutes);
app.use("/correo", correosRoutes);
app.use("/cupon", exigirSesionClerk, cuponesRoutes);
app.use("/pagosMercadoPago", mercadoPagoRouter);
app.use("/producto", productoRoute);
app.use("/titulo", tituloRoutes);
app.use("/textos", exigirSesionClerk, textosRoutes);
app.use("/categorias", exigirSesionClerk, categoriaRoutes);
app.use("/subcategorias", exigirSesionClerk, subCategoriasRoutes);
app.use("/publicaciones", publicacionesRoutes);
app.use("/publicacionesTituloDetalle", publicacionesTituloDescripcionRoutes);
app.use('/notificacion', notificacionAgendamientoRoutes);
app.use('/fichaplantilla', exigirSesionClerk, fichaPlantillaRoutes);
app.use('/fichaCategoria', exigirSesionClerk, fichaCategoriaRoutes);
app.use('/fichaCampo', exigirSesionClerk, fichaCampoRoutes);
app.use("/examenes", exigirSesionClerk, examenesRoutes);
app.use("/recetas", exigirSesionClerk, recetasPacientesRoutes);

app.use("/datosempresa", datosEmpresaRoutes);
app.use("/archivoPaciente", exigirSesionClerk, archivoPacienteRoutes);

app.use("/persistence", persistence);
app.use("/cotizacionPaciente", exigirSesionClerk, cotizacionPacienteRoutes);
app.use("/detalleCotizacion", exigirSesionClerk, detalleCotizaciones);
app.use("/envioCotizacionCorreo", exigirSesionClerk, envioCotizacionRoutes);
app.use("/notificaciones", exigirSesionClerk, notificacionesPushRoutes);
app.use("/telemedicina", telemedicinaRoutes);
app.use("/categoriasAtencion", categoriaAtencionRoutes)


app.use("/health-metrics", healthMetricsRoutes);
// Consentimientos: seleccionarVigentes y registrarAceptacion son públicas (con límite de tasa);
// el resto exige sesión dentro del router.
app.use("/consentimientos", consentimientosRoutes);
// Pública con límite de tasa: solo informa existencia, clínica, fecha y estado (nunca el paciente)
app.use("/verificacion", verificacionRoutes);
// Sesión obligatoria dentro del router; crear, versionar y retirar solo administradores
app.use("/procedimientos", procedimientosRoutes);
// Sesión obligatoria dentro del router; registrar y revocar piden reverificación reciente
app.use("/firmaProfesional", firmaProfesionalRoutes);
// Sesión obligatoria dentro del router; firmar y anular piden reverificación reciente
app.use("/documentos", documentosRoutes);


app.get('/recordatorios/ejecutar', async (req, res) => {
    try {
        const apiKey = req.headers['x-api-key'];
        if (!process.env.TEST_API_KEY || apiKey !== process.env.TEST_API_KEY) {
            return res.status(401).json({ ok: false, error: "No autorizado" });
        }

        const resultado = await ejecutarRecordatoriosAutomaticos();
        res.json({ ok: true, ...resultado });
    } catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});

// Endpoint de prueba para WhatsApp (protegido con TEST_API_KEY)
app.post('/test-whatsapp', async (req, res) => {
    try {
        const apiKey = req.headers['x-api-key'];
        if (!process.env.TEST_API_KEY || apiKey !== process.env.TEST_API_KEY) {
            return res.status(401).json({ ok: false, error: "No autorizado" });
        }

        const { telefono, nombre, apellido, clinica, fecha, hora, id_reserva } = req.body;

        if (!telefono || !nombre || !fecha || !hora) {
            return res.status(400).json({
                ok: false,
                error: "Faltan campos: telefono, nombre, fecha, hora"
            });
        }

        const enviado = await notificacionAgendamiento({ telefono, nombre, apellido, clinica, fecha, hora, id_reserva });

        if (enviado) {
            res.json({ ok: true, message: "Mensaje WhatsApp enviado correctamente" });
        } else {
            res.status(500).json({ ok: false, error: "No se pudo enviar el mensaje. Revisa los logs." });
        }
    } catch (error) {
        res.status(500).json({ ok: false, error: error.message });
    }
});

// Errores no capturados por los controladores (JSON mal formado, cuerpo demasiado grande,
// excepciones): siempre JSON y sin traza. Sin esto, Express responde una página HTML con
// la ruta interna de los archivos del servidor (el proceso no corre con NODE_ENV=production).
// eslint-disable-next-line no-unused-vars
app.use((error, req, res, next) => {
    if (res.headersSent) return;
    if (error?.type === "entity.parse.failed") return res.status(400).json({ message: "datoinvalido" });
    if (error?.type === "entity.too.large") return res.status(413).json({ message: "archivoDemasiadoGrande" });
    console.error(`[APP] ${req.method} ${req.path}:`, error?.message);
    return res.status(error?.status >= 400 && error?.status < 500 ? error.status : 500)
        .json({ message: error?.status >= 400 && error?.status < 500 ? "datoinvalido" : "serverError" });
});

// Una promesa rechazada sin capturar (p. ej. dentro de un temporizador) no debe botar el
// proceso entero: se registra y la aplicación sigue atendiendo.
process.on("unhandledRejection", (motivo) => {
    console.error("[APP] promesa rechazada sin capturar:", motivo?.message || motivo);
});

const PORT = process.env.PORT || 3000;

const servidor = app.listen(PORT, () => {
    console.log(`BACKEND CORRIENDO SIN PROBLEMAS EN --->  http://localhost:${PORT}`);

    // CRON JOB: Ejecutar recordatorios automáticos cada 5 minutos
    console.log("[CRON] Iniciando cron job de recordatorios (cada 5 minutos)...");
    setInterval(async () => {
        try {
            await ejecutarRecordatoriosAutomaticos();
        } catch (e) {
            console.error("[CRON] Error en recordatorios automáticos:", e?.message);
        }
    }, 5 * 60 * 1000); // 5 minutos en milisegundos

    const reservaPacientesClass = new ReservaPacientes();



    console.log("[CRON] Iniciando cron job de expiración de reservas pendientes (cada 2 minutos)...");
    setInterval(async () => {
        try {
            await reservaPacientesClass.expirarReservasPendientes();
        } catch (e) {
            console.error("[CRON] Error en cron job de expiración de reservas pendientes:", e?.message);
        }
    }, 60000);

    // Ejecutar una vez al iniciar el servidor
    setTimeout(async () => {
        console.log("[CRON] Ejecutando primera revisión de recordatorios...");
        try {
            await ejecutarRecordatoriosAutomaticos();
        } catch (e) {
            console.error("[CRON] Error en recordatorios automáticos:", e?.message);
        }
    }, 10000); // Esperar 10 segundos después de iniciar

    // CRON FIRMA: vencimiento de documentos por firmar (aviso a los 7 días, anulación a los 30;
    // consentimiento a las 24 h). Cada hora; la primera vuelta al minuto de arrancar.
    const vencerDocumentos = async () => {
        try {
            await revisarVencimientos();
        } catch (e) {
            console.error("[CRON] Error en vencimiento de documentos:", e?.message);
        }
    };
    setTimeout(vencerDocumentos, 60_000);
    setInterval(vencerDocumentos, 60 * 60 * 1000);

    // CRON NOTIFICACIONES: limpiar notificaciones in-app leídas/antiguas — cada 30 min.
    console.log("[CRON] Iniciando cron job de limpieza de notificaciones in-app (cada 30 minutos)...");
    setInterval(() => {
        limpiarNotificacionesInappAntiguas();
    }, 30 * 60 * 1000);
})

// Apagado ordenado. pm2 (restart, stop, --max-memory-restart) manda SIGINT y espera
// --kill-timeout antes de matar el proceso. En ese margen: no se aceptan conexiones
// nuevas, se dejan terminar las peticiones en curso (una firma que está escribiendo
// en la base y en R2) y recién entonces se cierra el pool de MySQL.
// LIMITE_APAGADO_MS debe quedar bajo el --kill-timeout de pm2 (10 000 ms).
const LIMITE_APAGADO_MS = 9000;
let apagando = false;
function apagar(senal) {
    if (apagando) return;
    apagando = true;
    console.log(`[APP] ${senal}: terminando las peticiones en curso antes de cerrar...`);
    setTimeout(() => {
        console.error(`[APP] apagado forzado: quedaban peticiones abiertas tras ${LIMITE_APAGADO_MS} ms`);
        process.exit(1);
    }, LIMITE_APAGADO_MS).unref();
    servidor.close(async () => {
        await DataBase.getInstance().cerrarConexion();
        process.exit(0);
    });
    servidor.closeIdleConnections();
}
process.on("SIGINT", () => apagar("SIGINT"));
process.on("SIGTERM", () => apagar("SIGTERM"));
