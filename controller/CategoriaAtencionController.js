import CategoriaAtencion from "../model/CategoriaAtencion.js";
import Profesionales from "../model/Profesionales.js";
import Tarifas_profesional from "../model/Tarifas_profesional.js";
import ServiciosProfesionales from "../model/ServiciosProfesionales.js";
import { esFechaCivilValida } from "../services/camposReserva.js";
import { horariosDeInicioGrilla, horaAMinutos } from "../services/horarioClinica.js";


export default class CategoriaAtencionController {
    constructor() {
    }


   static async insertarCategoriaAtencionController(req, res){
        try {
            const {descripcionCategoria} = req.body;
            console.log(req.body);

            if(descripcionCategoria === undefined || descripcionCategoria === null || descripcionCategoria === "") {
                return res
                    .status(400)
                    .json({
                        message: `No se ha enviado la descripcion de la categoria o bien se ha enviado un formato invalido`,
                        data: null,
                        success: false
                    })
            }

            const categoriaAtencionesModel = new CategoriaAtencion();
            const resultadoInsercion = await categoriaAtencionesModel.insertarCategoriaAtencion(descripcionCategoria);

            if(resultadoInsercion.affectedRows > 0){
               return res
                   .status(200)
                   .json({
                       message: `Categoria insertada correctamente`,
                       data: null,
                       success: true
                   })
            }else {
                return res
                    .status(400)
                    .json({
                        message: `Error al insertar la categoria`,
                        data: null,
                        success: false
                    })
            }

        }catch (error) {
            console.log(error);
        }
    }


    static async seleccionarCategoriasAtencionController(req, res){
        try {
            console.log(`La solicitud de seleccionarCategoriasAtencionController ha sido recibida`);

            const categoriaAtencionModel = new CategoriaAtencion();
            const respuestaModel = await categoriaAtencionModel.seleccionarCategoriasAtencion();

            if(respuestaModel.length > 0){
                return res
                    .status(200)
                    .json({
                        message: `Categorias de atención encontradas`,
                        data: respuestaModel,
                        success: true
                    })
            }else {
                return res
                    .status(200)
                    .json({
                        message: `No se encontraron categorias de atención`,
                        data: null,
                        success: false
                    })
            }

        }catch (e) {
            return res
                .status(500)
                .json({
                    message: `Error al seleccionar la categoria por id`,
                    data: null,
                    success: false
                })
        }
    }

    static async seleccionarCategoriasPorId(req, res){
        try {
            const {idCategoriaAtencion} = req.body;
            if(idCategoriaAtencion === undefined , idCategoriaAtencion === null, idCategoriaAtencion === ""){
                return res
                    .status(200)
                    .json({
                        message: `Categoria no encontrada, se envio un elemento invalido`,
                        data: null,
                        success: false
                    })
            }

            const categoriaAtencionModel = new CategoriaAtencion();
            const resultadoModel = await categoriaAtencionModel.seleccionarCategoriaPorId(idCategoriaAtencion);

            if(resultadoModel.length > 0){
                return res
                    .status(200)
                    .json({
                        message: `Listado de categorias encontradas`,
                        data: resultadoModel,
                        success: true
                    })
            }else{
                return res
                    .status(404)
                    .json({
                        message: `No se encontraron categorias`,
                        data: null,
                        success: false
                    })
            }
        }catch{
            return res
                .status(500)
                .json({
                    message: `Error de servidor Contacte a soporte`,
                    data: null,
                    success: false
                })
        }
    }




    static async actualizarCategoriaAtencionController(req,res){
        try {
            const {
                idCategoriaAtencion,
                descripcionCategoria
            } = req.body;

            if(
                idCategoriaAtencion === undefined ||
                idCategoriaAtencion === null ||
                descripcionCategoria === undefined ||
                descripcionCategoria === null ||
                descripcionCategoria === ''
                ){
                return res
                    .status(400)
                    .json({
                        message: `Faltan datos`,
                        data: null,
                        success: false})
                }

            const categoriaAtencionModel = new CategoriaAtencion();
            const respuestaModel = await categoriaAtencionModel.actualizarCategoriaAtencion(
                idCategoriaAtencion,
                descripcionCategoria
            );

            if(respuestaModel.affectedRows > 0){
                return res
                    .status(200)
                    .json({
                        message: `Categoria Atencion actualizada`,
                        data: null,
                        success: true
                    })
            }else {
                return res
                    .status(400)
                    .json({
                        message: `Error al actualizar Categoria Atencion`,
                        data: null,
                        success: false
                    })
            }

        }catch{
            return res
                .status(500)
                .json({
                    message: `Error de servidor Contacte a soporte`,
                    data: null,
                    success: false
                })
        }
    }


