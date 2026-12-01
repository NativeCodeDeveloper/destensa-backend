import { vincularAceptacionConReserva } from "./ConsentimientosController.js";
import ReservaPacientes from "../model/ReservaPacientes.js";
import Profesionales from "../model/Profesionales.js";
import Tarifas_profesional from "../model/Tarifas_profesional.js";
import Pacientes from "../model/Pacientes.js";
import NotificacionAgendamiento from "../services/notificacionAgendamiento.js";
import { notificacionAgendamiento, notificacionActualizacionAgendamiento } from "../services/notificacionWhatsApp.js";
import enviarCorreoProfesionales from "../services/correoNotificacionProfesionales.js";
import enviarCorreoProfesionalesActualizacion from "../services/correoActualizacionProfesional.js";
import {
    leerCamposOpcionalesReserva,
    normalizarComentarioReserva,
    calcularDistribucionPrevision,
    esFechaCivilValida,
    CODIGO_PREVISION_INVALIDA,
    CODIGO_COMENTARIO_INVALIDO,
} from "../services/camposReserva.js";
import { leerDocumentoPaciente, mensajeErrorDocumento } from "../services/documentoPaciente.js";
import { documentoNormalizado } from "../services/firma/rut.js";
import { normalizarCelularChile } from "../services/celularChile.js";
import { hoyClinica, minutosActualesClinica, esDiaHabil, APERTURA_MIN, CIERRE_MIN } from "../services/horarioClinica.js";
import { ordenarAgendasPorCarga } from "../services/asignacionAgendas.js";

function responderErrorReserva(res, error) {
    const errorDocumento = mensajeErrorDocumento(error);
    if (errorDocumento) {
        return res.status(400).send({message: errorDocumento});
    }

    if (error?.code === CODIGO_PREVISION_INVALIDA) {
        return res.status(400).send({message: "prevision-invalida"});
    }

    if (error?.code === CODIGO_COMENTARIO_INVALIDO) {
        return res.status(400).send({message: "comentario-invalido"});
    }

    if (error?.code === "CONFLICTO_AGENDA") {
        return res.status(409).send({message: "conflicto"});
    }

    if (error?.code === "BLOQUEO_AGENDA_TIMEOUT") {
        return res.status(503).send({message: "reintentar"});
    }

    console.error(error);
    return res.status(500).send({message: error.message});
}

// NICODEX: paso final del flujo por atenciones — registra o identifica al paciente
// en pacienteDatos. insertPacientemp es idempotente por RUT: si ya existe lo
// identifica (duplicado:true) y no crea otra fila. Best-effort: la reserva ya está
// asegurada cuando esto corre, así que una falla no puede invalidarla.
async function registrarPacienteDeReservaAtencion(paciente) {
    try {
        const clasePacientes = new Pacientes();
        const respuesta = await clasePacientes.insertPacientemp(
            paciente.nombrePaciente,
            paciente.apellidoPaciente,
            paciente.rut,
            null, // nacimiento
            null, // sexo
            0,    // prevision_id
            paciente.telefono,
            paciente.email,
            null, // direccion
            "chile",
        );
        if (respuesta?.duplicado) {
            console.info("[RESERVAS] Paciente ya registrado (RUT existente): se identifica el existente.");
        }
    } catch (error) {
        console.error("[RESERVAS] No se pudo registrar al paciente en pacienteDatos (la reserva ya quedó creada):", error.message);
    }
}

// NICODEX: notificaciones del flujo por atenciones. Reutiliza los mismos servicios
// del flujo administrativo (correo al paciente, correo al equipo, WhatsApp y correo
// al profesional de la agenda asignada), con origen "web" para que el equipo
// distinga estas reservas. Ningún fallo de correo/WhatsApp se propaga: la reserva
// ya está registrada y responder 500 haría reintentar y duplicar la hora.
async function notificarReservaPorAtencion({ reserva, paciente, agenda }) {
    const {
        id_reserva, fechaInicio, fechaFinalizacion, horaInicio, horaFinalizacion,
        monto_reserva, motivo_reserva,
    } = reserva;
    const { nombrePaciente, apellidoPaciente, rut, telefono, email } = paciente;
    const nombreProfesional = agenda.nombreProfesional || null;

    if (email) {
        try {
            await NotificacionAgendamiento.enviarCorreoConfirmacionReserva({
                to: email,
                nombreProfesional,
                nombrePaciente,
                apellidoPaciente,
                rut,
                telefono,
                fechaInicio,
                horaInicio,
                fechaFinalizacion,
                horaFinalizacion,
                monto_reserva,
                motivo_reserva,
                estadoReserva: "reservada",
                id_reserva,
            });
        } catch (err) {
            console.error("[MAIL] Error:", err.message);
        }
    }

    NotificacionAgendamiento.enviarCorreoConfirmacionEquipo({
        nombreProfesional,
        nombrePaciente,
        apellidoPaciente,
        fechaInicio,
        horaInicio,
        monto_reserva,
        motivo_reserva,
        accion: "AGENDADA",
        origen: "web",
        id_reserva,
    }).catch((err) => console.error("[MAIL EQUIPO] Error:", err.message));

    notificacionAgendamiento({
        telefono,
        nombre: nombrePaciente,
        apellido: apellidoPaciente,
        nombreProfesional,
        motivo_reserva,
        fecha: fechaInicio,
        hora: horaInicio,
        id_reserva,
    }).catch((err) => console.error("[WSP] Error:", err.message));

    try {
        const claseProfesionales = new Profesionales();
        const correoEnArray = await claseProfesionales.seleccionarCorreoEspecificoPorProfesional(agenda.id_profesional);
        const correoDelProfesional = correoEnArray?.[0]?.correoContacto;
        const nombreProfesionalCorreo = correoEnArray?.[0]?.nombreProfesional || nombreProfesional;

        if (correoDelProfesional) {
            enviarCorreoProfesionales(
                correoDelProfesional,
                nombreProfesionalCorreo,
                `${nombrePaciente} ${apellidoPaciente}`,
                fechaInicio,
                horaInicio,
                { id_reserva, nombrePaciente, apellidoPaciente, fechaFinalizacion, horaFinalizacion },
            ).catch((err) => console.error("[MAIL PROFESIONAL] Error:", err.message));
        }
    } catch (error) {
        console.error("[RESERVAS] Notificacion al profesional fallo (la reserva ya quedó creada):", error.message);
    }
}


