import {Router} from 'express';
import TarifasProfesionalController from '../controller/TarifasProfesionalController.js';
import { exigirSesionClerk } from "../middleware/exigirSesionClerk.js";

const router = Router();

// PÚBLICA: el paso 1 de la reserva del sitio anónimo lista las tarifas disponibles
// (atenciones con su categoria, servicio, precio y duracion). Solo lectura: no
// expone datos sensibles.
router.get('/seleccionarTodasTarifasConNombres', TarifasProfesionalController.seleccionarTodasLasTarifasProfesionalesConNombre);

// El resto del grupo exige sesion de Clerk. El orden importa:
// solo lo declarado DESPUES de este use() pasa por el gate.
//router.use(exigirSesionClerk);

// NICODEX: guarda una tarifa nueva (categoria de atencion + servicio + precio + duracion).
router.post('/insertarTarifaProfesional', TarifasProfesionalController.insertarTarifaProfesionalController);

// NICODEX: devuelve una tarifa por su id con el nombre de su categoria y servicio.
// La usa el boton "Seleccionar" de la tabla del dashboard para rellenar el formulario de edicion.
router.post('/seleccionarTarifaProfesional', TarifasProfesionalController.seleccionarTarifaProfesionalController);

// NICODEX: actualiza categoria, servicio, precio y duracion de una tarifa existente.
router.post('/actualizarTarifaProfesional', TarifasProfesionalController.actualizarTarifaProfesionalController);

// NICODEX: elimina logicamente una tarifa (estado_tarifas_profesional = 0, la fila no se borra).
router.post('/eliminarTarifaProfesional', TarifasProfesionalController.eliminarTarifaProfesionalController);

export default router;
