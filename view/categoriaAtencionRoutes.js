import {Router} from 'express';
import CategoriaAtencionController from "../controller/CategoriaAtencionController.js";

const router = Router();

router.post("/insertar", CategoriaAtencionController.insertarCategoriaAtencionController);
router.get("/seleccionarTodos", CategoriaAtencionController.seleccionarCategoriasAtencionController);
router.post("/seleccionarPorId", CategoriaAtencionController.seleccionarCategoriasPorId);

// NICODEX: paso 2 del flujo por atenciones: disponibilidad de la categoria para
// una fecha, con la duracion de la tarifa elegida.
router.post("/disponibilidadPorFecha", CategoriaAtencionController.disponibilidadPorFechaController);
router.post("/actualizar", CategoriaAtencionController.actualizarCategoriaAtencionController);
router.post("/eliminar", CategoriaAtencionController.eliminadoLogicoController);


export default router;
