// Pruebas de la regla de horario de la reserva publica (grilla, jornada, fechas
// civiles de la clinica) y del orden de asignacion de agendas por carga.
// Todo con reloj fijo: las funciones puras reciben el instante `ahora`.
// Correr con: npm run test:reservas
import { test } from "node:test";
import assert from "node:assert/strict";
import {
    APERTURA_MIN,
    CIERRE_MIN,
    esDiaHabil,
    hoyClinica,
    horariosDeInicioGrilla,
    horaAMinutos,
    inicioMinimoDeFecha,
    minutosAHora,
    minutosActualesClinica,
} from "../../services/horarioClinica.js";
import { contarCargaPorAgenda, ordenarAgendasPorCarga } from "../../services/asignacionAgendas.js";

// Fechas fijas: 2026-12-02 es miércoles, 2026-12-05 sábado, 2026-12-06 domingo.
const MIERCOLES = "2026-12-02";
const SABADO = "2026-12-05";
const DOMINGO = "2026-12-06";

// Instantes con hora local de Santiago conocida (verano 2026: UTC−3).
const AHORA_1117 = new Date("2026-12-02T14:17:00Z"); // 11:17 de ese miércoles
const AHORA_1000 = new Date("2026-12-02T13:00:00Z"); // 10:00 en punto
const AHORA_0900 = new Date("2026-12-02T12:00:00Z"); // 09:00 en punto
const AHORA_2250 = new Date("2026-12-03T01:50:00Z"); // 22:50 de ese miércoles
const AHORA_MADRUGADA = new Date("2026-12-02T03:05:00Z"); // 00:05 (hourCycle h23: "00:05", nunca "24:05")

test("constantes de jornada: 08:00–23:00 con grilla de 30 minutos", () => {
    assert.equal(APERTURA_MIN, 480);
    assert.equal(CIERRE_MIN, 1380);
    assert.equal(minutosAHora(480), "08:00");
    assert.equal(minutosAHora(1380), "23:00");
    assert.equal(horaAMinutos("22:30"), 1350);
    assert.equal(horaAMinutos("09:30:00"), 570); // los segundos se ignoran
    assert.equal(horaAMinutos("basura"), 0);
});

test("hoy y minutos actuales se leen en la zona de la clínica", () => {
    assert.equal(hoyClinica(new Date("2026-07-15T16:00:00Z")), "2026-07-15"); // 12:00 en Chile (UTC−4)
    assert.equal(hoyClinica(new Date("2026-07-16T03:30:00Z")), "2026-07-15"); // 23:30 del día anterior
    assert.equal(hoyClinica(AHORA_1117), MIERCOLES);
    assert.equal(minutosActualesClinica(AHORA_1117), 11 * 60 + 17);
    // Medianoche exacta: h23 evita el "24:00" que corre el día entero.
    assert.equal(minutosActualesClinica(AHORA_MADRUGADA), 5);
});

test("día hábil: solo el domingo se excluye", () => {
    assert.equal(esDiaHabil(MIERCOLES), true);
    assert.equal(esDiaHabil(SABADO), true);
    assert.equal(esDiaHabil(DOMINGO), false);
    for (const basura of ["", "no-es-fecha", "2026-02-30", undefined, null]) {
        assert.equal(esDiaHabil(basura), false, String(basura));
    }
});

test("inicio mínimo: futuro abre a la apertura, hoy tras el bloque de tratamiento en curso", () => {
    assert.equal(inicioMinimoDeFecha(SABADO, 30, AHORA_1117), APERTURA_MIN);
    // 11:17 con duración 30 → fin del bloque 11:30.
    assert.equal(inicioMinimoDeFecha(MIERCOLES, 30, AHORA_1117), 690);
    // 10:00 en punto: el bloque que empieza a las 10 ya corrió; con 30 min el primer inicio es 10:30.
    assert.equal(inicioMinimoDeFecha(MIERCOLES, 30, AHORA_1000), 630);
    assert.equal(inicioMinimoDeFecha(MIERCOLES, 60, AHORA_1000), 660);
    // 09:00 con 60 min: no se ofrece 09:00, primer inicio 10:00.
    assert.equal(inicioMinimoDeFecha(MIERCOLES, 60, AHORA_0900), 600);
    assert.equal(inicioMinimoDeFecha(MIERCOLES, 30, AHORA_MADRUGADA), APERTURA_MIN);
    // 22:50 → borde 23:00; la grilla lo descarta porque el bloque ya no cabe.
    assert.equal(inicioMinimoDeFecha(MIERCOLES, 30, AHORA_2250), CIERRE_MIN);
    assert.equal(inicioMinimoDeFecha("2026-12-01", 30, AHORA_1117), null);
});

