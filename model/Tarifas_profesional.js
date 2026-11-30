import DataBase from "../config/Database.js";

export default class Tarifas_profesional {
    constructor(id_tarifaProfesional, idCategoriaAtencion, servicio_id, precio, duracion_min, estado_tarifas_profesional) {
        this.id_tarifaProfesional = id_tarifaProfesional;
        this.idCategoriaAtencion = idCategoriaAtencion;
        this.servicio_id = servicio_id;
        this.precio = precio;
        this.duracion_min = duracion_min;
        this.estado_tarifas_profesional = estado_tarifas_profesional;
    }

    // NICODEX: registra una tarifa nueva (categoria de atencion + servicio + precio + duracion).
    // La categoria vincula la tarifa con las agendas que pueden atenderla.
    async insertarTarifaProfesionalModel(idCategoriaAtencion, servicio_id, precio, duracion_min) {
        try {
            const conexion = DataBase.getInstance();
            const query = "INSERT INTO tarifas_profesional (idCategoriaAtencion , servicio_id, precio, duracion_min) VALUES (?,?,?,?)";
            const params = [idCategoriaAtencion , servicio_id, precio, duracion_min];

            const resultado = await conexion.ejecutarQuery(query, params);

            if (resultado) {
                return resultado;
            } else {
                return resultado;
            }

        } catch (error) {
            throw error;
        }
    }

    // NICODEX: actualiza categoria, servicio, precio y duracion de una tarifa existente por su id.
    async actualizarTarifaProfesionalModel(idCategoriaAtencion , servicio_id, precio, duracion_min, id_tarifaProfesional) {
        try {
            const conexion = DataBase.getInstance();
            const query = "UPDATE tarifas_profesional SET idCategoriaAtencion  = ?, servicio_id = ?, precio = ?, duracion_min = ? WHERE id_tarifaProfesional = ?";
            const params = [idCategoriaAtencion , servicio_id, precio, duracion_min, id_tarifaProfesional];

            const resultado = await conexion.ejecutarQuery(query, params);

            if (resultado) {
                return resultado;
            } else {
                return resultado;
            }

        } catch (error) {
            throw error;
        }
    }

    // NICODEX: devuelve la fila completa de una tarifa activa por su id.
    // Usada para rellenar el formulario de edicion del dashboard.
    async seleccionarTarifaProfesionalPorID(id_tarifaProfesional) {
        try {
            const conexion = DataBase.getInstance();
            const query = "SELECT * FROM tarifas_profesional WHERE id_tarifaProfesional = ? AND estado_tarifas_profesional <> 0";
            const params = [id_tarifaProfesional];

            const resultado = await conexion.ejecutarQuery(query, params);

            if (resultado) {
                return resultado;
            } else {
                return resultado;
            }

        } catch (error) {
            throw error;
        }
    }

    // NICODEX: elimina logicamente una tarifa (estado_tarifas_profesional = 0); la fila no se borra de la base.
    async eliminarTarifaProfesionalPorId(id_tarifaProfesional) {
        try {
            const conexion = DataBase.getInstance();
            const query = "UPDATE tarifas_profesional SET estado_tarifas_profesional = 0 WHERE id_tarifaProfesional = ?";
            const params = [id_tarifaProfesional];

            const resultado = await conexion.ejecutarQuery(query, params);

            if (resultado) {
                return resultado;
            } else {
                return resultado;
            }

        } catch (error) {
            throw error;
        }
    }

    // NICODEX: listado de tarifas activas con el nombre de su categoria de atencion y de su servicio.
    // Alimenta la tabla "Tarifas registradas" del dashboard y el paso 1 del flujo publico de reserva.
    async seleccionarTarifasProfesionalesConNombres() {
        try {
            const conexion = DataBase.getInstance();

            const query = `
            SELECT
                tarifa.id_tarifaProfesional,
                tarifa.idCategoriaAtencion,
                tarifa.servicio_id,
                tarifa.precio,
                tarifa.duracion_min,
                categoria.descripcionCategoria,
                servicio.nombreServicio
            FROM tarifas_profesional AS tarifa

            INNER JOIN categoriaAtencion AS categoria
                ON tarifa.idCategoriaAtencion = categoria.idCategoriaAtencion

            INNER JOIN serviciosProfesionales AS servicio
                ON tarifa.servicio_id = servicio.id_servicioProfesional

            WHERE tarifa.estado_tarifas_profesional <> 0
                AND categoria.estado <> 0
                AND servicio.estado_Servicio <> 0
        `;

            return await conexion.ejecutarQuery(query);

        } catch (error) {
            throw error;
        }
    }

    // NICODEX: (nombre heredado del modelo anterior) devuelve una tarifa por su ID, con el nombre
    // de su categoria y servicio. La llama el endpoint seleccionarTarifaProfesional cuando se
    // presiona "Seleccionar" en la tabla, para rellenar el formulario de edicion.
    async seleccionarTarifasProfesionalesConNombresPor_id_profesional(id_tarifaProfesional) {
        try {
            const conexion = DataBase.getInstance();

            const query = `
            SELECT

            tarifa.*,
            categoria.descripcionCategoria,
            servicio.nombreServicio

            FROM tarifas_profesional AS tarifa

            INNER JOIN categoriaAtencion AS categoria
            ON tarifa.idCategoriaAtencion = categoria.idCategoriaAtencion

            INNER JOIN serviciosProfesionales AS servicio
            ON tarifa.servicio_id = servicio.id_servicioProfesional
            WHERE tarifa.id_tarifaProfesional = ?
            AND tarifa.estado_tarifas_profesional <> 0
            AND categoria.estado <> 0
            AND servicio.estado_Servicio <> 0
    `;
            const params = [id_tarifaProfesional];

            return await conexion.ejecutarQuery(query, params);
        }catch (e) {
            throw e;
        }
    }

    // NICODEX: duracion mas larga entre las tarifas activas de una categoria.
    // La disponibilidad por categoria la usa como espacio de ocupacion: un slot
    // que admite la atencion mas larga admite todas.
    async seleccionarDuracionMaximaPorCategoria(idCategoriaAtencion) {
        try {
            const conexion = DataBase.getInstance();
            const query = "SELECT MAX(duracion_min) AS duracionMin FROM tarifas_profesional WHERE idCategoriaAtencion = ? AND estado_tarifas_profesional <> 0";
            const resultado = await conexion.ejecutarQuery(query, [idCategoriaAtencion]);
            const valor = Array.isArray(resultado) && resultado.length > 0 ? resultado[0].duracionMin : null;
            return valor === null || valor === undefined ? null : Number(valor);
        } catch (error) {
            throw error;
        }
    }

}
