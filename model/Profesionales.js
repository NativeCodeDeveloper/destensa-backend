import DataBase from "../config/Database.js";

// FIRMA: columnas que se pueden devolver al front. NUNCA "SELECT *": la tabla guarda
// la ubicación del certificado SIS en R2 (registro_sis_certificado_key) y quién lo
// verificó, que no deben salir en una respuesta (los listados son públicos).
// firma_estado: "activa" | "ninguna", calculado sin exponer datos de la firma.
// categoriaProfesional sale del join con categoriaAtencion (el nombre de la
// categoria de atencion de la agenda); si no tiene categoria queda NULL.
const COLUMNAS_PUBLICAS = `
    p.id_profesional, p.nombreProfesional, p.descripcionProfesional,
    c.descripcionCategoria AS categoriaProfesional,
    c.estado AS categoriaEstado,
    p.idCategoriaAtencion,
    p.imagenProfesional, p.estado_Profesional, p.correo_profesional, p.correoContacto,
    p.numeroTelefono, p.rutProfesional, p.usuarioAsignadoClerk,
    p.registro_sis_numero, p.registro_sis_estado,
    IF(EXISTS (SELECT 1 FROM profesional_firma f WHERE f.id_profesional = p.id_profesional AND f.estado = 'activa'),
       'activa', 'ninguna') AS firma_estado`;



export default class Profesionales {

    constructor() {
    }




    async insertarProfesionalModel(
        nombreProfesional,
        descripcionProfesional,
        correoContacto,
        numeroTelefono,
        rutProfesional,
        idCategoriaAtencion
    ) {
        try {
            const conexion = DataBase.getInstance();

            const query = `
            INSERT INTO profesionales (
                nombreProfesional,
                descripcionProfesional,
                idCategoriaAtencion,
                correoContacto,
                numeroTelefono,
                rutProfesional
            )
            VALUES (?,?,?,?,?,?)`;

            const params = [
                nombreProfesional,
                descripcionProfesional,
                idCategoriaAtencion,
                correoContacto,
                numeroTelefono,
                rutProfesional
            ];

            const resultado = await conexion.ejecutarQuery(query, params);

            return resultado;

        } catch (error) {
            throw error;
        }
    }





    async actualizarProfesionalModel(
        nombreProfesional,
        descripcionProfesional,
        correoContacto,
        numeroTelefono,
        rutProfesional,
        id_profesional,
        imagenProfesional = undefined,
        idCategoriaAtencion = undefined
    ) {
        try {

            const conexion = DataBase.getInstance();

            // FIRMA: imagenProfesional === undefined → no vino: se conserva la foto guardada
            const conImagen = imagenProfesional !== undefined;
            // idCategoriaAtencion === undefined → no vino: se conserva la categoria guardada
            const conCategoriaId = idCategoriaAtencion !== undefined;

            const query = `
            UPDATE profesionales SET
            nombreProfesional = ?,
            descripcionProfesional = ?,
            ${conCategoriaId ? "idCategoriaAtencion = ?," : ""}
            correoContacto = ?,
            numeroTelefono = ?,
            rutProfesional = ?${conImagen ? ",\n            imagenProfesional = ?" : ""}
            WHERE id_profesional = ?`;

            const params = [
                nombreProfesional,
                descripcionProfesional,
                ...(conCategoriaId ? [idCategoriaAtencion] : []),
                correoContacto,
                numeroTelefono,
                rutProfesional,
                ...(conImagen ? [imagenProfesional] : []),
                id_profesional
            ];

            return await conexion.ejecutarQuery(query, params);

        }catch (error) {
            throw error;
        }

    }

    //FUNCION PARA SELECCIONAR POR ID UN NUEVO PROFESIONAL
    async seleccionarCorreoEspecificoPorProfesional(id_profesional) {
        try {
            const conexion = DataBase.getInstance();
            // Se incluye el nombre para que los correos al profesional no dependan de que
            // el front lo mande en el body (llegaba vacio y se imprimia "Hola, .").
            const query = "SELECT correoContacto, nombreProfesional FROM profesionales WHERE id_profesional = ? AND estado_Profesional <> 0";
            const params = [id_profesional];
            const resultado = await conexion.ejecutarQuery(query, params);
            if (resultado) {
                return resultado;
            }else {
                return resultado;
            }
        }catch (error) {
            throw error;
        }
    }