export default class ReservaPacienteController {
    constructor() {
    }


    static async validacionDisponibilidad(req, res) {
        try {
            const {fechaInicio, horaInicio, fechaFinalizacion, horaFinalizacion, id_profesional} = req.body;
            console.log(fechaInicio, horaInicio, fechaFinalizacion, horaFinalizacion, id_profesional);

            if (!fechaInicio || !horaInicio || !fechaFinalizacion || !horaFinalizacion || !id_profesional) {
                return res.status(400).send({message: 'sindata'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const respuestaBackend = await claseReservaPaciente.validarDisponibilidadBoolean(fechaInicio, horaInicio, fechaFinalizacion, horaFinalizacion, id_profesional);

            if (respuestaBackend) {
                return res.status(200).send({message: true});
            } else {
                return res.status(404).send({message: false});
            }

        } catch (e) {
            throw e;
        }
    }


    static async seleccionarSegunEstado(req, res) {
        try {
            const {estadoReserva} = req.body;
            console.log(estadoReserva);

            if (!estadoReserva) {
                return res.status(400).send({message: 'sindata'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.seleccionarReservaEstado(estadoReserva)

            if (resultadoQuery) {
                return res.status(200).json(resultadoQuery);
            } else {
                return res.status(400).send({message: 'sindata'});
            }
        } catch (error) {
            console.log(error);
            return res.status(400).send({message: error.message});
        }
    }


    static async actualizarEstado(req, res) {
        try {
            const {estadoReserva, id_reserva} = req.body;
            console.log(estadoReserva, id_reserva);

            if (!estadoReserva || !id_reserva) {
                return res.status(400).send({message: 'sindata'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.actualizarEstado(estadoReserva, id_reserva);

            if (resultadoQuery.affectedRows > 0) {
                return res.status(200).send({message: true})
            } else {
                return res.status(400).send({message: 'sindata'});
            }
        } catch (error) {
            console.log(error);
            return res.status(400).send({message: error.message});
        }
    }


    static async buscarEntreFechas(req, res) {
        try {
            const {fechaInicio, fechaFinalizacion} = req.body;
            console.log(fechaInicio, fechaFinalizacion);

            if (!fechaInicio || !fechaFinalizacion) {
                return res.status(400).send({message: 'sindata'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.seleccionarEntreFechas(fechaInicio, fechaFinalizacion);

            if (Array.isArray(resultadoQuery)) {

                return res.status(200).json(resultadoQuery);

            } else {

                return res.status(400).send({message: 'sindata'});
            }
        } catch (error) {
            console.log(error);
            return res.status(400).send({message: error.message});

        }
    }


    static async buscarSimilitudRut(req, res) {
        try {
            const {rut} = req.body;
            console.log(rut);

            if (!rut) {
                return res.status(400).send({message: 'sindata'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.seleccionarSimilitudRut(rut);

            if (Array.isArray(resultadoQuery)) {

                return res.status(200).json(resultadoQuery);

            } else {

                return res.status(400).send({message: 'sindata'});
            }

        } catch (error) {
            console.log(error);
            return res.status(400).send({message: error.message});

        }
    }


    static async buscarSimilitudNombre(req, res) {
        try {
            const {nombrePaciente} = req.body;
            console.log(nombrePaciente);

            if (!nombrePaciente) {
                return res.status(400).send({message: 'sindata'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.seleccionarSimilitudNombre(nombrePaciente);

            if (Array.isArray(resultadoQuery)) {

                return res.status(200).json(resultadoQuery);

            } else {

                return res.status(400).send({message: 'sindata'});
            }

        } catch (error) {
            console.log(error);
            return res.status(400).send({message: error.message});

        }
    }


    static async actualizarInformacionReserva(req, res) {
        try {
            const {
                nombrePaciente,
                apellidoPaciente,
                nombreProfesional,
                rut,
                telefono,
                email,
                fechaInicio,
                horaInicio,
                fechaFinalizacion,
                horaFinalizacion,
                monto_reserva,
                motivo_reserva,
                estadoReserva,
                id_profesional,
                id_reserva
            } = req.body;

            // Sin req.body en el log: trae RUT, teléfono y correo (Ley 21.719)

            if (!id_reserva || !id_profesional) {
                return res.status(404).send({message: 'sindata'})
            }

            const claseReservaPaciente = new ReservaPacientes();

            // Un box solo atiende su categoria: la cita no puede pasar a un box de otra.
            // Si el box actual no tiene categoria (datos antiguos) no se restringe.
            const categorias = await claseReservaPaciente.seleccionarCategoriasParaMover(id_reserva, id_profesional);
            if (categorias?.categoriaOrigen && String(categorias.categoriaOrigen) !== String(categorias.categoriaDestino ?? "")) {
                return res.status(409).json({ message: "categoriaDistinta", categoria: categorias.nombreCategoriaOrigen || null });
            }

            // Ausentes = null = se conserva lo guardado (clientes que no envían estos campos).
            const {prevision, comentario} = leerCamposOpcionalesReserva(req.body, {esActualizacion: true});
            // Tipo ausente = null = se conserva el guardado; pasaporte/DNI se validan y limpian.
            const documento = leerDocumentoPaciente(req.body, {esActualizacion: true});

            const resultadoQuery = await claseReservaPaciente.actualizarReserva(nombrePaciente, apellidoPaciente, documento.rut, telefono, email, fechaInicio, horaInicio, fechaFinalizacion, horaFinalizacion,monto_reserva, motivo_reserva, estadoReserva, id_profesional, id_reserva, prevision, comentario, documento.tipo_documento);

            if (resultadoQuery.affectedRows > 0) {
                const correoNormalizado = email && String(email).trim() ? String(email).trim() : null;

                if (correoNormalizado) {
                    try {
                        await NotificacionAgendamiento.enviarCorreoActualizacionReserva({
                            to: correoNormalizado,
                            nombreProfesional,
                            nombrePaciente,
                            apellidoPaciente,
                            rut,
                            telefono,
                            fechaInicio,
                            horaInicio,
                            fechaFinalizacion,
                            horaFinalizacion,
                            monto_reserva,
                            motivo_reserva,
                            estadoReserva,
                            id_reserva
                        });
                    } catch (err) {
                        console.error("[MAIL] Error actualización:", err.message);
                    }
                }

                NotificacionAgendamiento.enviarCorreoConfirmacionEquipo({
                    nombreProfesional,
                    nombrePaciente,
                    apellidoPaciente,
                    fechaInicio,
                    horaInicio,
                    monto_reserva,
                    motivo_reserva,
                    accion: "ACTUALIZADA",
                    id_reserva
                }).catch(err => {
                    console.error("[MAIL EQUIPO] Error actualización:", err.message);
                });

                notificacionActualizacionAgendamiento({
                    telefono,
                    nombre: nombrePaciente,
                    nombreProfesional : nombreProfesional,
                    motivo_reserva : motivo_reserva,
                    apellido: apellidoPaciente,
                    fecha: fechaInicio,
                    hora: horaInicio,
                    id_reserva
                }).catch(err => {
                    console.error("[WSP] Error actualización:", err.message);
                });


                const claseProfesionales = new Profesionales();
                const correoEnArray = await claseProfesionales.seleccionarCorreoEspecificoPorProfesional(id_profesional);
                const correoDelProfesional = correoEnArray[0].correoContacto;
                // El NOMBRE nombre del profesional se toma de la base y solo se usa el del body
                // como respaldo: el front no siempre lo envia y el correo llegaba sin el.
                const nombreProfesionalCorreo = correoEnArray[0].nombreProfesional || nombreProfesional;
                let nombreDelPaciente = nombrePaciente + " " + apellidoPaciente;

                enviarCorreoProfesionalesActualizacion(
                    correoDelProfesional,
                    nombreProfesionalCorreo,
                    nombreDelPaciente,
                    fechaInicio,
                    horaInicio,
                    { id_reserva, nombrePaciente, apellidoPaciente, fechaFinalizacion, horaFinalizacion }
                ).catch(err => {
                    console.error("[MAIL] Error:", err.message);
                });

                return res.status(200).json({message: true});
            } else {
                return res.status(200).json({message: false});
            }

        } catch (err) {
            return responderErrorReserva(res, err);
        }
    }


    static async seleccionarReservaEspecifica(req, res) {
        try {

            const {id_reserva} = req.body;
            console.log(id_reserva);

            if (!id_reserva) {
                return res.status(404).send({message: 'sindata'})
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.seleccionarFichasReservadasEspecifica(id_reserva);

            if (resultadoQuery) {
                return res.status(200).json(resultadoQuery);
            } else {
                return res.status(200).json({message: "sindata"});
            }

        } catch (err) {
            res.status(400).send({
                message: err.message
            })
        }
    }


    static async eliminarReserva(req, res) {
        try {
            const {id_reserva} = req.body;
            console.log(id_reserva);

            if (!id_reserva) {
                return res.status(404).send({message: 'sindata'})
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.eliminarReservaPaciente(id_reserva);

            if (resultadoQuery.affectedRows > 0) {
                return res.status(200).json({message: true});
            } else {
                return res.status(200).json({message: false});
            }

        } catch (err) {
            res.status(400).send({
                message: err.message
            })
        }
    }


    static async seleccionarReservados(req, res) {
        try {
            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.seleccionarFichasReservadas();

            if (Array.isArray(resultadoQuery)) {
                return res.status(200).json(resultadoQuery);
            } else {
                return res.status(400).json({message: "sindata"});
            }
        } catch (err) {
            res.status(400).send({
                message: err.message
            })
        }
    }


    static async insertarReservaPaciente(req, res) {
        try {
            const{
                nombrePaciente,
                apellidoPaciente,
                nombreProfesional,
                rut,
                telefono,
                email,
                fechaInicio,
                horaInicio,
                fechaFinalizacion,
                horaFinalizacion,
                monto_reserva,
                motivo_reserva,
                estadoReserva,
                id_profesional,
                origen,
                token_aceptacion

            } = req.body;

            const correoNormalizado = email && String(email).trim() ? String(email).trim() : null;

            if (!nombrePaciente || !apellidoPaciente || !rut || !telefono || !fechaInicio || !horaInicio || !fechaFinalizacion || !horaFinalizacion || !monto_reserva || !motivo_reserva || !estadoReserva || !id_profesional) {
                return res.status(400).send({message: "sindata"})
            }

            // Opcionales: vacíos o ausentes quedan como 'No indicado'.
            const {prevision, comentario} = leerCamposOpcionalesReserva(req.body);
            // RUT, pasaporte o DNI: el tipo queda guardado con la reserva.
            const documento = leerDocumentoPaciente(req.body);

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.insertarReservaPaciente(
                nombrePaciente,
                apellidoPaciente,
                documento.rut,
                telefono,
                correoNormalizado,
                fechaInicio,
                horaInicio,
                fechaFinalizacion,
                horaFinalizacion,
                monto_reserva,
                motivo_reserva,
                estadoReserva,
                id_profesional,
                prevision,
                comentario,
                documento.tipo_documento)

            if (resultadoQuery.affectedRows > 0) {
                // Une la aceptación de la política de privacidad (registrada antes por la página
                // pública) con esta reserva y el paciente. Nunca lanza: la reserva no se pierde.
                await vincularAceptacionConReserva(token_aceptacion, resultadoQuery.insertId, documento.rut);

                if (correoNormalizado) {
                    try {
                        // Se reenvian monto y motivo al servicio de correo
                        // para que puedan mostrarse en la notificacion al paciente.
                        await NotificacionAgendamiento.enviarCorreoConfirmacionReserva({
                            to: correoNormalizado,
                            nombreProfesional,
                            nombrePaciente,
                            apellidoPaciente,
                            rut,
                            telefono,
                            fechaInicio,
                            horaInicio,
                            fechaFinalizacion,
                            horaFinalizacion,
                            monto_reserva,
                            motivo_reserva,
                            estadoReserva,
                            id_reserva: resultadoQuery.insertId
                        });
                    } catch (err) {
                        console.error("[MAIL] Error:", err.message);
                    }
                }


                NotificacionAgendamiento.enviarCorreoConfirmacionEquipo({
                    nombreProfesional,
                    nombrePaciente,
                    apellidoPaciente,
                    fechaInicio,
                    horaInicio,
                    monto_reserva,
                    motivo_reserva,
                    accion: "AGENDADA",
                    origen: origen === "web" || origen === "mercadopago" ? origen : "dashboard",
                    id_reserva: resultadoQuery.insertId
                }).catch(err => {
                    console.error("[MAIL EQUIPO] Error:", err.message);
                });

                notificacionAgendamiento({
                    telefono,
                    nombre: nombrePaciente,
                    apellido: apellidoPaciente,
                    nombreProfesional : nombreProfesional,
                    motivo_reserva : motivo_reserva,
                    fecha: fechaInicio,
                    hora: horaInicio,
                    id_reserva: resultadoQuery.insertId
                }).catch(err => {
                    console.error("[WSP] Error:", err.message);
                });

                // NICODEX: la reserva YA quedó creada arriba. Una falla al notificar al
                // profesional (agenda inexistente, sin correo, servicio de mail caido)
                // no debe devolver 500: el usuario creeria que fallo y volveria a
                // agendar, duplicando la hora. La notificacion va protegida.
                try {
                    const claseProfesionales = new Profesionales();
                    const correoEnArray = await claseProfesionales.seleccionarCorreoEspecificoPorProfesional(id_profesional);
                    const correoDelProfesional = correoEnArray?.[0]?.correoContacto;
                    // El nombre del profesional se toma de la base y solo se usa el del body
                    // como respaldo: el front no siempre lo envia y el correo llegaba sin el.
                    const nombreProfesionalCorreo = correoEnArray?.[0]?.nombreProfesional || nombreProfesional;
                    let nombreDelPaciente = nombrePaciente + " " + apellidoPaciente;

                    if (correoDelProfesional) {
                        enviarCorreoProfesionales(
                            correoDelProfesional,
                            nombreProfesionalCorreo,
                            nombreDelPaciente,
                            fechaInicio,
                            horaInicio,
                            { id_reserva: resultadoQuery.insertId, nombrePaciente, apellidoPaciente, fechaFinalizacion, horaFinalizacion }
                            ).catch(err => {
                            console.error("[MAIL] Error:", err.message);
                        });
                    }
                } catch (error) {
                    console.error("[RESERVAS] Notificacion al profesional fallo (la reserva ya quedó creada):", error.message);
                }
                return res.status(200).send({message: true})
            } else {
                return res.status(200).send({message: false})
            }

        } catch (error) {
            return responderErrorReserva(res, error);
        }
    }



    //FUNCION PARA INSERTAR PACIENTE Y FICHAS SEGUN SI EXITES O NO PREVIAMENTE INGRESADOS, RUT MANDA.
    // ===========> ESTA FUNCION ESTA RESERVADA PARA CUANDO LOS CLIENTES QUIEREN EL INGRESO AUTOMATICO DESDE LA RESERVA , ES DECIR QUE LOS PACIENTES SE AUTOINGRESEN SOLOS DESDE LA PAGINA
    static async insertarReservaPacienteFicha(req, res) {
        try {
            const {
                nombrePaciente,
                apellidoPaciente,
                rut,
                telefono,
                email,
                fechaInicio,
                horaInicio,
                fechaFinalizacion,
                horaFinalizacion,
                estadoReserva,
                id_profesional
            } = req.body;

            // Sin req.body en el log: trae RUT, teléfono y correo (Ley 21.719)
            const correoNormalizado = email && String(email).trim() ? String(email).trim() : null;

            if (!nombrePaciente || !apellidoPaciente || !rut || !telefono || !fechaInicio || !horaInicio || !fechaFinalizacion || !horaFinalizacion || !estadoReserva || !id_profesional) {
                return res.status(400).send({message: "sindata"})
            }


            let nombre = nombrePaciente;
            let apellido = apellidoPaciente;
            let nacimiento = null;
            let sexo = null;
            let prevision_id = 0;
            let correo = null;
            let direccion = null;
            let pais = 'chile';



            const clasePacientes = new Pacientes();
            const respuestaBackendPaciente = await clasePacientes.insertPacientemp(nombre,apellido,rut,nacimiento,sexo,prevision_id,telefono,correo,direccion,pais,null,null,null,null,null,null,null,null);

            if (respuestaBackendPaciente.affectedRows > 0) {
                console.log("Paciente ingresado correctamente desde reserva");

            }else if (respuestaBackendPaciente.duplicado === true) {
                console.log("Error al ingresar paciente desde reserva : Paciente ya existe");

            }




            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.insertarReservaPaciente(nombrePaciente, apellidoPaciente, rut, telefono, correoNormalizado, fechaInicio, horaInicio, fechaFinalizacion, horaFinalizacion, estadoReserva, id_profesional)

            if (resultadoQuery.affectedRows > 0) {
                if (correoNormalizado) {
                    try {
                        await NotificacionAgendamiento.enviarCorreoConfirmacionReserva({
                            to: correoNormalizado,
                            nombrePaciente,
                            apellidoPaciente,
                            rut,
                            telefono,
                            fechaInicio,
                            horaInicio,
                            fechaFinalizacion,
                            horaFinalizacion,
                            estadoReserva,
                            id_reserva: resultadoQuery.insertId
                        });
                    } catch (err) {
                        console.error("[MAIL] Error:", err.message);
                    }
                }

                NotificacionAgendamiento.enviarCorreoConfirmacionEquipo({
                    nombrePaciente,
                    apellidoPaciente,
                    fechaInicio,
                    horaInicio,
                    accion: "AGENDADA",
                    origen: "web",
                    id_reserva: resultadoQuery.insertId
                }).catch(err => {
                    console.error("[MAIL EQUIPO] Error:", err.message);
                });

                notificacionAgendamiento({
                    telefono,
                    nombre: nombrePaciente,
                    apellido: apellidoPaciente,
                    fecha: fechaInicio,
                    hora: horaInicio,
                    id_reserva: resultadoQuery.insertId
                }).catch(err => {
                    console.error("[WSP] Error:", err.message);
                });


                const correoPruebas = `desarrollo.native.code@gmail.com`;
                const nombreProfesional = `dr pruebitas`;

                enviarCorreoProfesionales(correoPruebas, nombreProfesional).catch(err => {
                    console.error("[MAIL PROFESIONAL] Error:", err.message);
                });

                return res.status(200).send({message: true})
            } else {
                return res.status(200).send({message: false})
            }

        } catch (error) {
            return responderErrorReserva(res, error);
        }
    }






    static async seleccionarReservaSegunId_Profesional(req, res) {
        try {
            const {id_profesional} = req.body;
            console.log(id_profesional);

            if (!id_profesional) {
                return res.status(400).send({message: 'sindata'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.seleccionarFichasReservadas_id_profesional(id_profesional)

            if (resultadoQuery) {
                return res.status(200).json(resultadoQuery);
            } else {
                return res.status(400).send({message: 'sindata'});
            }
        } catch (error) {
            console.log(error);
            return res.status(400).send({message: error.message});
        }
    }











    static async insertarReservasMultiples(req, res) {
        try {
            const{
                nombrePaciente,
                apellidoPaciente,
                nombreProfesional,
                rut,
                telefono,
                email,
                fechaInicio,
                horaInicio,
                fechaFinalizacion,
                horaFinalizacion,
                monto_reserva,
                motivo_reserva,
                estadoReserva,
                id_profesional,
                origen
            } = req.body;

            console.log("-------------------------------------------------------------------")
            console.log(" FUNCIONALIDAD INSERTAR-RESERVA-MULTIPLE")
            console.log("-------------------------------------------------------------------")
            console.log("SE PROCEDE CON EL CONTROLLADOR DE UNA RESERVA INDIVIDUAL ===> FUNCIONALIDAD INSERTAR-RESERVA-MULTIPLE")
            console.log("-------------------------------------------------------------------")
            // Sin req.body en el log: trae RUT, teléfono y correo (Ley 21.719)
            console.log("-------------------------------------------------------------------")
            console.log(" ")

            const correoNormalizado = email && String(email).trim() ? String(email).trim() : null;

            if (!nombrePaciente || !apellidoPaciente || !rut || !telefono || !fechaInicio || !horaInicio || !fechaFinalizacion || !horaFinalizacion || !monto_reserva || !motivo_reserva || !estadoReserva || !id_profesional) {
                return res.status(400).send({message: "sindata"})
            }

            // Opcionales: vacíos o ausentes quedan como 'No indicado'.
            const {prevision, comentario} = leerCamposOpcionalesReserva(req.body);
            // RUT, pasaporte o DNI: el tipo queda guardado con la reserva.
            const documento = leerDocumentoPaciente(req.body);

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.insertarReservaPaciente(
                nombrePaciente,
                apellidoPaciente,
                documento.rut,
                telefono,
                correoNormalizado,
                fechaInicio,
                horaInicio,
                fechaFinalizacion,
                horaFinalizacion,
                monto_reserva,
                motivo_reserva,
                estadoReserva,
                id_profesional,
                prevision,
                comentario,
                documento.tipo_documento)

            if (resultadoQuery.affectedRows > 0) {
                NotificacionAgendamiento.enviarCorreoConfirmacionEquipo({
                    nombreProfesional,
                    nombrePaciente,
                    apellidoPaciente,
                    fechaInicio,
                    horaInicio,
                    monto_reserva,
                    motivo_reserva,
                    accion: "AGENDADA",
                    origen: origen === "web" || origen === "mercadopago" ? origen : "dashboard",
                    id_reserva: resultadoQuery.insertId
                }).catch(err => {
                    console.error("[MAIL EQUIPO] Error:", err.message);
                });

                const claseProfesionales = new Profesionales();
                const correoEnArray = await claseProfesionales.seleccionarCorreoEspecificoPorProfesional(id_profesional);
                const correoDelProfesional = correoEnArray[0].correoContacto;
                // El nombre del profesional se toma de la base y solo se usa el del body
                // como respaldo: el front no siempre lo envia y el correo llegaba sin el.
                const nombreProfesionalCorreo = correoEnArray[0].nombreProfesional || nombreProfesional;
                let nombreDelPaciente = nombrePaciente + " " + apellidoPaciente;

                enviarCorreoProfesionales(
                    correoDelProfesional,
                    nombreProfesionalCorreo,
                    nombreDelPaciente,
                    fechaInicio,
                    horaInicio,
                    { id_reserva: resultadoQuery.insertId, nombrePaciente, apellidoPaciente, fechaFinalizacion, horaFinalizacion }
                ).catch(err => {
                    console.error("[MAIL] Error:", err.message);
                });
                return res.status(200).send({message: true})
            } else {
                return res.status(200).send({message: false})
            }

        } catch (error) {
            return responderErrorReserva(res, error);
        }
    }


    // Lápiz del Panel de Reservaciones: cambia SOLO el comentario de la cita.
    static async actualizarComentarioReserva(req, res) {
        try {
            const {id_reserva} = req.body;
            const id = Number(id_reserva);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).send({message: 'sindata'});
            }

            const comentario = normalizarComentarioReserva(req.body?.comentario);

            const claseReservaPaciente = new ReservaPacientes();
            const resultadoQuery = await claseReservaPaciente.actualizarComentario(comentario, id);

            if (resultadoQuery.affectedRows > 0) {
                // Bitácora: quién y sobre qué cita. El texto no se registra porque
                // puede contener datos de salud.
                console.info("[AUDITORIA] reserva.comentario.actualizado", {
                    id_reserva: id,
                    usuario: req.sesionClerk?.sub ?? null,
                    fecha: new Date().toISOString(),
                });
                return res.status(200).json({message: true, comentario});
            } else {
                return res.status(404).json({message: false});
            }

        } catch (error) {
            return responderErrorReserva(res, error);
        }
    }


    // Panel financiero: distribución de reservas por previsión en un período.
    static async estadisticaPorPrevision(req, res) {
        try {
            const {fechaInicio, fechaFinalizacion} = req.body;

            if (!esFechaCivilValida(fechaInicio) || !esFechaCivilValida(fechaFinalizacion)) {
                return res.status(400).send({message: 'sindata'});
            }

            // Fechas civiles AAAA-MM-DD: compararlas como texto equivale a compararlas en el calendario.
            if (fechaInicio > fechaFinalizacion) {
                return res.status(400).send({message: 'rango-invalido'});
            }

            const claseReservaPaciente = new ReservaPacientes();
            const filas = await claseReservaPaciente.contarReservasPorPrevision(fechaInicio, fechaFinalizacion);
            const {total, distribucion} = calcularDistribucionPrevision(Array.isArray(filas) ? filas : []);

            return res.status(200).json({fechaInicio, fechaFinalizacion, total, distribucion});

        } catch (error) {
            console.error(error);
            return res.status(500).send({message: 'error'});
        }
    }

    // NICODEX: PASO FINAL DEL FLUJO POR ATENCIONES (paciente anonimo, sin eleccion
    // de profesional). Recibe { id_tarifaProfesional, fecha, horaInicio, nombre,
    // apellido, rut, telefono, email }. La tarifa es el contrato: duracion,
    // categoria, precio y servicio se releen de la BD y NADA de esos datos se
    // acepta desde el cliente. Recorre las agendas activas de la categoria
    // ordenadas por carga del dia (services/asignacionAgendas.js) y asigna la
    // primera libre dentro de su lock individual (GET_LOCK), el mismo mecanismo
    // atomico del flujo administrativo: dos pacientes simultaneos nunca comparten
    // cupo. La disponibilidad presentada en el frontend es solo informativa: la
    // validacion definitiva vive aqui, y si una agenda se ocupó mientras el
    // paciente llenaba sus datos se intenta la siguiente. Si ninguna esta libre
    // responde 409 "conflicto" y el paciente elige otro horario. Tras asegurar la
    // reserva: registra/identifica al paciente y ejecuta las notificaciones
    // existentes, ambas etapas protegidas para no invalidar la reserva ya creada.
    static async insertarReservaAtencionController(req, res) {
        try {
            const {
                id_tarifaProfesional,
                fecha,
                horaInicio,
                nombre,
                apellido,
                rut,
                telefono,
                email,
            } = req.body;

            const formatoHora = /^\d{2}:\d{2}$/;
            if (!id_tarifaProfesional || !esFechaCivilValida(fecha) || !formatoHora.test(String(horaInicio ?? ""))) {
                return res.status(400).json({ success: false, message: "sindata" });
            }
            if (!nombre?.trim() || !apellido?.trim() || !rut?.trim() || !telefono?.trim()) {
                return res.status(400).json({ success: false, message: "sindata" });
            }

            // No se permite reservar en fechas pasadas ni en dias sin atencion
            // (domingos: misma regla que el calendario publico y la disponibilidad).
            const hoyChile = hoyClinica();
            if (fecha < hoyChile) {
                return res.status(422).json({ success: false, message: "fechaPasada" });
            }
            if (!esDiaHabil(fecha)) {
                return res.status(422).json({ success: false, message: "diaNoHabil" });
            }

            // Documento y celular se validan y normalizan aqui, no se confia en el
            // front: en la BD quedan siempre iguales (RUT sin puntos ni guion,
            // pasaporte/DNI en mayusculas, celular "+569..."), asi un mismo paciente
            // no aparece duplicado por como lo escribio.
            let documento;
            try {
                documento = leerDocumentoPaciente(req.body);
            } catch (error) {
                const codigo = mensajeErrorDocumento(error);
                if (codigo) return res.status(422).json({ success: false, message: codigo });
                throw error;
            }
            const numeroDocumento = documentoNormalizado(documento.tipo_documento, documento.rut);
            if (!numeroDocumento) {
                return res.status(422).json({ success: false, message: documento.tipo_documento === "rut" ? "rutInvalido" : "documento-invalido" });
            }
            const celular = normalizarCelularChile(telefono);
            if (!celular) {
                return res.status(422).json({ success: false, message: "telefonoInvalido" });
            }

            // La tarifa es el contrato: la consulta valida que tarifa, categoria y
            // servicio esten activos y trae duracion, categoria, precio y servicio.
            const claseTarifas = new Tarifas_profesional();
            const filasTarifa = await claseTarifas.seleccionarTarifasProfesionalesConNombresPor_id_profesional(id_tarifaProfesional);
            if (!Array.isArray(filasTarifa) || filasTarifa.length === 0) {
                return res.status(404).json({ success: false, message: "tarifaNoEncontrada" });
            }
            const tarifa = filasTarifa[0];
            const duracionMin = Number(tarifa.duracion_min);
            const idCategoriaReserva = Number(tarifa.idCategoriaAtencion);
            const nombreServicio = tarifa.nombreServicio || `Atencion de categoria ${idCategoriaReserva}`;
            const montoReserva = String(tarifa.precio ?? "0");

            const [h, m] = horaInicio.split(":").map(Number);
            const inicioMin = h * 60 + m;
            const finMin = inicioMin + duracionMin;
            // Mismo horario que la disponibilidad publica y la agenda del dashboard (08:00-23:00):
            // el bloque completo del tratamiento debe caber dentro de la jornada.
            if (inicioMin < APERTURA_MIN || finMin > CIERRE_MIN) {
                return res.status(422).json({ success: false, message: "fueraDeHorario" });
            }
            // La hora de HOY ya paso (zona de la clinica).
            if (fecha === hoyChile && inicioMin < minutosActualesClinica()) {
                return res.status(422).json({ success: false, message: "horaPasada" });
            }
            const horaFinalizacion = `${String(Math.floor(finMin / 60)).padStart(2, "0")}:${String(finMin % 60).padStart(2, "0")}:00`;

            const claseProfesionales = new Profesionales();
            const agendas = await claseProfesionales.seleccionarAgendasPorCategoria(idCategoriaReserva);
            if (!Array.isArray(agendas) || agendas.length === 0) {
                return res.status(409).json({ success: false, message: "conflicto" });
            }

            // Estrategia de asignacion: balanceo por carga del dia. La agenda con
            // menos reservas activas esa fecha entra primero; a igualdad, el id
            // menor. La ocupacion tambien restringe horarios, pero los bloqueos no
            // cuentan como carga.
            const ocupacion = await claseProfesionales.seleccionarOcupacionPorCategoriaYFecha(idCategoriaReserva, fecha);
            const ordenadas = ordenarAgendasPorCarga(agendas, ocupacion);

            const claseReservas = new ReservaPacientes();
            const paciente = {
                nombrePaciente: nombre.trim(),
                apellidoPaciente: apellido.trim(),
                rut: numeroDocumento,
                tipo_documento: documento.tipo_documento,
                telefono: celular,
                email: String(email ?? "").trim() || null,
            };

            for (const agenda of ordenadas) {
                const intento = await claseReservas.reservarAtencionEnAgenda({
                    id_profesional: agenda.id_profesional,
                    fecha,
                    horaInicio: `${horaInicio}:00`,
                    horaFinalizacion,
                    ...paciente,
                    monto_reserva: montoReserva,
                    motivo_reserva: nombreServicio,
                    id_tarifaProfesional: id_tarifaProfesional,
                    nombre_prestacion: nombreServicio,
                });

                if (intento.insertado) {
                    // La reserva ya está asegurada (lock + validacion + insert
                    // atomicos sobre la agenda). Paciente y notificaciones van
                    // protegidos: fallar aqui no puede responder 500, el paciente
                    // creeria que fallo y volveria a agendar, duplicando la hora.
                    await registrarPacienteDeReservaAtencion(paciente);
                    await notificarReservaPorAtencion({
                        reserva: {
                            id_reserva: intento.insertId,
                            fechaInicio: fecha,
                            fechaFinalizacion: fecha,
                            horaInicio: `${horaInicio}:00`,
                            horaFinalizacion,
                            monto_reserva: montoReserva,
                            motivo_reserva: nombreServicio,
                        },
                        paciente,
                        agenda,
                    });

                    return res.status(200).json({
                        success: true,
                        message: true,
                        data: {
                            id_reserva: intento.insertId,
                            id_profesional: agenda.id_profesional,
                            nombreProfesional: agenda.nombreProfesional,
                            nombreServicio,
                            duracionMin,
                            montoReserva,
                            fecha,
                            horaInicio,
                        },
                    });
                }
            }

            return res.status(409).json({ success: false, message: "conflicto" });
        } catch (error) {
            console.error("[RESERVAS] insertarReservaAtencion:", error.message);
            return res.status(500).json({ success: false, message: "serverError" });
        }
    }

}