test("grilla de inicios: solo bloques que caben completos en la jornada", () => {
    const corta = horariosDeInicioGrilla(SABADO, 30, AHORA_1117);
    assert.equal(corta[0], "08:00");
    assert.equal(corta[corta.length - 1], "22:30"); // 22:30 + 30 = 23:00
    assert.equal(corta.length, 30);

    const larga = horariosDeInicioGrilla(SABADO, 90, AHORA_1117);
    assert.equal(larga[larga.length - 1], "21:30"); // 21:30 + 90 = 23:00
    assert.equal(horariosDeInicioGrilla(SABADO, 960, AHORA_1117).length, 0); // más larga que la jornada
    assert.deepEqual(horariosDeInicioGrilla(SABADO, 0, AHORA_1117), []);
    assert.deepEqual(horariosDeInicioGrilla(SABADO, undefined, AHORA_1117), []);
});

test("grilla: domingos y fechas pasadas no se ofrecen", () => {
    assert.deepEqual(horariosDeInicioGrilla(DOMINGO, 30, AHORA_1117), []);
    assert.deepEqual(horariosDeInicioGrilla("2026-12-01", 30, AHORA_1117), []);
});

test("grilla de HOY: arranca después de la hora actual y no ofrece horas ya pasadas", () => {
    assert.deepEqual(horariosDeInicioGrilla(MIERCOLES, 30, AHORA_1117)[0], "11:30");
    assert.deepEqual(horariosDeInicioGrilla(MIERCOLES, 60, AHORA_0900)[0], "10:00");
    assert.deepEqual(horariosDeInicioGrilla(MIERCOLES, 30, AHORA_MADRUGADA)[0], "08:00");
    // 22:50: el siguiente slot (23:00) ya no deja caber un bloque.
    assert.deepEqual(horariosDeInicioGrilla(MIERCOLES, 30, AHORA_2250), []);
});

test("carga por agenda: solo reservas; bloqueos y filas inválidas no cuentan", () => {
    const cargas = contarCargaPorAgenda([
        { id_profesional: 1, tipo: "reserva" },
        { id_profesional: 3, tipo: "reserva" },
        { id_profesional: 3, tipo: "reserva" },
        { id_profesional: 2, tipo: "bloqueo" },
        { id_profesional: 2 }, // sin tipo (dato viejo): se cuenta como reserva
        { tipo: "reserva" }, // sin agenda: se ignora
    ]);
    assert.equal(cargas.get(1), 1);
    assert.equal(cargas.get(2), 1); // el bloqueo no suma; la fila sin tipo sí
    assert.equal(cargas.get(3), 2);
    assert.equal(cargas.get(4), undefined);
});

test("asignación: primera la menos cargada del día; desempate por id menor", () => {
    const agendas = [
        { id_profesional: 1, nombreProfesional: "A" },
        { id_profesional: 2, nombreProfesional: "B" },
        { id_profesional: 3, nombreProfesional: "C" },
    ];
    const ocupacion = [
        { id_profesional: 3, tipo: "reserva" },
        { id_profesional: 3, tipo: "reserva" },
        { id_profesional: 1, tipo: "reserva" },
        { id_profesional: 2, tipo: "bloqueo" }, // restringe horarios, no es carga
    ];
    const orden = ordenarAgendasPorCarga(agendas, ocupacion);
    assert.deepEqual(orden.map((a) => a.id_profesional), [2, 1, 3]);

    // A igual carga, decide el id menor.
    const pares = ordenarAgendasPorCarga(
        [{ id_profesional: 9 }, { id_profesional: 4 }],
        [],
    );
    assert.deepEqual(pares.map((a) => a.id_profesional), [4, 9]);

    // No muta el arreglo original (el controller puede seguir usándolo).
    const original = [{ id_profesional: 5 }, { id_profesional: 1 }];
    ordenarAgendasPorCarga(original, [{ id_profesional: 5, tipo: "reserva" }]);
    assert.deepEqual(original.map((a) => a.id_profesional), [5, 1]);
});
