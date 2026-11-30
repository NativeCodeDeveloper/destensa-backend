import CategoriaAtencion from "../model/CategoriaAtencion.js";
import Profesionales from "../model/Profesionales.js";
import Tarifas_profesional from "../model/Tarifas_profesional.js";
import ServiciosProfesionales from "../model/ServiciosProfesionales.js";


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

    // NICODEX: PASO 2 DEL FLUJO POR ATENCIONES — disponibilidad de una categoria
    // para una fecha. Recibe { idCategoriaAtencion, fecha, idTarifa }; usa la
    // duracion_min de la tarifa elegida como espacio de ocupacion y devuelve los
    // horarios de inicio validos con los cupos libres (agendas de la categoria
    // sin bloqueo ni reserva que se solape).
    static async disponibilidadPorFechaController(req, res) {
        try {
            const { idCategoriaAtencion, fecha, idTarifa } = req.body;

            const formatoFecha = /^\d{4}-\d{2}-\d{2}$/;
            if (!idCategoriaAtencion || !formatoFecha.test(String(fecha ?? ""))) {
                return res.status(400).json({ success: false, message: "sindata", data: null });
            }

            // Duracion del espacio de ocupacion: la de la tarifa elegida o, si no
            // viene tarifa, la mas larga entre las tarifas activas de la categoria.
            const claseTarifas = new Tarifas_profesional();
            let duracionMin = null;
            if (idTarifa) {
                const filasTarifa = await claseTarifas.seleccionarTarifaProfesionalPorID(idTarifa);
                if (Array.isArray(filasTarifa) && filasTarifa.length > 0) {
                    duracionMin = Number(filasTarifa[0].duracion_min);
                }
            }
            if (!duracionMin) {
                duracionMin = await claseTarifas.seleccionarDuracionMaximaPorCategoria(idCategoriaAtencion);
            }
            if (!duracionMin) {
                return res.status(404).json({ success: false, message: "la categoria no tiene tarifas con duracion", data: null });
            }

            // Nombre de la categoria para mostrarlo en los pasos siguientes.
            const claseCategorias = new CategoriaAtencion();
            const filasCategoria = await claseCategorias.seleccionarCategoriaPorId(idCategoriaAtencion);
            const nombreCategoria = Array.isArray(filasCategoria) && filasCategoria.length > 0
                ? filasCategoria[0].descripcionCategoria
                : null;

            const claseProfesionales = new Profesionales();
            const agendas = await claseProfesionales.seleccionarAgendasPorCategoria(idCategoriaAtencion);
            const ocupacion = await claseProfesionales.seleccionarOcupacionPorCategoriaYFecha(idCategoriaAtencion, fecha);

            // Grilla de inicios: cada 30 minutos entre las 08:00 y (23:00 - duracion),
            // el mismo horario que muestra la agenda del dashboard.
            // Si la fecha es HOY (zona de la clinica), las horas ya pasadas no se
            // ofrecen: el inicio debe ser >= la hora actual de Chile.
            const APERTURA_MIN = 8 * 60;
            const CIERRE_MIN = 23 * 60;
            const esHoy = fecha === new Intl.DateTimeFormat("en-CA", {
                timeZone: "America/Santiago",
                year: "numeric", month: "2-digit", day: "2-digit",
            }).format(new Date());
            let minimoHoy = APERTURA_MIN;
            if (esHoy) {
                const ahora = new Intl.DateTimeFormat("en-GB", {
                    timeZone: "America/Santiago",
                    hour: "2-digit", minute: "2-digit", hour12: false,
                }).format(new Date());
                const [ah, am] = ahora.split(":").map(Number);
                minimoHoy = Math.max(APERTURA_MIN, ah * 60 + am);
            }
            const aMinutos = (hora) => {
                const [h, m] = String(hora).split(":").map(Number);
                return h * 60 + m;
            };
            const aHora = (minutos) => {
                const h = String(Math.floor(minutos / 60)).padStart(2, "0");
                const m = String(minutos % 60).padStart(2, "0");
                return `${h}:${m}`;
            };

            const horarios = [];
            for (let inicio = minimoHoy; inicio + duracionMin <= CIERRE_MIN; inicio += 30) {
                const fin = inicio + duracionMin;
                const agendasLibres = agendas.filter((agenda) =>
                    !ocupacion.some((o) =>
                        Number(o.id_profesional) === Number(agenda.id_profesional) &&
                        aMinutos(o.horaInicio) < fin && aMinutos(o.horaFinalizacion) > inicio
                    )
                );
                if (agendasLibres.length > 0) {
                    horarios.push({
                        hora: aHora(inicio),
                        cuposLibres: agendasLibres.length,
                        nombreServicio,
                        agendasLibres: agendasLibres.map((a) => ({
                            id_profesional: a.id_profesional,
                            nombreProfesional: a.nombreProfesional,
                        })),
                    });
                }
            }

            return res.status(200).json({
                success: true,
                message: "Disponibilidad calculada",
                data: horarios,
                categoria: { idCategoriaAtencion: Number(idCategoriaAtencion), nombreCategoria, duracionMin },
            });
        } catch (error) {
            console.error("[CATEGORIA ATENCION] disponibilidadPorFecha:", error.message);
            return res.status(500).json({ success: false, message: "serverError", data: null });
        }
    }


}