/* Celular chileno de la reserva pública.
 *
 * En la BD queda SIEMPRE como "+569XXXXXXXX", lo haya escrito el paciente como
 * "9 1234 5678", "+56 9 1234-5678", "56912345678" o "0912345678". Un mismo
 * formato evita duplicados del mismo paciente y es el que esperan los
 * recordatorios por WhatsApp. Misma regla que el front
 * (src/lib/paginaPublica/celular.js). Solo móviles chilenos: 9 dígitos desde el 9. */

const CELULAR_MOVIL = /^9\d{8}$/;

/** "+569XXXXXXXX" o null si no es un celular chileno válido. */
export function normalizarCelularChile(valor) {
    let digitos = String(valor ?? "").replace(/\D/g, "");
    if (digitos.startsWith("56") && digitos.length > 9) digitos = digitos.slice(2);
    if (digitos.startsWith("0")) digitos = digitos.slice(1);
    return CELULAR_MOVIL.test(digitos) ? `+56${digitos}` : null;
}
