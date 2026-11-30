// Estrategia de asignación automática de agenda para la reserva pública (el
// paciente no elige profesional): balanceo por carga del día. Se ordenan las
// agendas compatibles de la categoría por cantidad de reservas activas que ya
// tienen esa fecha —la que menos tiene entra primero— y, a igualdad, por
// id_profesional ascendente (determinista). Así el flujo no llena siempre la
// misma agenda. Función pura: la carga se calcula sobre las filas que ya trae
// seleccionarOcupacionPorCategoriaYFecha (reservas + bloqueos; los bloqueos no
// cuentan como carga, solo restringen horarios).

/** Mapa id_profesional → cantidad de reservas activas en la fecha consultada. */
export function contarCargaPorAgenda(ocupacion = []) {
    const cargas = new Map();
    for (const fila of ocupacion) {
        if (fila?.tipo === "bloqueo") continue;
        const id = Number(fila?.id_profesional);
        if (!Number.isFinite(id)) continue;
        cargas.set(id, (cargas.get(id) ?? 0) + 1);
    }
    return cargas;
}

/** Agendas candidatas ordenadas por (carga del día asc, id_profesional asc). */
export function ordenarAgendasPorCarga(agendas = [], ocupacion = []) {
    const cargas = contarCargaPorAgenda(ocupacion);
    return [...agendas].sort((a, b) => {
        const idA = Number(a.id_profesional);
        const idB = Number(b.id_profesional);
        return (cargas.get(idA) ?? 0) - (cargas.get(idB) ?? 0) || idA - idB;
    });
}
