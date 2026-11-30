import Profesionales from '../model/Profesionales.js';
// FIRMA: validación de RUT, foto y N° de registro de la Superintendencia de Salud.
import { rutValido } from "../services/firma/rut.js";
import { declararRegistroSis } from "./RegistroSisController.js";
import { CAMPOS_PUBLICOS, soloCampos } from "../services/camposPublicos.js";

// Sin sesión (sitio público) solo salen CAMPOS_PUBLICOS.profesional; con sesión del
// personal (req.sesionClerk, de sesionSiLaHay) todo. Los usos internos del modelo
// (autor de la ficha, correos) siguen leyendo todas las columnas.
const segunQuienPregunta = (req, filas) => (req.sesionClerk ? filas : soloCampos(filas, CAMPOS_PUBLICOS.profesional));

// FIRMA: imagenProfesional es el id de Cloudflare Images (POST /cloudflare/subirimagenes).
// "" quita la foto (se guarda NULL); undefined no la toca.
function normalizarImagen(imagenProfesional) {
    if (imagenProfesional === undefined) return { ok: true, valor: undefined };
    const valor = String(imagenProfesional ?? "").trim();
    if (!valor) return { ok: true, valor: null };
    return /^[A-Za-z0-9-]{1,200}$/.test(valor) ? { ok: true, valor } : { ok: false };
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// correo_profesional es opcional (no todos los profesionales lo cargan de inmediato),
// pero si viene, debe tener formato válido para no guardar basura que luego rompa el envío del .ics.
// valor: null significa "guardar vacío" (el cliente mandó "" o null explícito).
function normalizarCorreoProfesional(correo_profesional) {
    const valor = String(correo_profesional).trim();
    if (!valor) return { ok: true, valor: null };
    if (!EMAIL_REGEX.test(valor)) return { ok: false, valor: null };
    return { ok: true, valor };
}

export default class ProfesionalesController {

    constructor() {
    }

    //FUNCION PARA INSERTAR UN NUEVO PROFESIONAL
    static async insertarProfesionalController(req, res) {
        try{
            const {
                nombreProfesional,
                descripcionProfesional,
                correoContacto,
                numeroTelefono,
                rutProfesional,
                idCategoriaAtencion
            } = req.body;

            if(nombreProfesional===null || nombreProfesional === undefined || nombreProfesional ===""){
                return res.status(400).json({ message: "sindata" });
            }

            if(correoContacto===null || correoContacto === undefined || correoContacto ===""){
                return res.status(400).json({ message: "sindata" });
            }

            if(numeroTelefono===null || numeroTelefono === undefined || numeroTelefono ===""){
                return res.status(400).json({ message: "sindata" });
            }

            if(rutProfesional===null || rutProfesional === undefined || rutProfesional ===""){
                return res.status(400).json({ message: "sindata" });
            }


            const profesionalClass = new Profesionales();
            const resultado = await profesionalClass.insertarProfesionalModel(
                nombreProfesional,
                descripcionProfesional,
                correoContacto,
                numeroTelefono,
                rutProfesional,
                idCategoriaAtencion
            );

            if (resultado.affectedRows > 0) {
                return res.status(200).json({
                    message: "Profesional agregado correctamente"
                });
            } else {
                return res.status(400).json({
                    message: "Error al agregar profesional"
                });
            }
        }catch (error) {
            // No se devuelve el error al cliente: puede traer SQL o datos del profesional.
            console.error("[PROFESIONALES] insertar:", error.message);
            res.status(500).json({ message: "serverError" });
        }

    }

    static async actualizarProfesionalController(req, res) {
        try{
            const {
                nombreProfesional,
                descripcionProfesional,
                correoContacto,
                numeroTelefono,
                rutProfesional,
                id_profesional,
                imagenProfesional,
                idCategoriaAtencion
            } = req.body;

            // Sin req.body: trae RUT, teléfono y correo (Ley 21.719). Solo qué operación y quién.
            console.log(`[profesionales] ${req.path} · usuario=${req.sesionClerk?.sub ?? "sin-sesion"}`);

            if (!nombreProfesional ||
                !id_profesional  ||
                !correoContacto ||
                !numeroTelefono ||
                !rutProfesional ) {
                return res.status(400).json({ message: "sindata" });
            }
            if (!rutValido(rutProfesional)) return res.status(422).json({ message: "rutInvalido" });
            const imagen = normalizarImagen(imagenProfesional);
            if (!imagen.ok) return res.status(422).json({ message: "archivoInvalido" });

            // Categoria de atencion: id de la tabla categoriaAtencion. Si no viene, se conserva la guardada.
            const idCategoria = idCategoriaAtencion ? Number(idCategoriaAtencion) : undefined;
            if (idCategoriaAtencion && (!Number.isInteger(idCategoria) || idCategoria <= 0)) {
                return res.status(422).json({ message: "datoinvalido" });
            }

            const profesionalClass = new Profesionales();
            const resultado = await profesionalClass.actualizarProfesionalModel(
                nombreProfesional,
                descripcionProfesional,
                correoContacto,
                numeroTelefono,
                rutProfesional,
                id_profesional,
                imagen.valor,
                idCategoria
            );

            if (resultado.affectedRows > 0) {
                res.status(200).json({ message: true });
            }else {
                res.status(500).json({ message: false });
            }
        }catch (error) {
            res.status(500).json({ message: "serverError" });
        }
    }


    //FUNCION PARA SELECCIONAR POR ID UN NUEVO PROFESIONAL
    static async seleccionarProfesionalController(req, res) {
        try{
            const {id_profesional} = req.body;
            if (!id_profesional) {
                return res.status(400).json({ message: "sindata" });
            }
            const profesionalClass = new Profesionales();
            const resultado = await profesionalClass.seleccionarProfesionalPorID(id_profesional);

            if (resultado) {
                res.status(200).json(segunQuienPregunta(req, resultado));
            }else {
                res.status(500).json({ message: false });
            }
        }catch (error) {
            res.status(500).json({ message: "serverError" });
        }


    }
    //FUNCION PARA ELIMINAR LOGICAMENTE CAMBIANDO ESTADO DE CERO A UNO UN PROFESIONAL
    static async eliminarProfesionalController(req, res) {
        try {
            const {id_profesional} = req.body;
            if (!id_profesional) {
                return res.status(400).json({message: "sindata"});
            }
            const profesionalClass = new Profesionales();
            const resultado = await profesionalClass.eliminarProfesionalPorId(id_profesional);

            if (resultado.affectedRows > 0) {
                res.status(200).json({message: true});
            } else {
                res.status(500).json({message: false});
            }
        } catch (error) {
            res.status(500).json({message: "serverError"});
        }
    }


    //FUNCION PARA SELECCIONAR LISTADO DE PROFESIONALES
    static async seleccionarTodosLosProfesionales(req, res) {
        try{
            const profesionalClass = new Profesionales();
            const resultado = await profesionalClass.seleccionarProfesionales();

            if (resultado) {
                res.status(200).json(segunQuienPregunta(req, resultado));
            } else {
                res.status(500).json({message: false});
            }
        } catch (error) {
            res.status(500).json({message: "serverError"});
        }
    }

}