// ============================================
// SCRIPT.JS - Página Principal Actualizada
// ============================================

function escaparPublicoDenis(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
}

// 1. DATOS INICIALES
let barberos = []; // Se llenará desde Supabase
let horariosDisponibles = []; // Horarios en filas (8:00 - 19:00)

let solicitudBarberos = 0;

// 2. CONFIGURACIÓN SUPABASE
const _supabase = supabase.createClient(DENIS_CONFIG.url, DENIS_CONFIG.clavePublica, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'denis-publico'
    }
});

let turnosReservados = [];
let serviciosSeleccionados = [];

// Variable global para fecha seleccionada en la tabla
let fechaSeleccionadaTabla = null;

// Variable para almacenar turnos para la tabla
let turnosParaTabla = [];
let solicitudTabla = 0;
let solicitudHorarios = 0;

// 3. FUNCIONES DE LOCALSTORAGE (MÁS CONFIABLE QUE COOKIES)
function guardarTelefono(telefono) {
    localStorage.setItem('telefonoCliente', telefono);
}

function obtenerTelefono() {
    return localStorage.getItem('telefonoCliente');
}

function eliminarTelefono() {
    localStorage.removeItem('telefonoCliente');
}

// 4. FUNCIONES DE VALIDACIÓN DE FECHA/HORA - COMPLETAMENTE CORREGIDAS
function validarFechaHora(fecha, hora) {
    if (!fecha || !hora) return false;
    
    // Crear fecha seleccionada en hora local
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const [hHora, mHora] = hora.split(':').map(Number);
    
    const fechaSeleccionada = new Date(anio, mes - 1, dia, hHora, mHora, 0);
    const ahora = new Date();
    
    return fechaSeleccionada > ahora;
}

function obtenerHoraActual() {
    const ahora = new Date();
    const horas = ahora.getHours().toString().padStart(2, '0');
    const minutos = ahora.getMinutes().toString().padStart(2, '0');
    return horas + ':' + minutos;
}

function obtenerFechaActual() {
    const hoy = new Date();
    const año = hoy.getFullYear();
    const mes = (hoy.getMonth() + 1).toString().padStart(2, '0');
    const dia = hoy.getDate().toString().padStart(2, '0');
    return `${año}-${mes}-${dia}`;
}

function formatearFechaParaTabla(fechaStr) {
    const [anio, mes, dia] = fechaStr.split('-').map(Number);
    const fecha = new Date(anio, mes - 1, dia);
    
    const diasSemana = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
    const diaSemana = diasSemana[fecha.getDay()];
    
    const diaFormateado = fecha.getDate().toString().padStart(2, '0');
    const mesFormateado = (fecha.getMonth() + 1).toString().padStart(2, '0');
    
    return `${diaSemana} ${diaFormateado}/${mesFormateado}`;
}

function esDiaLaborable(fecha) {
    if (!fecha) return true;
    const diaSemana = fecha.getDay();
    return diaSemana !== 0;
}

function obtenerNombreDia(fecha) {
    const diasSemana = ['DOMINGO', 'LUNES', 'MARTES', 'MIÉRCOLES', 'JUEVES', 'VIERNES', 'SÁBADO'];
    return diasSemana[fecha.getDay()];
}

function esHoy(fecha) {
    if (!fecha) return false;
    const hoy = new Date();
    const fechaComparar = new Date(fecha);
    return hoy.getFullYear() === fechaComparar.getFullYear() &&
           hoy.getMonth() === fechaComparar.getMonth() &&
           hoy.getDate() === fechaComparar.getDate();
}

function esHorarioPasado(fecha, hora) {
    if (!fecha || !hora) return false;
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const [hHora, mHora] = hora.split(':').map(Number);
    const fechaHoraSeleccionada = new Date(anio, mes - 1, dia, hHora, mHora, 0);
    const ahora = new Date();
    return fechaHoraSeleccionada < ahora;
}

function mostrarDebugFechas() {
    console.log("=== DEBUG FECHAS ===");
    console.log("Fecha seleccionada en tabla:", fechaSeleccionadaTabla);
    console.log("Fecha actual:", new Date());
    console.log("Es hoy?", esHoy(fechaSeleccionadaTabla));
    console.log("Es día laborable?", esDiaLaborable(fechaSeleccionadaTabla));
    console.log("Turnos cargados para tabla:", turnosParaTabla ? turnosParaTabla.length : 0);
    console.log("Barberos disponibles:", barberos.filter(b => b.disponible).length);
    console.log("Horarios generados:", horariosDisponibles.length);
}

// 5. INICIALIZACIÓN MEJORADA
document.addEventListener('DOMContentLoaded', async function () {
    console.log("=== 🚀 INICIANDO PÁGINA ===");
    
    const telefonoGuardado = obtenerTelefono();
    
    if (telefonoGuardado) {
        const telefonoInput = document.getElementById('telefono');
        if (telefonoInput) {
            telefonoInput.value = telefonoGuardado;
        }
    }
    
    await cargarBarberosDesdeNube();
    inicializarFecha();
    cargarHorarios();
    cargarCheckboxServicios();
    
    if (telefonoGuardado) {
        await cargarTurnosDesdeNube();
    } else {
        mostrarMensajeInicial();
    }
    
    await cargarTablaDisponibilidad();
    mostrarInfoTelefono();
    configurarEventos();
    configurarSuscripcionesRealtime();
    agregarDebugConsole();
    
    console.log("=== ✅ PÁGINA INICIALIZADA CORRECTAMENTE ===");
});

// 6. FUNCIONES DE CARGA DE BARBEROS
async function cargarBarberosDesdeNube() {
    const solicitud = ++solicitudBarberos;
    
    try {
        const { data: barberosDB, error } = await _supabase
            .rpc('denis_personal_con_fotos');
        if (solicitud !== solicitudBarberos) return;
        
        if (error) {
            console.error('❌ Error cargando barberos:', error);
            mostrarMensaje('Error al cargar barberos', 'error');
            return;
        }
        
        console.log("✅ Barberos recibidos:", barberosDB);
        
        barberos = barberosDB.map(b => ({
            id: b.id,
            nombre: b.nombre || "Sin nombre",
            especialidad: b.especialidad || "Corte y barba",
            disponible: b.activo === true && (b.servicios?.length ?? 0) > 0,
            tipo: b.tipo || "Barbero",
            fotoVersion: b.foto_version,
            servicios: b.servicios || [],
            iniciales: b.nombre ? b.nombre.charAt(0).toUpperCase() : "B"
        }));
        
        renderizarBarberos();
        actualizarContadorDisponibles();
        cargarSelectBarberos();
        
    } catch (error) {
        console.error("❌ Error en cargarBarberosDesdeNube:", error);
        mostrarMensaje("Error al cargar barberos", "error");
    }
}

