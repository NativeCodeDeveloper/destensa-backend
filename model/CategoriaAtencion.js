import DataBase from "../config/Database.js";

export default class CategoriaAtencion{
    constructor(){
    }

    //CRUD COMPLETO CATEGORIAS ATENCION
    //INSERTAR NUEVA CATEGORIA
    async insertarCategoriaAtencion(descripcionCategoria){
        try {
            const conexion = await DataBase.getInstance();
            const query = `INSERT INTO categoriaAtencion (descripcionCategoria) VALUES (?)`;
            const params = [descripcionCategoria];
            return await conexion.ejecutarQuery(query, params);
        }catch (error) {
            console.log(error);
            throw error;
        }
    }

    //SELECCIONAR TODAS LAS CATEGORIAS
    async seleccionarCategoriasAtencion(){
        try {
            const conexion = await DataBase.getInstance();
            const query = `SELECT * FROM categoriaAtencion WHERE estado <> 0`;
            return await conexion.ejecutarQuery(query);
        }catch (error) {
            console.log(error);
            throw error;
        }
    }


    //SELECCIONAR POR ID
    async seleccionarCategoriaPorId(idCategoriaAtencion){
        try {
            const conexion = await DataBase.getInstance();
            const query = `SELECT * FROM categoriaAtencion WHERE idCategoriaAtencion = ? AND estado <> 0`;
            const params= [idCategoriaAtencion];
            return await conexion.ejecutarQuery(query,params);
        }catch (error) {
            console.log(error);
            throw error;
        }
    }



    //ACTUALIZAR CATEGORIA
    async actualizarCategoriaAtencion(
        idCategoriaAtencion,
        descripcionCategoria
    ){
        try {
            const conexion = await DataBase.getInstance();
            const query = `UPDATE categoriaAtencion SET descripcionCategoria = ? WHERE idCategoriaAtencion = ?`;
            const params= [descripcionCategoria,idCategoriaAtencion];
            return await conexion.ejecutarQuery(query,params);
        }catch (error) {
            console.log(error);
            throw error;
        }
    }

    //ELIMINAR CATEGORIA
    async eliminarCategoriaAtencion(idCategoriaAtencion){
        try {
            const conexion = await DataBase.getInstance();
            const query = `UPDATE categoriaAtencion SET estado = 0 WHERE idCategoriaAtencion = ?`;
            const params= [idCategoriaAtencion]
            return await conexion.ejecutarQuery(query,params);
        }catch (error) {
            console.log(error);
            throw error;
        }
    }
}