    static async eliminadoLogicoController(req, res) {
        try {
            const {idCategoriaAtencion} = req.body;
            const categoriaAtencionModel = new CategoriaAtencion();
            const respuestaModel = await categoriaAtencionModel.eliminarCategoriaAtencion(idCategoriaAtencion);

            if(respuestaModel.affectedRows > 0){
                return res
                    .status(200)
                    .json({
                        message: `Categoria Atencion eliminada`,
                        data: null,
                        success: true
                    })
            }else {
                return res
                    .status(400)
                    .json({
                        message: `Error al eliminar Categoria Atencion`,
                        data: null,
                        success: false
                    })
            }

        }catch(e){
            return res
                .status(500)
                .json({
                    message: `Error de servidor Contacte a soporte`,
                    data: null,
                    success: false
                })
        }
    }

    // NICODEX: PASO 2 DEL FLUJO POR ATENCIONES — disponibilidad CONSOLIDADA de una
    // categoria para una fecha. Recibe { idCategoriaAtencion, fecha, idTarifa }; el
    // espacio de ocupacion es la duracion_min de la tarifa elegida (si viene, su
    // categoria manda sobre la del body) y responde SOLO las horas de inicio con al
    // menos una agenda libre: { hora, cuposLibres }. Sin duplicados (una fila por
    // hora de la grilla) y sin exponer profesionales: el paciente no elige agenda,
    // el backend la asigna al confirmar.
    static async disponibilidadPorFechaController(req, res) {
        try {
            const { idCategoriaAtencion, fecha, idTarifa } = req.body;

            if (!idCategoriaAtencion || !esFechaCivilValida(fecha)) {
                return res.status(400).json({ success: false, message: "sindata", data: null });
            }

            // Duracion del espacio de ocupacion: la de la tarifa elegida o, si no
            // viene tarifa, la mas larga entre las tarifas activas de la categoria.
            const claseTarifas = new Tarifas_profesional();
            let duracionMin = null;
            let categoria = Number(idCategoriaAtencion);
            if (idTarifa) {
                const filasTarifa = await claseTarifas.seleccionarTarifaProfesionalPorID(idTarifa);
                if (Array.isArray(filasTarifa) && filasTarifa.length > 0) {
                    duracionMin = Number(filasTarifa[0].duracion_min);
                    categoria = Number(filasTarifa[0].idCategoriaAtencion);
                }
            }
            if (!duracionMin) {
                duracionMin = await claseTarifas.seleccionarDuracionMaximaPorCategoria(categoria);
            }
            if (!duracionMin) {
                return res.status(404).json({ success: false, message: "la categoria no tiene tarifas con duracion", data: null });
            }

            // Nombre de la categoria para mostrarlo en los pasos siguientes.
            const claseCategorias = new CategoriaAtencion();
            const filasCategoria = await claseCategorias.seleccionarCategoriaPorId(categoria);
            const nombreCategoria = Array.isArray(filasCategoria) && filasCategoria.length > 0
                ? filasCategoria[0].descripcionCategoria
                : null;

            const claseProfesionales = new Profesionales();
            const agendas = await claseProfesionales.seleccionarAgendasPorCategoria(categoria);
            const ocupacion = await claseProfesionales.seleccionarOcupacionPorCategoriaYFecha(categoria, fecha);

            // Grilla de inicios: cada 30 minutos entre las 08:00 y (23:00 - duracion),
            // la misma ventana que dibuja la agenda del dashboard. Domingos y fechas
            // pasadas no se ofrecen; si la fecha es HOY arranca despues del bloque de
            // tratamiento en curso (ver inicioMinimoDeFecha en horarioClinica.js).
            const horarios = horariosDeInicioGrilla(String(fecha), duracionMin);

            const data = [];
            for (const hora of horarios) {
                const inicio = horaAMinutos(hora);
                const fin = inicio + duracionMin;
                const cuposLibres = agendas.filter((agenda) =>
                    !ocupacion.some((o) =>
                        Number(o.id_profesional) === Number(agenda.id_profesional) &&
                        horaAMinutos(o.horaInicio) < fin && horaAMinutos(o.horaFinalizacion) > inicio
                    )
                ).length;
                if (cuposLibres > 0) data.push({ hora, cuposLibres });
            }

            return res.status(200).json({
                success: true,
                message: "Disponibilidad calculada",
                data,
                categoria: { idCategoriaAtencion: categoria, nombreCategoria, duracionMin },
            });
        } catch (error) {
            console.error("[CATEGORIA ATENCION] disponibilidadPorFecha:", error.message);
            return res.status(500).json({ success: false, message: "serverError", data: null });
        }
    }


}