// 7. FUNCIÓN PARA CARGAR TURNOS
async function cargarTurnosDesdeNube() {
    try {
        console.log("🔄 Iniciando carga de turnos...");
        
        let telefono = '';
        const telefonoInput = document.getElementById('telefono');
        
        if (telefonoInput && telefonoInput.value.trim()) {
            telefono = telefonoInput.value.trim();
            guardarTelefono(telefono);
        } else {
            telefono = obtenerTelefono();
            if (telefono && telefonoInput && !telefonoInput.value) {
                telefonoInput.value = telefono;
            }
        }
        
        if (!telefono) {
            mostrarMensajeInicial();
            return;
        }
        
        
        const { data, error } = await _supabase
            .rpc('denis_mis_turnos', {p_telefono: telefono});

        if (error) {
            console.error('❌ Error cargando turnos:', error);
            mostrarMensaje('Error al cargar turnos', 'error');
            return;
        }

        console.log("✅ Turnos recibidos:", data ? data.length : 0);
        turnosReservados = data || [];
        renderizarTurnos();
        
    } catch (error) {
        console.error("❌ Error en cargarTurnosDesdeNube:", error);
    }
}

function mostrarMensajeInicial() {
    const container = document.getElementById('turnos-container');
    const telefonoGuardado = obtenerTelefono();
    
    if (container) {
        let mensaje = '';
        
        if (telefonoGuardado) {
            mensaje = `No tienes turnos reservados con el teléfono: ${telefonoGuardado}`;
        } else {
            mensaje = 'Reserva tu primer turno para comenzar';
        }
        
        container.innerHTML = `
            <div class="sin-turnos">
                <i class="fas fa-calendar-plus"></i>
                <p>${escaparPublicoDenis(mensaje)}</p>
            </div>
        `;
    }
}

// ============================================
// FUNCIONES PARA NUEVA TABLA DE DISPONIBILIDAD
// (BARBEROS vs HORARIOS)
// ============================================

async function cargarTablaDisponibilidad() {
    console.log("📊 Cargando tabla de disponibilidad (BARBEROS vs HORARIOS)...");
    
    if (barberos.length === 0) {
        await cargarBarberosDesdeNube();
    }
    
    if (!fechaSeleccionadaTabla) {
        fechaSeleccionadaTabla = new Date();
        fechaSeleccionadaTabla.setHours(0, 0, 0, 0);
    }
    
    console.log("📅 Fecha para tabla:", fechaSeleccionadaTabla);
    
    const solicitud = ++solicitudTabla;
    const fecha = new Date(fechaSeleccionadaTabla);
    const datos = await consultarAgendaDenis(fechaLocalAgenda(fecha));
    if (solicitud !== solicitudTabla || fecha.getTime() !== fechaSeleccionadaTabla.getTime() || datos === null) return;
    turnosParaTabla = datos;
    generarHorariosParaTabla();
    mostrarDebugFechas();
    renderizarTablaBarberosHorarios(fecha);
}

function obtenerFechaSeleccionadaTabla() {
    if (!fechaSeleccionadaTabla) {
        fechaSeleccionadaTabla = new Date();
        fechaSeleccionadaTabla.setHours(0, 0, 0, 0);
    }
    return fechaSeleccionadaTabla;
}

// ✅ FUNCIÓN CORREGIDA: generarHorariosParaTabla (Horarios hasta 19:00, descanso solo 12:00-12:30)
function obtenerHoraFinPorFecha(fecha) {
    const diaSemana = fecha.getDay();

    if (diaSemana === 0) return null; // Domingo cerrado

    if (diaSemana >= 1 && diaSemana <= 3) return 20; // Lunes a miércoles

    if (diaSemana >= 4 && diaSemana <= 6) return 22; // Jueves a sábado

    return 20;
}

