// Regla de horario de la clínica para la reserva pública: jornada 08:00–23:00 con
// grilla de 30 minutos, la misma ventana que dibuja la agenda del dashboard
// (VistaPanoramicaDiaria: horaMinima 8 / horaMaxima 23). Todas las horas se leen
// en la zona de la clínica (America/Santiago), nunca en la del visitante.
// Funciones puras: reciben `ahora` (instante) para poder probarse con reloj fijo.

export const HORA_APERTURA = 8;
export const HORA_CIERRE = 23;
export const INTERVALO_GRILLA_MIN = 30;
export const APERTURA_MIN = HORA_APERTURA * 60;
export const CIERRE_MIN = HORA_CIERRE * 60;

const ZONA_CLINICA = "America/Santiago";

// hourCycle "h23": sin él, algunas ICU entregan "24:00" en la medianoche exacta.
const FORMATO_FECHA = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_CLINICA, year: "numeric", month: "2-digit", day: "2-digit",
});
const FORMATO_HORA = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA_CLINICA, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

/** "AAAA-MM-DD" de hoy EN LA ZONA DE LA CLÍNICA (no la del equipo del visitante). */
export function hoyClinica(instante = new Date()) {
    return FORMATO_FECHA.format(instante);
}

/** Minutos desde la medianoche AHORA, en la zona de la clínica. */
export function minutosActualesClinica(instante = new Date()) {
    const [h, m] = FORMATO_HORA.format(instante).split(":").map(Number);
    return h * 60 + m;
}

/** Minutos desde la medianoche → "HH:MM". */
export function minutosAHora(minutos) {
    const h = String(Math.floor(minutos / 60)).padStart(2, "0");
    const m = String(minutos % 60).padStart(2, "0");
    return `${h}:${m}`;
}

/** "HH:MM[:SS]" → minutos desde la medianoche (los segundos se ignoran). */
export function horaAMinutos(hora) {
    const [h, m] = String(hora ?? "").split(":").map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
    return h * 60 + m;
}

/** false solo los domingos: la clínica no atiende (misma regla que el calendario público). */
export function esDiaHabil(claveFecha) {
    const [anio, mes, dia] = String(claveFecha ?? "").split("-").map(Number);
    if (!anio || !mes || !dia) return false;
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));
    // Rechaza fechas imposibles: "2026-02-30" rueda al 2 de marzo en Date.UTC.
    if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return false;
    // 0 = lunes … 6 = domingo, como diaSemanaClave del frontend.
    return (fecha.getUTCDay() + 6) % 7 !== 6;
}

/**
 * Primer inicio de la grilla aceptado para la fecha, o null si la fecha ya pasó.
 * Día futuro: apertura. HOY: el primer borde de grilla en o después del fin del
 * bloque de tratamiento en curso (bloques anclados a la apertura y de largo
 * `duracionMin`). Ej.: son las 09:00 y la atención dura 60 min → no se ofrece
 * 09:00; el primer inicio es 10:00 (09:17 → también 10:00).
 */
export function inicioMinimoDeFecha(fecha, duracionMin, ahora = new Date()) {
    const duracion = Number(duracionMin);
    if (!duracion || duracion <= 0) return null;

    const clave = String(fecha ?? "");
    // Claves civiles "AAAA-MM-DD": compararlas como texto es compararlas en el calendario.
    if (clave < hoyClinica(ahora)) return null;
    if (clave !== hoyClinica(ahora)) return APERTURA_MIN;

    const ahoraMin = minutosActualesClinica(ahora);
    if (ahoraMin < APERTURA_MIN) return APERTURA_MIN;

    const relativo = ahoraMin - APERTURA_MIN;
    const finBloqueEnCurso = APERTURA_MIN + Math.ceil((relativo + 1) / duracion) * duracion;
    return Math.ceil(finBloqueEnCurso / INTERVALO_GRILLA_MIN) * INTERVALO_GRILLA_MIN;
}

/**
 * Horas "HH:MM" de la grilla en las que un bloque de `duracionMin` cabe completo
 * dentro de la jornada. Devuelve [] para domingos, fechas pasadas, duraciones
 * inválidas o cuando la duración ya no cabe en lo que queda de la jornada.
 */
export function horariosDeInicioGrilla(fecha, duracionMin, ahora = new Date()) {
    const duracion = Number(duracionMin);
    if (!duracion || duracion <= 0 || !esDiaHabil(fecha)) return [];
    const inicioMinimo = inicioMinimoDeFecha(fecha, duracion, ahora);
    if (!inicioMinimo) return [];
    const horas = [];
    for (let inicio = inicioMinimo; inicio + duracion <= CIERRE_MIN; inicio += INTERVALO_GRILLA_MIN) {
        horas.push(minutosAHora(inicio));
    }
    return horas;
}
