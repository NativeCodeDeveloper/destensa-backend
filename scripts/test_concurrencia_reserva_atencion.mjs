// Prueba de concurrencia del flujo PUBLICO por atenciones
// (POST /reservaPacientes/insertarReservaAtencion).
// N pacientes anonimos intentan a la vez el mismo horario de una tarifa; el
// backend debe asignar cada cupo a UNA sola reserva (GET_LOCK por agenda) y
// repartir el resto entre las otras agendas de la categoria. Con K agendas
// libres para ese horario deben crearse exactamente K reservas y el resto de
// las solicitudes terminar en 409 "conflicto".
//
// Correr con el backend levantado y una tarifa de prueba:
//   npm run test:concurrencia-reserva-atencion
// Variables opcionales:
//   TEST_ATENCION_BASE_URL      (default http://localhost:3001)
//   TEST_ATENCION_CONCURRENCY   (default 8)
//   TEST_ATENCION_ID_TARIFA     (obligatorio: id_tarifaProfesional de prueba)
//   TEST_ATENCION_FECHA / TEST_ATENCION_HORA_INICIO (fuerzan el horario;
//     sin ellas se elige una fecha ~35 dias adelante a las 11:00)
const BASE_URL = process.env.TEST_ATENCION_BASE_URL || "http://localhost:3001";
const CONCURRENCY = Number(process.env.TEST_ATENCION_CONCURRENCY || 8);
const ID_TARIFA = Number(process.env.TEST_ATENCION_ID_TARIFA || 0);
const RUTA_INSERT = `${BASE_URL}/reservaPacientes/insertarReservaAtencion`;
const RUTA_DISPONIBILIDAD = `${BASE_URL}/categoriasAtencion/disponibilidadPorFecha`;

function pad(value) {
    return String(value).padStart(2, "0");
}

function construirHorarioPrueba() {
    if (process.env.TEST_ATENCION_FECHA && process.env.TEST_ATENCION_HORA_INICIO) {
        return {
            fecha: process.env.TEST_ATENCION_FECHA,
            horaInicio: process.env.TEST_ATENCION_HORA_INICIO,
        };
    }

    const inicio = new Date(Date.now() + 35 * 24 * 60 * 60 * 1000);
    // Un día hábil: los domingos la reserva pública los rechaza.
    if (inicio.getDay() === 0) inicio.setDate(inicio.getDate() + 1);

    return {
        fecha: `${inicio.getFullYear()}-${pad(inicio.getMonth() + 1)}-${pad(inicio.getDate())}`,
        horaInicio: "11:00",
    };
}

async function postJson(url, body) {
    const response = await fetch(url, {
        method: "POST",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
    });

    const data = await response.json().catch(() => ({}));
    return {status: response.status, ok: response.ok, data};
}

async function obtenerCategoriaDeTarifa(idTarifa) {
    const response = await fetch(`${BASE_URL}/tarifasProfesional/seleccionarTodasTarifasConNombres`, {
        headers: { Accept: "application/json" },
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !Array.isArray(data)) {
        throw new Error("No se pudo consultar el listado de tarifas");
    }
    const tarifa = data.find((fila) => Number(fila.id_tarifaProfesional) === Number(idTarifa));
    if (!tarifa) throw new Error(`La tarifa ${idTarifa} no existe o no está activa`);
    return Number(tarifa.idCategoriaAtencion);
}

async function main() {
    if (!ID_TARIFA) {
        console.error("FALLO: define TEST_ATENCION_ID_TARIFA con el id de una tarifa de prueba (id_tarifaProfesional).");
        process.exit(1);
    }

    const horario = construirHorarioPrueba();

    console.log("Prueba de concurrencia (reserva publica por atenciones)");
    console.log(JSON.stringify({
        baseUrl: BASE_URL,
        endpoint: RUTA_INSERT,
        concurrency: CONCURRENCY,
        id_tarifaProfesional: ID_TARIFA,
        horario
    }, null, 2));

    // La tarifa manda: para saber cuantas agendas hay que liberar (cupos
    // esperados) se consulta la disponibilidad consolidada del paso 2, con la
    // categoria a la que pertenece la tarifa.
    const idCategoria = await obtenerCategoriaDeTarifa(ID_TARIFA);
    const disponibilidad = await postJson(RUTA_DISPONIBILIDAD, {
        idCategoriaAtencion: idCategoria,
        idTarifa: ID_TARIFA,
        fecha: horario.fecha,
    });
    const slot = (disponibilidad.data?.data ?? []).find((fila) => fila.hora === horario.horaInicio);
    const cuposEsperados = slot ? slot.cuposLibres : null;
    if (!cuposEsperados) {
        console.error(`FALLO: la disponibilidad no muestra ${horario.horaInicio} libre para la tarifa ${ID_TARIFA} el ${horario.fecha}. Elige otro horario con TEST_ATENCION_HORA_INICIO.`);
        process.exit(1);
    }
    console.log(`Disponibilidad inicial: ${cuposEsperados} cupos libres a las ${horario.horaInicio}.\n`);

    const requests = Array.from({length: CONCURRENCY}, (_, index) => {
        const correlativo = index + 1;
        return postJson(RUTA_INSERT, {
            id_tarifaProfesional: ID_TARIFA,
            fecha: horario.fecha,
            horaInicio: horario.horaInicio,
            nombre: `Stress${correlativo}`,
            apellido: "Atencion",
            rut: `99${String(Date.now()).slice(-6)}${pad(correlativo)}-K`,
            telefono: `+5699000${pad(correlativo)}${pad(correlativo)}`,
            email: `stress.atencion.${Date.now()}.${correlativo}@test.local`
        });
    });

    const resultados = await Promise.all(requests);

    const resumen = resultados.reduce((acc, item) => {
        const key = `${item.status}:${item.data?.message ?? item.data?.error ?? "sin-mensaje"}`;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
    }, {});

    console.log("\nResultados por respuesta:");
    console.table(resumen);

    const exitosas = resultados.filter((item) => item.data?.success === true);
    const conflictos = resultados.filter((item) => item.data?.message === "conflicto").length;

    if (exitosas.length !== Math.min(cuposEsperados, CONCURRENCY)) {
        console.error(`\nFALLO: se esperaban ${Math.min(cuposEsperados, CONCURRENCY)} reservas creadas, pero hubo ${exitosas.length}.`);
        process.exit(1);
    }
    if (exitosas.length + conflictos !== CONCURRENCY) {
        console.error("\nFALLO: hubo respuestas que no son ni exito ni conflicto 409 (revisar el log del backend).");
        process.exit(1);
    }

    // Cada cupo lo tomo exactamente una reserva: sin dos pacientes sobre la
    // misma agenda para el mismo horario.
    const agendasAsignadas = exitosas.map((item) => item.data?.data?.id_profesional);
    const repetidas = agendasAsignadas.filter((id, i) => agendasAsignadas.indexOf(id) !== i);
    if (repetidas.length > 0) {
        console.error(`\nFALLO: dos reservas quedaron sobre la(s) misma(s) agenda(s): ${repetidas.join(", ")}.`);
        process.exit(1);
    }

    console.log(`\nOK: ${exitosas.length} reservas creadas en agendas distintas (${agendasAsignadas.join(", ")}) y ${conflictos} conflictos rechazados.`);
}

main().catch((error) => {
    console.error("FALLO inesperado:", error.message);
    process.exit(1);
});
