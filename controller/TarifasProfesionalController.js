import Tarifas_profesional from '../model/Tarifas_profesional.js';

export default class TarifasProfesionalController {

    // NICODEX: guarda una tarifa nueva. Recibe { idCategoriaAtencion, servicio_id, precio, duracion_min };
    // responde { message: true } si inserto, 400 "sindata" si faltan campos o 500 "serverError" ante una excepcion.
    static async insertarTarifaProfesionalController(req, res) {
        try{
            const { idCategoriaAtencion, servicio_id, precio, duracion_min } = req.body;

            if (!idCategoriaAtencion || !servicio_id || !precio || !duracion_min) {
                return res.status(400).json({ message: "sindata" });
            }
            const tarifaClass = new Tarifas_profesional();
            const resultado = await tarifaClass.insertarTarifaProfesionalModel(idCategoriaAtencion, servicio_id, precio, duracion_min);
            if (resultado.affectedRows > 0) {
                res.status(200).json({ message: true });
            }else {
                res.status(500).json({ message: false });
            }
        }catch (error) {
            res.status(500).json({ message: "serverError" });
        }
    }

    // NICODEX: actualiza categoria, servicio, precio y duracion de una tarifa existente.
    // Recibe los cuatro campos mas { id_tarifaProfesional }; mismas respuestas que el insert.
    static async actualizarTarifaProfesionalController(req, res) {
        try{
            const { idCategoriaAtencion, servicio_id, precio, duracion_min, id_tarifaProfesional } = req.body;
            if (!idCategoriaAtencion || !servicio_id || !precio || !duracion_min || !id_tarifaProfesional) {
                return res.status(400).json({ message: "sindata" });
            }
            const tarifaClass = new Tarifas_profesional();
            const resultado = await tarifaClass.actualizarTarifaProfesionalModel(idCategoriaAtencion, servicio_id, precio, duracion_min, id_tarifaProfesional);

            if (resultado.affectedRows > 0) {
                res.status(200).json({ message: true });
            }else {
                res.status(500).json({ message: false });
            }
        }catch (error) {
            res.status(500).json({ message: "serverError" });
        }
    }

    // NICODEX: devuelve la tarifa por su id (con nombre de categoria y servicio) para
    // rellenar el formulario de edicion del dashboard. Recibe { id_tarifaProfesional }.
    static async seleccionarTarifaProfesionalController(req, res) {
        try{
            const { id_tarifaProfesional } = req.body;

            if (!id_tarifaProfesional) {
                return res.status(400).json({ message: "sindata" });
            }
            const tarifaClass = new Tarifas_profesional();
            const resultado = await tarifaClass.seleccionarTarifasProfesionalesConNombresPor_id_profesional(id_tarifaProfesional);

            if (resultado) {
                res.status(200).json(resultado);
            }else {
                res.status(500).json({ message: false });
            }
        }catch (error) {
            res.status(500).json({ message: "serverError" });
        }
    }

    // NICODEX: elimina logicamente una tarifa (estado_tarifas_profesional = 0; la fila queda en la base).
    // Recibe { id_tarifaProfesional }; responde { message: true } si hubo filas afectadas.
    static async eliminarTarifaProfesionalController(req, res) {
        try {
            const { id_tarifaProfesional } = req.body;
            if (!id_tarifaProfesional) {
                return res.status(400).json({ message: "sindata" });
            }
            const tarifaClass = new Tarifas_profesional();
            const resultado = await tarifaClass.eliminarTarifaProfesionalPorId(id_tarifaProfesional);

            if (resultado.affectedRows > 0) {
                res.status(200).json({ message: true });
            } else {
                res.status(500).json({ message: false });
            }
        } catch (error) {
            res.status(500).json({ message: "serverError" });
        }
    }

    // NICODEX: listado de todas las tarifas activas con el nombre de su categoria de atencion
    // y de su servicio. Alimenta la tabla "Tarifas registradas" del dashboard.
    static async seleccionarTodasLasTarifasProfesionalesConNombre(req, res) {
        try{
            const tarifaClass = new Tarifas_profesional();
            const resultado = await tarifaClass.seleccionarTarifasProfesionalesConNombres();

            if (resultado) {
                res.status(200).json(resultado);
            } else {
                res.status(200).json({ message: false });
            }
        } catch (error) {
            res.status(500).json({ message: "serverError" });
        }
    }

}