function generarHorariosParaTabla() {
    console.log("⏰ Generando horarios del día...");
    
    const horarios = [];
    const fechaBase = fechaSeleccionadaTabla || new Date();
    const esMismoDia = esHoy(fechaBase);
    const ahora = new Date();
    const horaFin = obtenerHoraFinPorFecha(fechaBase);
    
    console.log("Fecha base:", fechaBase);
    console.log("Es hoy?", esMismoDia);
    console.log("Hora actual:", ahora.getHours() + ":" + ahora.getMinutes());
    console.log("Hora final:", horaFin === null ? "CERRADO" : horaFin + ":00");
    
    if (horaFin === null) {
        horariosDisponibles = [];
        return;
    }
    
    for (let h = 8; h <= horaFin; h++) {
        for (let m = 0; m < 60; m += 30) {
            if (h === horaFin && m > 0) break;
            
            const hora = `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
            const esDescanso = (h === 12);
            
            if (esDescanso) {
                horarios.push({
                    hora: hora,
                    esDescanso: true,
                    disponible: false
                });
            } else {
                let disponible = true;
                
                if (esMismoDia) {
                    const [hHora, mHora] = hora.split(':').map(Number);
                    const ahoraHora = ahora.getHours();
                    const ahoraMinutos = ahora.getMinutes();
                    
                    if (hHora < ahoraHora || (hHora === ahoraHora && mHora <= ahoraMinutos)) {
                        disponible = false;
                    }
                }
                
                horarios.push({
                    hora: hora,
                    esDescanso: false,
                    disponible: disponible
                });
            }
        }
    }
    
    horariosDisponibles = horarios;
    console.log("✅ Horarios generados:", horariosDisponibles.length);
    console.log("Último horario:", horarios.length ? horarios[horarios.length - 1].hora : "Sin horarios");
}
function fechaLocalAgenda(fecha) {
    const mes = String(fecha.getMonth() + 1).padStart(2, '0');
    const dia = String(fecha.getDate()).padStart(2, '0');
    return `${fecha.getFullYear()}-${mes}-${dia}`;
}

async function consultarAgendaDenis(fecha) {
    try {
        const { data, error } = await _supabase.rpc('denis_disponibilidad_agenda', {p_fecha: fecha});
        if (error) throw error;
        return data || [];
    } catch (error) {
        console.error('Error cargando disponibilidad:', error);
        mostrarMensaje('No se pudo actualizar la disponibilidad. Intentá nuevamente.', 'error');
        return null;
    }
}

async function limpiarCacheTurnos() {
    if (!fechaSeleccionadaTabla) return;
    const fechaStr = fechaLocalAgenda(fechaSeleccionadaTabla);
    const cacheKey = `turnos_${fechaStr}`;
    localStorage.removeItem(cacheKey);
    localStorage.removeItem(`${cacheKey}_time`);
    console.log("🗑️ Caché limpiado para fecha:", fechaStr);
}

function renderizarTablaBarberosHorarios(fecha) {
    const container = document.getElementById('calendario-dias');
    const mesActual = document.getElementById('mes-actual');
    
    if (!container || !mesActual) return;
    
    const fechaStr = fechaLocalAgenda(fecha);
    const fechaFormateada = formatearFechaParaTabla(fechaStr);
    
    mesActual.textContent = fechaFormateada;
    
    const barberosDisponibles = barberos.filter(b => b.disponible);
    
    let tablaHTML = `
        <div class="tabla-disponibilidad-container">
            <div class="tabla-scroll" tabindex="0" role="region" aria-label="Horarios por profesional">
                <table class="tabla-disponibilidad">
                    <thead>
                        <tr>
                            <th scope="col" class="col-horario">HORARIO</th>
    `;
    
    barberosDisponibles.forEach(barbero => {
        tablaHTML += `<th scope="col" class="col-barbero">${escaparPublicoDenis(barbero.nombre)}<small class="denis-tipo-turno">${escaparPublicoDenis(barbero.tipo)}</small></th>`;
    });
    
    tablaHTML += `
                        </tr>
                    </thead>
                    <tbody>
    `;
    
    horariosDisponibles.forEach((horario) => {
        const esDescanso = horario.esDescanso;
        const esHoyFecha = esHoy(fecha);
        const esPasado = esHoyFecha && !horario.disponible && !esDescanso;
        
        if (esDescanso) {
            tablaHTML += `
                <tr class="fila-descanso">
                    <td class="celda-horario celda-descanso-horario">
                        <div class="horario-texto">${horario.hora}</div>
                        <div class="descanso-texto">DESCANSO</div>
                    </td>
            `;
            
            barberosDisponibles.forEach(barbero => {
                tablaHTML += `
                    <td class="celda-barbero celda-descanso" 
                        data-barbero-id="${barbero.id}"
                        data-barbero-nombre="${escaparPublicoDenis(barbero.nombre)}"
                        data-hora="${horario.hora}"
                        data-fecha="${fechaStr}"
                        data-estado="DESCANSO"
                        title="Horario de descanso/almuerzo (12:00-12:30)">
                        
                        <div class="estado-contenido">
                            <span class="texto-descanso">DESCANSO</span>
                        </div>
                    </td>
                `;
            });
            
            tablaHTML += `</tr>`;
        } else {
            const claseFila = esPasado ? 'fila-pasada' : '';
            tablaHTML += `
                <tr class="${claseFila}" data-hora="${horario.hora}">
                    <td class="celda-horario ${esPasado ? 'celda-pasada' : ''}">
                        <div class="horario-texto">${horario.hora}</div>
                        ${esPasado ? '<div class="pasado-texto">PASADO</div>' : ''}
                    </td>
            `;
            
            barberosDisponibles.forEach(barbero => {
                const estado = obtenerEstadoBarberoEnHorario(barbero.id, horario.hora);
                const claseEstado = obtenerClaseEstadoBarbero(estado);
                const textoEstado = obtenerTextoEstadoBarbero(estado, barbero);
                const esSeleccionable = estado === 'DISPONIBLE' && !esPasado;
                const esNoLaborable = !esDiaLaborable(fecha);
                const seleccionada = esSeleccionable && coincideConTurnoElegido(barbero.id, fechaStr, horario.hora);

                let claseFinal = `celda-barbero ${claseEstado}`;
                if (esSeleccionable) claseFinal += ' seleccionable';
                if (seleccionada) claseFinal += ' seleccionada';
                if (esNoLaborable) claseFinal += ' estado-no-laborable';
                
                tablaHTML += `
                    <td class="${claseFinal}" 
                        data-barbero-id="${barbero.id}"
                        data-barbero-nombre="${escaparPublicoDenis(barbero.nombre)}"
                        data-hora="${horario.hora}"
                        data-fecha="${fechaStr}"
                        data-estado="${estado}"
                        title="${escaparPublicoDenis(obtenerTooltipBarbero(estado, barbero, horario.hora, esNoLaborable))}"
                        data-iniciales="${escaparPublicoDenis(barbero.iniciales)}">
                        
                        ${esSeleccionable && !esNoLaborable
                            ? `<button type="button" class="denis-celda-turno"
                                aria-label="Reservar con ${escaparPublicoDenis(barbero.nombre)} a las ${horario.hora}"
                                onclick="seleccionarCeldaBarbero(this.closest('td'))">${textoEstado}</button>`
                            : `<div class="estado-contenido">${textoEstado}</div>`}
                    </td>
                `;
            });
            
            tablaHTML += `</tr>`;
        }
    });
    
    tablaHTML += `
                    </tbody>
                </table>
            </div>
        </div>
    `;
    
    const desplazamiento = container.querySelector('.tabla-scroll')?.scrollLeft || 0;
    container.innerHTML = tablaHTML;
    container.querySelector('.tabla-scroll').scrollLeft = desplazamiento;
    agregarNavegacionTablaBarberos(fecha);
    actualizarLeyendaTablaBarberos();
}

// ✅ FUNCIÓN CORREGIDA: obtenerEstadoBarberoEnHorario (Descanso solo 12:00-12:30)
function obtenerEstadoBarberoEnHorario(barberoId, hora) {
    if (!fechaSeleccionadaTabla) return 'NO_LABORABLE';
    
    if (!esDiaLaborable(fechaSeleccionadaTabla)) {
        return 'NO_LABORABLE';
    }
    
    const [hHora, mHora] = hora.split(':').map(Number);
    const minutosHora = hHora * 60 + mHora;
    
    // ✅ Descanso SOLO de 12:00 a 12:30
    const descansoInicio = 12 * 60;       // 12:00
    const descansoFin = 12 * 60 + 30;     // 12:30
    
    if (minutosHora >= descansoInicio && minutosHora <= descansoFin) {
        return 'DESCANSO';
    }
    
    if (esHoy(fechaSeleccionadaTabla)) {
        const ahora = new Date();
        const minutosActual = ahora.getHours() * 60 + ahora.getMinutes();
        
        if (minutosHora < minutosActual) {
            return 'PASADO';
        }
    }
    
    const tramo = turnosParaTabla.find(t => String(t.barbero_id) === String(barberoId) && t.hora === hora);
    return tramo?.estado || 'DISPONIBLE';
}

function obtenerClaseEstadoBarbero(estado) {
    switch(estado) {
        case 'DISPONIBLE': return 'estado-disponible-barbero';
        case 'OCUPADO':
        case 'BLOQUEADO': return 'estado-ocupado-barbero';
        case 'DESCANSO': return 'estado-descanso-barbero';
        case 'NO_LABORABLE': return 'estado-no-laborable';
        case 'PASADO': return 'estado-pasado-barbero';
        default: return '';
    }
}

function obtenerTextoEstadoBarbero(estado, barbero) {
    switch(estado) {
        case 'DISPONIBLE': 
            return `<span class="texto-disponible">LIBRE</span><span class="nombre-barbero">${escaparPublicoDenis(barbero.nombre)}</span>`;
        case 'OCUPADO': 
            return `<span class="texto-ocupado">OCUPADO</span>`;
        case 'BLOQUEADO':
            return `<span class="texto-ocupado">BLOQUEADO</span>`;
        case 'DESCANSO': 
            return `<span class="texto-descanso">DESCANSO</span>`;
        case 'NO_LABORABLE':
            return `<span class="texto-no-laborable">CERRADO</span>`;
        case 'PASADO':
            return `<span class="texto-pasado">PASADO</span>`;
        default: 
            return estado;
    }
}

function obtenerTooltipBarbero(estado, barbero, hora, esNoLaborable = false) {
    if (esNoLaborable) {
        return "Día no laborable (solo domingos)";
    }
    
    switch(estado) {
        case 'DISPONIBLE': 
            return `Click para reservar con ${barbero.nombre} a las ${hora} hs`;
        case 'OCUPADO': 
            return `${barbero.nombre} ya tiene un turno a las ${hora} hs`;
        case 'BLOQUEADO':
            return 'Horario bloqueado por la barbería';
        case 'DESCANSO': 
            return `Horario de descanso/almuerzo (12:00-12:30)`;
        case 'NO_LABORABLE':
            return `Día no laborable (solo domingos)`;
        case 'PASADO':
            return `Horario ya pasó (solo aplica para hoy)`;
        default: 
            return '';
    }
}

function coincideConTurnoElegido(barbero, fecha, hora) {
    return document.getElementById('barbero')?.value === String(barbero)
        && document.getElementById('fecha')?.value === fecha
        && document.getElementById('hora')?.value === hora;
}

async function seleccionarCeldaBarbero(celda) {
    const barberoId = parseInt(celda.dataset.barberoId);
    const barberoNombre = celda.dataset.barberoNombre;
    const hora = celda.dataset.hora;
    const fecha = celda.dataset.fecha;
    const estado = celda.dataset.estado;
    
    console.log("📅 Celda seleccionada:", { barberoId, barberoNombre, hora, fecha, estado });
    
    if (estado !== 'DISPONIBLE') {
        switch(estado) {
            case 'BLOQUEADO':
                mostrarMensaje('Este horario está bloqueado.', 'error');
                break;
            case 'OCUPADO':
                mostrarMensaje('Este horario ya está ocupado. Por favor, selecciona otro.', 'error');
                break;
            case 'DESCANSO':
                mostrarMensaje('Este es un horario de descanso (12:00-12:30). Por favor, selecciona otro.', 'error');
                break;
            case 'PASADO':
                mostrarMensaje('No puedes seleccionar un horario que ya pasó.', 'error');
                break;
            case 'NO_LABORABLE':
                mostrarMensaje('Este día no es laborable (solo domingos).', 'error');
                break;
        }
        return;
    }
    
    const [anio, mes, dia] = fecha.split('-').map(Number);
    const fechaObj = new Date(anio, mes - 1, dia);
    
    if (esHoy(fechaObj)) {
        const ahora = new Date();
        const [hHora, mHora] = hora.split(':').map(Number);
        const minutosHora = hHora * 60 + mHora;
        const minutosActual = ahora.getHours() * 60 + ahora.getMinutes();
        
        if (minutosHora < minutosActual) {
            mostrarMensaje('No puedes seleccionar un horario que ya pasó', 'error');
            return;
        }
    }
    
    if (!esDiaLaborable(fechaObj)) {
        mostrarMensaje('Este día no es laborable (solo domingos)', 'error');
        return;
    }
    
    const fechaInput = document.getElementById('fecha');
    const horaSelect = document.getElementById('hora');
    const barberoSelect = document.getElementById('barbero');
    
    if (fechaInput && horaSelect && barberoSelect) {
        fechaInput.value = fecha;
        
        barberoSelect.value = String(barberoId);
        cargarCheckboxServicios();
        await cargarHorarios(hora);
        if (!coincideConTurnoElegido(barberoId, fecha, hora)) return;

        const fechaFormateada = formatearFecha(fecha);
        
        mostrarMensaje(`Turno seleccionado: ${fechaFormateada} a las ${hora} hs con ${barberoNombre}`, 'exito');
        
        document.querySelector('.reserva-section').scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
        
        document.querySelectorAll('.seleccionable').forEach(c => {
            c.classList.remove('seleccionada');
        });
        
        celda.classList.add('seleccionada');
    }
}

function agregarNavegacionTablaBarberos(fecha) {
    const header = document.querySelector('.calendario-header');
    if (!header) return;
    
    let navContainer = header.querySelector('.navegacion-tabla-barberos');
    if (!navContainer) {
        navContainer = document.createElement('div');
        navContainer.className = 'navegacion-tabla-barberos';
        header.appendChild(navContainer);
    }
    
    const esHoyFecha = esHoy(fecha);
    const esLaborable = esDiaLaborable(fecha);
    
    const controlActivo = navContainer.contains(document.activeElement) ? document.activeElement.id : '';
    navContainer.innerHTML = `
        <div class="controles-fecha">
            <button class="btn-navegacion" id="btn-dia-anterior-barbero">
                <i class="fas fa-chevron-left"></i> Día anterior
            </button>
            
            <div class="fecha-actual-display">
                <div class="fecha-principal">${fechaFormateada(fecha)}</div>
                <div class="dia-semana">${obtenerNombreDia(fecha)} ${!esLaborable ? '🔒' : ''}</div>
            </div>
            
            <button class="btn-navegacion" id="btn-dia-siguiente-barbero">
                Día siguiente <i class="fas fa-chevron-right"></i>
            </button>
        </div>
        
        <div class="controles-extra">
            <button class="btn-accion ${esHoyFecha ? 'active' : ''}" id="btn-hoy-barbero">
                <i class="fas fa-calendar-day"></i> Hoy
            </button>
            
            <div class="info-barberos">
                <i class="fas fa-users"></i> ${barberos.filter(b => b.disponible).length} barberos
                ${!esLaborable ? '<span class="cerrado-badge">CERRADO</span>' : ''}
            </div>
        </div>
    `;
    
    document.getElementById('btn-dia-anterior-barbero')?.addEventListener('click', () => cambiarDiaTablaBarbero(-1));
    document.getElementById('btn-hoy-barbero')?.addEventListener('click', () => irAlHoyTablaBarbero());
    document.getElementById('btn-dia-siguiente-barbero')?.addEventListener('click', () => cambiarDiaTablaBarbero(1));
    if (controlActivo) document.getElementById(controlActivo)?.focus({preventScroll:true});
}

function fechaFormateada(fecha) {
    const dia = fecha.getDate().toString().padStart(2, '0');
    const mes = (fecha.getMonth() + 1).toString().padStart(2, '0');
    return `${dia}/${mes}`;
}

function cambiarDiaTablaBarbero(dias) {
    if (!fechaSeleccionadaTabla) {
        fechaSeleccionadaTabla = new Date();
        fechaSeleccionadaTabla.setHours(0, 0, 0, 0);
    }

    const nuevaFecha = new Date(fechaSeleccionadaTabla);
    nuevaFecha.setDate(nuevaFecha.getDate() + dias);

    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    
    if (nuevaFecha < hoy) {
        mostrarMensaje('No se pueden ver fechas pasadas', 'error');
        return;
    }

    fechaSeleccionadaTabla = nuevaFecha;
    cargarTablaDisponibilidad();
}

function irAlHoyTablaBarbero() {
    fechaSeleccionadaTabla = new Date();
    fechaSeleccionadaTabla.setHours(0, 0, 0, 0);
    cargarTablaDisponibilidad();
    mostrarMensaje('Volviendo al día actual', 'exito');
}

function actualizarLeyendaTablaBarberos() {
    const leyendaContainer = document.querySelector('.calendario-leyenda');
    if (!leyendaContainer) return;
    
    leyendaContainer.innerHTML = `
        <div class="leyenda-tabla-barberos">
            <div class="leyenda-grupo">
                <div class="leyenda-item">
                    <span class="leyenda-color disponible-barbero"></span>
                    <span class="leyenda-texto">Libre - Click para reservar</span>
                </div>
                <div class="leyenda-item">
                    <span class="leyenda-color ocupado-barbero"></span>
                    <span class="leyenda-texto">Ocupado o bloqueado</span>
                </div>
                <div class="leyenda-item">
                    <span class="leyenda-color descanso-barbero"></span>
                    <span class="leyenda-texto">Descanso/Almuerzo (12:00-12:30)</span>
                </div>
            </div>
            <div class="leyenda-grupo">
                <div class="leyenda-item">
                    <span class="leyenda-color pasado-barbero"></span>
                    <span class="leyenda-texto">Horario pasado (solo hoy)</span>
                </div>
                <div class="leyenda-item">
                    <span class="leyenda-color seleccionado-barbero"></span>
                    <span class="leyenda-texto">Seleccionado</span>
                </div>
                <div class="leyenda-item">
                    <span class="leyenda-color no-laborable-barbero"></span>
                    <span class="leyenda-texto">Cerrado (domingos)</span>
                </div>
            </div>
        </div>
    `;
}

// ✅ FUNCIÓN CORREGIDA: cargarHorarios (Horarios hasta 19:00, descanso solo 12:00-12:30)
async function cargarHorarios(horaPreferida) {
    const select = document.getElementById('hora');
    if (!select) return;
    const fecha = document.getElementById('fecha')?.value;
    const barbero = document.getElementById('barbero')?.value;
    const solicitud = ++solicitudHorarios;
    const clave = `${barbero}|${fecha}`;
    const mostrarEstado = texto => {
        select.replaceChildren(new Option(texto, ''));
        select.disabled = true;
    };

    if (!fecha || !barbero) {
        mostrarEstado('Elegí un barbero y una fecha');
        return;
    }

    const fechaObj = new Date(fecha + 'T00:00:00');
    const horaFin = obtenerHoraFinPorFecha(fechaObj);
    if (horaFin === null) {
        mostrarEstado('Día no laborable (domingo)');
        return;
    }

    if (horaPreferida || select.dataset.agenda !== clave) mostrarEstado('Cargando horarios…');
    const agenda = await consultarAgendaDenis(fecha);
    if (solicitud !== solicitudHorarios) return;
    if (!agenda) {
        mostrarEstado('Disponibilidad sin confirmar');
        return;
    }

    const ocupados = new Set(agenda.filter(t => String(t.barbero_id) === barbero).map(t => t.hora));
    const opciones = [];
    const ahora = new Date();
    for (let minutos = 8 * 60; minutos <= horaFin * 60; minutos += 30) {
        if (minutos >= 12 * 60 && minutos < 13 * 60) continue;
        const hora = `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
        if (!ocupados.has(hora) && new Date(`${fecha}T${hora}:00`) > ahora) {
            opciones.push(new Option(hora, hora));
        }
    }

    const ultimaHora = select.dataset.agenda === clave ? select.value : '';
    select.dataset.agenda = clave;
    select.replaceChildren(new Option(opciones.length ? 'Seleccioná una hora' : 'Sin horarios disponibles', ''), ...opciones);
    select.disabled = opciones.length === 0;
    // Si el cliente eligió otra hora mientras llegaba Realtime, conservamos su última elección.
    const conservar = horaPreferida ?? ultimaHora;
    if (opciones.some(opcion => opcion.value === conservar)) {
        select.value = conservar;
    } else if (conservar && ocupados.has(conservar)) {
        mostrarMensaje('El horario seleccionado dejó de estar disponible. Elegí otro.', 'error');
    }
}

async function reservarTurno() {
    console.log("=== INTENTANDO RESERVAR TURNO ===");
    
    const nombre = document.getElementById('nombre').value.trim();
    const telefono = document.getElementById('telefono').value.trim();
    const barberoId = parseInt(document.getElementById('barbero').value);
    const fecha = document.getElementById('fecha').value;
    const horaSelect = document.getElementById('hora');
    const hora = horaSelect.disabled ? '' : horaSelect.value;

    console.log("Datos del formulario:", {
        nombre, telefono, barberoId, fecha, hora,
        serviciosSeleccionados: serviciosSeleccionados.length
    });

    if (!nombre || !telefono || !barberoId || !fecha || !hora || serviciosSeleccionados.length === 0) {
        console.error("❌ Validación fallida: Campos incompletos");
        mostrarMensaje('Por favor, completa todos los campos y selecciona servicios', 'error');
        return;
    }

    if (!validarFechaHora(fecha, hora)) {
        console.error("❌ Validación fallida: Fecha/hora en el pasado");
        mostrarMensaje('No puedes reservar un turno en el pasado. Por favor, selecciona una fecha y hora futuras.', 'error');
        return;
    }

    const barbero = barberos.find(b => b.id === barberoId);
    if (!barbero || !barbero.disponible) {
        console.error("❌ Barbero no disponible:", barbero);
        mostrarMensaje('El barbero seleccionado ya no está disponible. Por favor, selecciona otro.', 'error');
        cargarSelectBarberos();
        return;
    }

    const preciosVistos = Object.fromEntries(serviciosSeleccionados.map(s => [s.id, s.precio]));
    const { data, error } = await _supabase.rpc('denis_reservar_con_precio', {
        p_cliente: nombre,
        p_telefono: telefono,
        p_barbero: barberoId,
        p_fecha: fecha,
        p_hora: hora,
        p_servicios: serviciosSeleccionados.map(s => s.id),
        p_precios_vistos: preciosVistos
    });

    if (error) {
        console.error('❌ Error al reservar:', error);
        
        if (error.code === 'PT423') {
            await Promise.all([cargarTablaDisponibilidad(), cargarHorarios()]);
            mostrarMensaje('Ese horario está bloqueado. Elegí otro.', 'error');
        } else if (error.code === 'PT409') {
            await cargarBarberosDesdeNube();
            mostrarMensaje('Los servicios o precios cambiaron. Revisá tu selección antes de confirmar.', 'error');
        } else if (error.code === '23505') {
            mostrarMensaje('Este horario ya fue reservado por otra persona. Por favor, selecciona otro horario.', 'error');
            
            await cargarTablaDisponibilidad();
            cargarHorarios();
        } else {
            mostrarMensaje('Error al reservar: ' + error.message, 'error');
        }
    } else {
        
        await limpiarCacheTurnos();
        mostrarMensaje('✅ ¡Turno reservado exitosamente!', 'exito');
        guardarTelefono(telefono);
        limpiarFormulario();
        await cargarTurnosDesdeNube();
        await cargarTablaDisponibilidad();
        mostrarInfoTelefono();
        cargarHorarios();
    }
}

function configurarSuscripcionesRealtime() {
    iniciarRealtimeDenis(_supabase, ['denis_senal_reservas'], async () => {
        await cargarBarberosDesdeNube();
        await Promise.all([cargarTurnosDesdeNube(), cargarTablaDisponibilidad(), cargarHorarios()]);
    });
}

function cargarSelectBarberos() {
    const select = document.getElementById('barbero');
    if (!select) return;
    
    const valorActual = select.value;
    
    select.innerHTML = '<option value="">Elegí un profesional</option>';
    
    barberos.forEach(b => {
        if (b.disponible) {
            const option = document.createElement('option');
            option.value = b.id;
            option.textContent = `${b.nombre} · ${b.tipo}`;
            option.dataset.disponible = b.disponible;
            select.appendChild(option);
        }
    });
    
    if (valorActual && [...select.options].some(opt => opt.value === valorActual)) {
        select.value = valorActual;
    }
    cargarCheckboxServicios();
}

function inicializarFecha() {
    const input = document.getElementById('fecha');
    if (!input) return;
    
    const hoy = new Date();
    const hoyFormateado = fechaLocalAgenda(hoy);
    
    input.value = hoyFormateado;
    input.min = hoyFormateado;
    
    const maxDate = new Date();
    maxDate.setDate(maxDate.getDate() + 30);
    const maxDateStr = fechaLocalAgenda(maxDate);
    input.max = maxDateStr;
    
    console.log("📅 Fecha inicializada. Hoy:", hoyFormateado);
}

function renderizarTurnos() {
    const container = document.getElementById('turnos-container');
    if (!container) return;
    
    const tituloTurnos = document.getElementById('titulo-turnos');
    
    if (tituloTurnos) {
        tituloTurnos.textContent = 'Tus Turnos Reservados';
    }
    
    if (turnosReservados.length === 0) {
        const telefonoGuardado = obtenerTelefono();
        let mensaje = '';
        
        if (telefonoGuardado) {
            mensaje = 'No tienes turnos reservados. ¡Reserva tu primer turno!';
        } else {
            mensaje = 'Reserva tu primer turno para comenzar';
        }
        
        container.innerHTML = `
            <div class="sin-turnos">
                <i class="fas fa-calendar-times"></i>
                <p>${escaparPublicoDenis(mensaje)}</p>
            </div>
        `;
        return;
    }
    
    const turnosFuturos = turnosReservados.filter(turno => {
        return validarFechaHora(turno.fecha, turno.hora);
    });
    
    const turnosPasados = turnosReservados.filter(turno => {
        return !validarFechaHora(turno.fecha, turno.hora);
    });
    
    if (turnosPasados.length > 0) {
        console.log(`🗑️ ${turnosPasados.length} turnos pasados detectados`);
    }
    
    const turnosAMostrar = turnosFuturos.length > 0 ? turnosFuturos : turnosReservados;
    
    container.innerHTML = turnosAMostrar.map(turno => {
        const esPasado = !validarFechaHora(turno.fecha, turno.hora);
        const clasePasado = esPasado ? 'turno-pasado' : '';
        
        return `
        <div class="turno-card ${clasePasado}">
            <div class="turno-info">
                ${esPasado ? '<div class="turno-pasado-badge"><i class="fas fa-history"></i> PASADO</div>' : ''}
                <div class="turno-cliente">${escaparPublicoDenis(turno.cliente)}</div>
                <div class="turno-detalle">
                    <i class="fas fa-user"></i> ${escaparPublicoDenis(turno.barbero_nombre)}
                </div>
                <div class="turno-detalle">
                    <i class="fas fa-calendar"></i> ${formatearFecha(turno.fecha)}
                </div>
                <div class="turno-detalle">
                    <i class="fas fa-clock"></i> ${escaparPublicoDenis(turno.hora)} hs
                </div>
                <div class="turno-detalle">
                    <i class="fas fa-phone"></i> ${escaparPublicoDenis(turno.telefono)}
                </div>
                <div class="turno-detalle">
                    <i class="fas fa-scissors"></i> ${Array.isArray(turno.servicios) ? 
                        turno.servicios.map(s => escaparPublicoDenis(s.nombre)).join(' + ') : 
                        'Servicios'}
                </div>
                <div class="turno-detalle">
                    <i class="fas fa-money-bill-wave"></i> ${(turno.precio_total || 0).toLocaleString('es-PY')} Gs
                </div>
            </div>
            <button class="btn-danger" onclick="cancelarTurnoNube(${turno.id})" ${esPasado ? 'disabled title="No se puede cancelar un turno pasado"' : ''}>
                <i class="fas fa-times"></i> ${esPasado ? 'Expirado' : 'Cancelar'}
            </button>
        </div>
        `;
    }).join('');
}

function mostrarInfoTelefono() {
    const telefonoGuardado = obtenerTelefono();
    
    const infoDiv = document.getElementById('info-telefono');
    const telefonoSpan = document.getElementById('telefono-actual');
    
    if (telefonoGuardado && infoDiv && telefonoSpan) {
        telefonoSpan.textContent = telefonoGuardado;
        infoDiv.style.display = 'block';
        
        const cambiarBtn = document.getElementById('cambiar-telefono');
        if (cambiarBtn) {
            const newBtn = cambiarBtn.cloneNode(true);
            cambiarBtn.parentNode.replaceChild(newBtn, cambiarBtn);
            
            newBtn.addEventListener('click', function() {
                if (confirm('¿Deseas cambiar de teléfono? Esto limpiará tus turnos actuales.')) {
                    eliminarTelefono();
                    const telefonoInput = document.getElementById('telefono');
                    if (telefonoInput) telefonoInput.value = '';
                    turnosReservados = [];
                    renderizarTurnos();
                    infoDiv.style.display = 'none';
                    mostrarMensaje('Teléfono cambiado. Puedes ingresar uno nuevo.', 'exito');
                }
            });
        }
    } else if (infoDiv) {
        infoDiv.style.display = 'none';
    }
}

window.cancelarTurnoNube = async function(id) {
    if (!confirm('¿Estás seguro de que quieres CANCELAR y ELIMINAR este turno?')) {
        return;
    }
    
    try {
        const telefono = obtenerTelefono();
        if (!telefono) { mostrarMensaje('Ingresá tu teléfono primero', 'error'); return; }
        const { data, error } = await _supabase
            .rpc('denis_cancelar_turno', {p_id: id, p_telefono: telefono});
        if (!error && data !== true) {
            mostrarMensaje('No se pudo cancelar: turno no encontrado, pasado o completado.', 'error');
            await cargarTurnosDesdeNube();
            return;
        }

        if (error) {
            console.error("❌ Error al eliminar turno:", error);
            mostrarMensaje("Error al eliminar turno: " + error.message, "error");
        } else {
            mostrarMensaje("✅ Turno eliminado exitosamente", "exito");
            await limpiarCacheTurnos();
            await Promise.all([cargarTurnosDesdeNube(), cargarTablaDisponibilidad(), cargarHorarios()]);
        }
    } catch (error) {
        console.error("❌ Error en cancelarTurnoNube:", error);
    }
}

function renderizarBarberos() {
    const container = document.getElementById('barberos-container');
    if (!container) {
        console.error("❌ No se encontró el contenedor de barberos");
        return;
    }

    if (barberos.length === 0) {
        container.innerHTML = `
            <div class="sin-turnos">
                <i class="fas fa-user-slash"></i>
                <p>No hay profesionales registrados</p>
            </div>
        `;
        return;
    }

    container.innerHTML = barberos.map(b => {
        const disponible = b.disponible;
        const estadoTexto = disponible ? 'DISPONIBLE' : 'NO DISPONIBLE';
        const estadoClase = disponible ? 'estado-disponible' : 'estado-no-disponible';
        const cardClase = disponible ? 'barbero-disponible' : 'barbero-no-disponible';
        
        return `
        <div class="barbero-card ${cardClase}">
            <div class="barbero-header">
                ${DenisFotos.identidad(b.fotoVersion, `<div class="barbero-nombre">${escaparPublicoDenis(b.nombre)}<small class="denis-tipo-turno">${escaparPublicoDenis(b.tipo)}</small></div>`)}
                <div class="estado ${estadoClase}">${estadoTexto}</div>
            </div>
        </div>
    `}).join('');
    void DenisFotos.pintarTarjetas(_supabase, container);
}

function actualizarContadorDisponibles() {
    const contador = document.getElementById('contador-disponibles');
    if (contador) {
        const disponibles = barberos.filter(b => b.disponible).length;
        contador.textContent = `(${disponibles} disponible${disponibles !== 1 ? 's' : ''})`;
        contador.className = `contador-badge ${disponibles > 0 ? 'disponible' : 'no-disponible'}`;
    }
}

function cargarCheckboxServicios() {
    const container = document.getElementById('servicios-container');
    const select = document.getElementById('barbero');
    if (!container || !select) return;

    const barbero = barberos.find(b => String(b.id) === select.value);
    const servicios = barbero?.servicios || [];
    const seleccionados = new Set(serviciosSeleccionados.map(s => s.id));
    serviciosSeleccionados = servicios.filter(s => seleccionados.has(s.id));
    actualizarTotalPrecio();

    // Conserva el foco si Realtime volvió a recibir las mismas tarifas.
    const firma = JSON.stringify(servicios);
    if (container.dataset.tarifas === firma) return;
    container.dataset.tarifas = firma;

    if (!servicios.length) {
        container.textContent = barbero ? 'Precios no disponibles. Vuelve a intentarlo.' : 'Elegí un profesional para ver sus precios.';
        return;
    }

    container.innerHTML = servicios.map(s => `
        <div class="checkbox-servicio">
            <label class="checkbox-label">
                <input type="checkbox" value="${s.id}" ${seleccionados.has(s.id) ? 'checked' : ''}>
                <span class="checkbox-custom"></span>
                <span class="checkbox-text">
                    ${escaparPublicoDenis(s.nombre)} <strong>${formatearPrecio(s.precio)}</strong>
                </span>
            </label>
        </div>
    `).join('');

    const inputs = [...container.querySelectorAll('input[type="checkbox"]')];
    inputs.forEach(input => {
        input.addEventListener('change', () => {
            const ids = new Set(inputs.filter(campo => campo.checked).map(campo => Number(campo.value)));
            serviciosSeleccionados = servicios.filter(s => ids.has(s.id));
            actualizarTotalPrecio();
        });
    });
}

function actualizarTotalPrecio() {
    const el = document.getElementById('total-precio');
    if (!el) return;

    const haySeleccion = serviciosSeleccionados.length > 0;
    const total = serviciosSeleccionados.reduce((acc, s) => acc + s.precio, 0);
    el.textContent = haySeleccion ? `Total: ${formatearPrecio(total)}` : '';
    el.classList.toggle('mostrar', haySeleccion);
}

function formatearPrecio(p) { 
    return p.toLocaleString('es-PY') + ' Gs'; 
}

function formatearFecha(f) {
    const [anio, mes, dia] = f.split('-').map(Number);
    const fecha = new Date(anio, mes - 1, dia);
    return fecha.toLocaleDateString('es-ES', { 
        weekday: 'long', 
        day: 'numeric', 
        month: 'long' 
    });
}

function limpiarFormulario() {
    document.getElementById('nombre').value = '';
    document.getElementById('barbero').selectedIndex = 0;
    document.getElementById('hora').selectedIndex = 0;
    
    serviciosSeleccionados = [];
    cargarCheckboxServicios();
}

function mostrarMensaje(texto, tipo) {
    const el = document.getElementById('mensaje-reserva');
    if (!el) return;
    
    el.textContent = texto;
    el.className = `mensaje mensaje-${tipo}`;
    el.style.display = 'block';
    
    setTimeout(() => {
        el.style.display = 'none';
    }, 5000);
}

function configurarEventos() {
    console.log("⚙️ Configurando eventos...");
    
    const reservarBtn = document.getElementById('reservar-btn');
    if (reservarBtn) {
        const newBtn = reservarBtn.cloneNode(true);
        reservarBtn.parentNode.replaceChild(newBtn, reservarBtn);
        
        newBtn.addEventListener('click', async function() {
            newBtn.disabled = true;
            newBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Reservando...';
            
            try {
                await reservarTurno();
            } catch (error) {
                console.error("❌ Error en reserva:", error);
                mostrarMensaje('Error al procesar la reserva. Por favor, intente nuevamente.', 'error');
            } finally {
                setTimeout(() => {
                    newBtn.disabled = false;
                    newBtn.innerHTML = '<i class="fas fa-calendar-check"></i> Reservar Turno';
                }, 2000);
            }
        });
    }
    
    const telefonoInput = document.getElementById('telefono');
    if (telefonoInput) {
        let debounceTimer;
        telefonoInput.addEventListener('input', function() {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                if (this.value.trim().length >= 6) {
                    console.log("🔍 Buscando turnos para:", this.value.trim());
                    cargarTurnosDesdeNube();
                } else if (this.value.trim().length === 0) {
                    turnosReservados = [];
                    renderizarTurnos();
                }
            }, 500);
        });
    }
    
    const buscarBtn = document.getElementById('buscar-turnos-btn');
    if (buscarBtn) {
        buscarBtn.addEventListener('click', async function() {
            const telefono = document.getElementById('telefono').value.trim();
            if (!telefono || telefono.length < 6) {
                mostrarMensaje('Por favor, ingresa un teléfono válido (mínimo 6 dígitos)', 'error');
                return;
            }
            await cargarTurnosDesdeNube();
        });
    }
    
    document.getElementById('barbero')?.addEventListener('change', () => {
        cargarCheckboxServicios();
        cargarHorarios();
    });

    const fechaInput = document.getElementById('fecha');
    if (fechaInput) {
        fechaInput.addEventListener('change', function() {
            console.log("📅 Fecha cambiada a:", this.value);
            cargarHorarios();
        });
    }
}