    //FUNCION PARA SELECCIONAR POR ID UN NUEVO PROFESIONAL
    async seleccionarProfesionalPorID(id_profesional) {
        try {
            const conexion = DataBase.getInstance();
            const query = `SELECT ${COLUMNAS_PUBLICAS} FROM profesionales p
            LEFT JOIN categoriaAtencion c ON c.idCategoriaAtencion = p.idCategoriaAtencion
            WHERE p.id_profesional = ? AND p.estado_Profesional <> 0`;
            const params = [id_profesional];
            const resultado = await conexion.ejecutarQuery(query, params);
            if (resultado) {
                return resultado;
            }else {
                return resultado;
            }
        }catch (error) {
            throw error;
        }
    }




    //FUNCION PARA ELIMINAR LOGICAMENTE CAMBIANDO ESTADO DE CERO A UNO UN PROFESIONAL
    async eliminarProfesionalPorId(id_profesional) {
        try {
            const conexion = DataBase.getInstance();
            const query = "UPDATE profesionales SET estado_Profesional = 0 WHERE id_profesional = ?";
            const params = [id_profesional];
            const resultado = await conexion.ejecutarQuery(query, params);
            if (resultado) {
                return resultado;
            }else {
                return resultado;
            }
        }catch (error) {
            throw  error;
        }
    }

    //FUNCION PARA SELECCIONAR UN NUEVO PROFESIONAL
    async seleccionarProfesionales() {
        try {
            const conexion = DataBase.getInstance();
            const query = `SELECT ${COLUMNAS_PUBLICAS} FROM profesionales p
            LEFT JOIN categoriaAtencion c ON c.idCategoriaAtencion = p.idCategoriaAtencion
            WHERE p.estado_Profesional <> 0`;
            const resultado = await conexion.ejecutarQuery(query);
            if(resultado) {
                return resultado;
            }else {
                return resultado;
            }
        }catch (error) {
            throw  error;
        }
    }


    // NICODEX: paso 2 del flujo por atenciones — agendas activas de una categoria.
    // La reserva publica consulta su disponibilidad solo contra estas agendas.
    async seleccionarAgendasPorCategoria(idCategoriaAtencion) {
        try {
            const conexion = DataBase.getInstance();
            const query = `
            SELECT p.id_profesional, p.nombreProfesional
            FROM profesionales p
            WHERE p.idCategoriaAtencion = ?
              AND p.estado_Profesional <> 0
            ORDER BY p.id_profesional`;
            return await conexion.ejecutarQuery(query, [idCategoriaAtencion]);
        } catch (error) {
            throw error;
        }
    }

    // NICODEX: paso 2 del flujo por atenciones — ocupacion (reservas activas +
    // bloqueos) de las agendas de una categoria para una fecha dada. La lista de
    // agendas libres por hora es el COMPLEMENTO de esta ocupacion.
    // Mismos criterios que validarDisponibilidadEnConexion (ReservaPacientes.js):
    // estadoPeticion IN (1,3), estadoReserva <> 'cancelada', bloqueos vigentes,
    // y reservas multidia (fechaInicio <= fecha <= fechaFinalizacion).
    // La columna `tipo` distingue reserva de bloqueo para que el balanceo de carga
    // (services/asignacionAgendas.js) cuente solo reservas; aditiva, sin cambiar la
    // superposicion que calcula la disponibilidad.
    async seleccionarOcupacionPorCategoriaYFecha(idCategoriaAtencion, fecha) {
        try {
            const conexion = DataBase.getInstance();
            const query = `
            SELECT r.id_profesional AS id_profesional,
                   r.horaInicio AS horaInicio,
                   r.horaFinalizacion AS horaFinalizacion,
                   'reserva' AS tipo
            FROM reservaPacientes r
            INNER JOIN profesionales p ON p.id_profesional = r.id_profesional
            WHERE p.idCategoriaAtencion = ?
              AND p.estado_Profesional <> 0
              AND r.estadoPeticion IN (1, 3)
              AND r.estadoReserva <> 'cancelada'
              AND r.fechaInicio <= ?
              AND r.fechaFinalizacion >= ?
            UNION ALL
            SELECT b.id_profesional AS id_profesional,
                   b.horaInicio AS horaInicio,
                   b.horaFinalizacion AS horaFinalizacion,
                   'bloqueo' AS tipo
            FROM bloqueoAgenda b
            INNER JOIN profesionales p ON p.id_profesional = b.id_profesional
            WHERE p.idCategoriaAtencion = ?
              AND p.estado_Profesional <> 0
              AND b.estado_bloqueoAgenda <> 0
              AND b.fechaInicio <= ?
              AND b.fechaFinalizacion >= ?`;
            const params = [idCategoriaAtencion, fecha, fecha, idCategoriaAtencion, fecha, fecha];
            return await conexion.ejecutarQuery(query, params);
        } catch (error) {
            throw error;
        }
    }


}