function agregarDebugConsole() {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        const debugBtn = document.createElement('button');
        debugBtn.innerHTML = '🪲 Debug';
        debugBtn.style.position = 'fixed';
        debugBtn.style.bottom = '20px';
        debugBtn.style.right = '20px';
        debugBtn.style.zIndex = '9999';
        debugBtn.style.padding = '10px';
        debugBtn.style.background = '#ff4444';
        debugBtn.style.color = 'white';
        debugBtn.style.border = 'none';
        debugBtn.style.borderRadius = '5px';
        debugBtn.style.cursor = 'pointer';
        
        debugBtn.onclick = function() {
            mostrarDebugFechas();
            alert('Ver consola para información de debug');
        };
        
        document.body.appendChild(debugBtn);
    }
}

console.log("✅ script.js cargado correctamente con NUEVOS HORARIOS: 11:30 DISPONIBLE, DESCANSO 12:00-12:30, ÚLTIMO TURNO 19:00");

// Fase 1: agrupar eventos y volver a consultar después de reconectar.
function iniciarRealtimeDenis(cliente, tablas, refrescar) {
    let timer, ejecutando = false, pendiente = false, cerrado = false;
    const programar = () => {
        if (cerrado) return;
        pendiente = true;
        clearTimeout(timer);
        timer = setTimeout(procesar, 180);
    };
    async function procesar() {
        if (cerrado || ejecutando || !pendiente) return;
        pendiente = false;
        ejecutando = true;
        try { await refrescar(); }
        catch (error) { console.error('Error de sincronización:', error); }
        finally { ejecutando = false; if (pendiente) programar(); }
    }
    let canal = cliente.channel('denis-' + location.pathname);
    for (const tabla of tablas) {
        canal = canal.on('postgres_changes', { event: '*', schema: 'public', table: tabla }, programar);
    }
    canal.subscribe(estado => {
        console.log('Realtime Denis:', estado);
        if (estado === 'SUBSCRIBED') programar();
    });
    window.addEventListener('focus', programar);
    window.addEventListener('online', programar);
    window.addEventListener('pagehide', evento => {
        if (evento.persisted) return;
        cerrado = true;
        clearTimeout(timer);
        window.removeEventListener('focus', programar);
        window.removeEventListener('online', programar);
        cliente.removeChannel(canal);
    });
    return canal;
}
