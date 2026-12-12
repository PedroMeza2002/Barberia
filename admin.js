// ============================================
// ADMIN.JS - Sistema de Gestión de Barbería (ACTUALIZADO)
// ============================================


// Variables de estado global
let turnosReservados = [];
let barberos = [];
let cuentasDenis = null;
let fotosProfesionalesDenis = new Map();
let solicitudFotosDenis = 0;
function escaparDenis(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
async function cargarCuentasDenis() {
    const {data,error} = await db.from('denis_cuentas_barberos').select('barbero_id');
    cuentasDenis = error ? null : new Set((data || []).map(c => String(c.barbero_id)));
    if (error) console.error('No se pudo consultar vínculos:', error.message);
}


// 2. INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', async function() {
    if (!await window.denisGuard) return;
    console.log("Inicializando sistema administrativo...");
    
    
    
    // Cargar datos iniciales
    await Promise.all([cargarDatosIniciales(), refrescarFotosProfesionalesDenis()]);
    iniciarRealtimeDenis(db, ['denis_senal_reservas'], async () => {
        await Promise.all([cargarDatosIniciales(), refrescarAgendaDenis?.(), refrescarCatalogoDenis?.(), refrescarFotosProfesionalesDenis()]);
    });
    
    // Configurar eventos
    configurarEventos();
    
});

// 3. FUNCIONES DE CARGA DE DATOS
async function cargarDatosIniciales() {
    try {
        console.log("Cargando datos iniciales...");
        
        // Cargar barberos primero
        await cargarBarberosDesdeSupabase();
        
        // Cargar turnos después
        await cargarTurnosAdmin();
        
        console.log("Datos cargados exitosamente");
    } catch (error) {
        console.error("Error al cargar datos iniciales:", error);
        mostrarNotificacion("Error al cargar datos", "error");
    }
}

// 4. CARGA DE BARBEROS DESDE SUPABASE
async function cargarBarberosDesdeSupabase() {
    console.log("Cargando barberos desde Supabase...");
    
    try {
        const [{data:barberosDB, error}, {data:perfiles, error:errorPerfiles}] = await Promise.all([
            db.from('barberos').select('*').order('id', {ascending:true}),
            db.rpc('denis_perfil_profesional_admin')
        ]);
        if (errorPerfiles) {
            mostrarNotificacion('No se pudieron cargar los tipos de profesional', 'error');
            return;
        }
        const tipos = new Map(perfiles.map(p => [String(p.barbero_id), p.tipo]));
        
        if (error) {
            console.error("Error al cargar barberos:", error);
            mostrarNotificacion("Error al cargar barberos", "error");
            return;
        }
        
        console.log("Barberos recibidos de Supabase:", barberosDB);
        
        // Procesar barberos para manejar valores nulos
        barberos = barberosDB.map(barbero => ({
            id: barbero.id,
            tipo: tipos.get(String(barbero.id)) || "Barbero",
            nombre: barbero.nombre || "Sin nombre",
            especialidad: barbero.especialidad || "Sin especialidad",
            activo: barbero.activo !== false,
            archivado_at: barbero.archivado_at || null,
            telefono: barbero.telefono === "No registrado" ? "" : (barbero.telefono || ""),
            email: barbero.email === "No registrado" ? "" : (barbero.email || ""),
            horario: barbero.horario === "Horario no definido" ? "" : (barbero.horario || ""),
            created_at: barbero.created_at || new Date().toISOString()
        }));
        
        console.log(`Barberos procesados: ${barberos.length}`);
        
        // Renderizar barberos y actualizar select de filtros
        await cargarCuentasDenis();
        renderizarBarberosAdmin();
        actualizarSelectBarberos();
        
    } catch (error) {
        console.error("Error en cargarBarberosDesdeSupabase:", error);
    }
}

// 5. RENDERIZADO DE BARBEROS EN LA INTERFAZ
function renderizarBarberosAdmin() {
    const container = document.getElementById('barberos-admin-container');
    if (!container) {
        console.error("ERROR: No se encontró #barberos-admin-container");
        return;
    }
    
    console.log("Renderizando barberos...");
    
    const personal = barberos.filter(b => !b.archivado_at);
    if (personal.length === 0) {
        container.innerHTML = `
            <div class="sin-turnos">
                <i class="fas fa-user-slash"></i>
                <p>No hay profesionales registrados</p>
                <button class="btn-primary" onclick="mostrarModalNuevoBarbero()">
                    <i class="fas fa-plus"></i> Agregar profesional
                </button>
            </div>
        `;
        return;
    }
    
    let html = '';
    
    personal.forEach(barbero => {
        const telefono = !barbero.telefono ? 
            '<span style="color: #999;">No registrado</span>' : 
            escaparDenis(barbero.telefono);
            
        const email = !barbero.email ? 
            '<span style="color: #999;">No registrado</span>' : 
            escaparDenis(barbero.email);
        
        html += `
            <div class="barbero-card ${!barbero.activo ? 'barbero-no-disponible' : 'barbero-disponible'}" style="opacity: ${barbero.activo ? '1' : '0.7'};">
                <div class="barbero-header">
                    ${DenisFotos.identidad(fotosProfesionalesDenis.get(String(barbero.id)), `<div class="barbero-nombre">${escaparDenis(barbero.nombre)}</div>`)}
                    <div class="estado ${barbero.activo ? 'estado-disponible' : 'estado-no-disponible'}">
                        ${barbero.activo ? 'Activo' : 'Inactivo'}
                    </div>
                </div>
                
                <div class="barbero-info">
                    <p><strong>${escaparDenis(barbero.tipo || "Barbero")}</strong> · ${escaparDenis(barbero.especialidad)}</p>
                    
                    <div class="turno-detalle">
                        <i class="fas fa-phone"></i>
                        <span>${telefono}</span>
                    </div>
                    
                    <div class="turno-detalle">
                        <i class="fas fa-envelope"></i>
                        <span>${email}</span>
                    </div>
                    
                    <div class="turno-detalle">
                        <i class="fas fa-clock"></i>
                        <span><strong>Horario:</strong> ${escaparDenis(barbero.horario || "Horario no definido")}</span>
                    </div>
                </div>
                
                <p style="padding:0 15px;color:#555;font-size:.9rem;">
                    <i class="fas fa-key"></i> ${cuentasDenis === null ? 'Estado de cuenta no disponible' : cuentasDenis.has(String(barbero.id)) ? 'Cuenta vinculada' : 'Sin cuenta vinculada'}
                </p>
                <div class="barbero-acciones">
                    ${cuentasDenis !== null ? `<button class="btn-secundario" onclick="mostrarCuentaDenis(${barbero.id})" style="padding:8px 15px;" ${!barbero.activo && !cuentasDenis.has(String(barbero.id)) ? 'disabled' : ''}>
                        <i class="fas fa-key"></i> ${cuentasDenis.has(String(barbero.id)) ? 'Cambiar contraseña' : 'Crear cuenta'}
                    </button>` : ''}
                    <button class="btn-secundario" onclick="toggleActivoBarbero(${barbero.id})" style="padding: 8px 15px;">
                        <i class="fas fa-power-off"></i> ${barbero.activo ? 'Desactivar' : 'Activar'}
                    </button>
                    <button class="btn-secundario" onclick="mostrarServiciosProfesionalDenis(${barbero.id})" style="padding: 8px 15px;">
                        <i class="fas fa-list" aria-hidden="true"></i> Servicios
                    </button>
                    <button class="btn-secundario" onclick="mostrarPreciosDenis(${barbero.id})" style="padding: 8px 15px;">
                        <i class="fas fa-tag" aria-hidden="true"></i> Precios
                    </button>
                    <button class="btn-secundario agenda-abrir" onclick="mostrarAgendaDenis(${barbero.id})" style="padding: 8px 15px;">
                        <i class="fas fa-calendar" aria-hidden="true"></i> Agenda
                    </button>
                    <button class="btn-secundario" onclick="mostrarFotoProfesionalDenis(${barbero.id})">
                        <i class="fas fa-camera" aria-hidden="true"></i> Foto
                    </button>
                    <button class="btn-editar" onclick="editarBarbero(${barbero.id})" style="padding: 8px 15px; background: #ffc107; color: #000; border: none; border-radius: 4px; cursor: pointer;">
                        <i class="fas fa-edit"></i> Editar
                    </button>
                    <button class="btn-danger" onclick="eliminarBarbero(${barbero.id})" style="padding: 8px 15px; background: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer;">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    });
    
    // Añadir botón para nuevo barbero
    html += `
        <div class="barbero-card" style="text-align: center; display: flex; flex-direction: column; justify-content: center; align-items: center; border: 2px dashed #d4af37; min-height: 200px;">
            <i class="fas fa-user-plus" style="font-size: 2.5rem; color: #d4af37; margin-bottom: 15px;"></i>
            <p style="margin-bottom: 20px; color: #666;">Sumá a alguien a tu equipo</p>
            <button class="btn-primary" onclick="mostrarModalNuevoBarbero()" style="max-width: 200px; padding: 10px 20px;">
                <i class="fas fa-plus"></i> Nuevo profesional
            </button>
        </div>
    `;
    
    container.innerHTML = html;
    void DenisFotos.pintarTarjetas(db, container);
}

function actualizarSelectBarberos() {
    const select = document.getElementById('filtro-barbero');
    if (!select) return;
    
    // Guardar el valor seleccionado actual
    const valorActual = select.value;
    
    // Limpiar opciones excepto la primera
    while (select.options.length > 1) {
        select.remove(1);
    }
    
    // Añadir barberos
    barberos.forEach(barbero => {
        if (barbero.activo || barbero.archivado_at) {
            const option = document.createElement('option');
            option.value = barbero.id;
            option.textContent = barbero.nombre + (barbero.archivado_at ? " (Archivado)" : "");
            select.appendChild(option);
        }
    });
    
    // Restaurar el valor seleccionado si existe
    if (valorActual && [...select.options].some(opt => opt.value === valorActual)) {
        select.value = valorActual;
    }
}

// 6. FUNCIONES PARA FORMATEAR FECHAS
function formatearFechaAdmin(fechaISO) {
    if (!fechaISO) return 'Sin fecha';
    const [anio, mes, dia] = fechaISO.split('-');
    return `${dia}/${mes}/${anio}`;
}

function convertirFechaAdmin(fechaDDMMYYYY) {
    if (!fechaDDMMYYYY) return null;
    const [dia, mes, anio] = fechaDDMMYYYY.split('/');
    return `${anio}-${mes}-${dia}`;
}

// 7. FUNCIONES CRUD PARA BARBEROS
async function toggleActivoBarbero(id) {
    const barbero = barberos.find(b => b.id === id);
    if (!barbero || barbero.archivado_at) return;
    
    const nuevoEstado = !barbero.activo;
    
    console.log(`Cambiando estado del barbero ${id} a ${nuevoEstado}`);
    
    try {
        const { error } = await db
            .from('barberos')
            .update({ activo: nuevoEstado })
            .eq('id', id).select('id').single();
        
        if (error) {
            console.error("Error al actualizar barbero:", error);
            mostrarNotificacion('Error al actualizar estado', 'error');
            return;
        }
        
        // Actualizar localmente
        barbero.activo = nuevoEstado;
        
        // Recargar la interfaz
        renderizarBarberosAdmin();
        actualizarSelectBarberos();
        mostrarNotificacion(
            `Barbero ${nuevoEstado ? 'activado' : 'desactivado'} exitosamente`,
            'exito'
        );
        
    } catch (error) {
        console.error("Error en toggleActivoBarbero:", error);
        mostrarNotificacion('Error al actualizar', 'error');
    }
}

async function mostrarPreciosDenis(id) {
    if (document.getElementById('denis-dialog-precios')) return;
    const barbero = barberos.find(b => b.id === id && !b.archivado_at);
    if (!barbero) return;

    const dialogo = document.createElement('dialog');
    dialogo.id = 'denis-dialog-precios';
    dialogo.className = 'denis-dialogo denis-dialogo--precios';
    dialogo.setAttribute('aria-labelledby', 'denis-titulo-precios');
    dialogo.innerHTML = `
        <div class="agenda-cabecera">
            <h3 id="denis-titulo-precios">Precios de ${escaparDenis(barbero.nombre)}</h3>
            <button class="agenda-cerrar" type="button" aria-label="Cerrar precios" data-cerrar autofocus>×</button>
        </div>
        <div class="agenda-contenido agenda-contenido-unico">
            <form class="agenda-panel agenda-formulario">
                <p class="denis-ayuda">Cargá los importes en guaraníes. Dejá vacío un servicio para usar su tarifa base.</p>
                <fieldset class="denis-tarifas" aria-label="Tarifas por servicio" data-campos disabled hidden></fieldset>
                <p class="agenda-aviso" data-estado data-tipo="proceso" role="status">Cargando precios…</p>
                <div class="agenda-acciones-form">
                    <button type="submit" class="agenda-boton agenda-boton-guardar" disabled>Guardar precios</button>
                </div>
            </form>
        </div>`;
    document.body.appendChild(dialogo);

    const form = dialogo.querySelector('form');
    const estado = dialogo.querySelector('[data-estado]');
    const campos = dialogo.querySelector('[data-campos]');
    const guardar = form.querySelector('[type="submit"]');
    const cerrar = dialogo.querySelector('[data-cerrar]');
    let guardando = false;
    cerrar.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('cancel', evento => {
        if (guardando) evento.preventDefault();
    });
    dialogo.addEventListener('close', () => dialogo.remove(), {once:true});
    dialogo.showModal();

    try {
        const {data, error} = await db.rpc('denis_precios_admin', {p_barbero:id});
        if (error) throw error;
        if (!dialogo.open) return;
        if (!data.length) {
            estado.textContent = 'Asigná servicios a este profesional desde Servicios antes de ajustar sus precios.';
            return;
        }
        campos.innerHTML = data.map(servicio => {
            const campoId = 'denis-precio-' + servicio.id;
            const base = servicio.precio_base.toLocaleString('es-PY');
            return `
                <div class="agenda-campo agenda-tarjeta denis-tarifa">
                    <label for="${campoId}">${escaparDenis(servicio.nombre)}</label>
                    <small id="${campoId}-base">Tarifa base · ${base} Gs</small>
                    <div class="denis-importe">
                        <input id="${campoId}" name="${servicio.id}" type="number" inputmode="numeric"
                            min="0" max="999999999" step="1" value="${servicio.personalizado ? servicio.precio : ''}"
                            placeholder="${base}" aria-describedby="${campoId}-base">
                        <span aria-hidden="true">Gs</span>
                    </div>
                </div>`;
        }).join('');
        campos.hidden = false;
        campos.disabled = false;
        estado.textContent = '';
        guardar.disabled = false;
    } catch (error) {
        console.error('Error al cargar precios:', error);
        estado.dataset.tipo = 'error';
        estado.textContent = 'No se pudieron cargar los precios. Cerrá y volvé a abrir.';
        return;
    }

    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (guardando) return;
        const precios = {};
        for (const campo of campos.querySelectorAll('input')) {
            if (campo.value !== '') precios[campo.name] = campo.valueAsNumber;
        }
        guardando = guardar.disabled = cerrar.disabled = campos.disabled = true;
        estado.dataset.tipo = 'proceso';
        estado.textContent = 'Guardando…';
        try {
            const {error} = await db.rpc('denis_guardar_precios_barbero', {p_barbero:id, p_precios:precios});
            if (error) throw error;
            dialogo.close();
            mostrarNotificacion('Precios guardados', 'exito');
        } catch (error) {
            console.error('Error al guardar precios:', error);
            estado.dataset.tipo = 'error';
            estado.textContent = 'No se pudieron guardar los precios. Volvé a intentarlo.';
        } finally {
            guardando = guardar.disabled = cerrar.disabled = campos.disabled = false;
        }
    });
}

async function editarBarbero(id) {
    const barbero = barberos.find(b => b.id === id);
    if (!barbero) {
        mostrarNotificacion('Barbero no encontrado', 'error');
        return;
    }
    
    mostrarModalBarbero(barbero);
}

async function eliminarBarbero(id) {
    if (!confirm('¿Retirar este barbero del personal? Se conservarán sus turnos e historial.')) return;
    try {
        const { error } = await db.rpc('archivar_barbero_denis', { p_id: id });
        if (error) throw error;
        await cargarBarberosDesdeSupabase();
        renderizarTablaFiltrada();
        mostrarNotificacion('Barbero archivado. Historial conservado.', 'exito');
    } catch (error) {
        console.error('Error al archivar:', error);
        mostrarNotificacion(error.message || 'No se pudo archivar el barbero', 'error');
    }
}

// 8. MODAL PARA NUEVO/EDITAR BARBERO
function mostrarModalNuevoBarbero() {
    mostrarModalBarbero();
}

function mostrarModalBarbero(barberoExistente = null) {
    const esNuevo = !barberoExistente;
    
    const modalHTML = `
        <div class="modal-overlay" id="modal-barbero" style="
            position: fixed;
            top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.7);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 10000;
            padding: 20px;
        ">
            <div class="modal-content" style="
                background: white;
                border-radius: 10px;
                max-width: 500px;
                width: 100%;
                max-height: 90vh;
                overflow-y: auto;
                box-shadow: 0 5px 20px rgba(0,0,0,0.3);
            ">
                <div class="modal-header" style="
                    padding: 20px;
                    border-bottom: 1px solid #eee;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    background: #2d2d2d;
                    color: white;
                    border-radius: 10px 10px 0 0;
                ">
                    <h3 style="margin: 0; font-size: 1.2rem;">${esNuevo ? 'Nuevo profesional' : 'Editar profesional'}</h3>
                    <button onclick="cerrarModalBarbero()" style="
                        background: none;
                        border: none;
                        font-size: 1.5rem;
                        color: white;
                        cursor: pointer;
                        padding: 5px;
                    ">&times;</button>
                </div>
                
                <div class="modal-body" style="padding: 25px;">
                    <form id="form-barbero">
                        <input type="hidden" id="barbero-id" value="${barberoExistente?.id || ''}">
                        
                        <div class="form-group" style="margin-bottom: 20px;">
                            <label for="barbero-nombre" style="display: block; margin-bottom: 8px; font-weight: 500; color: #333;">Nombre *</label>
                            <input type="text" id="barbero-nombre" class="form-control" 
                                   value="${escaparDenis(barberoExistente?.nombre || '')}" 
                                   placeholder="Ej: Juan Pérez" required
                                   style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 1rem;">
                        </div>
                        
                        <div class="form-group" style="margin-bottom: 20px;">
                            <label for="barbero-tipo">Tipo de profesional</label>
                            <input type="text" id="barbero-tipo" class="form-control" list="denis-tipos-sugeridos"
                                   value="${escaparDenis(barberoExistente?.tipo || 'Barbero')}" maxlength="45" required>
                            <datalist id="denis-tipos-sugeridos">
                                <option value="Barbero"></option>
                                <option value="Barbera"></option>
                                <option value="Estilista"></option>
                                <option value="Lavado de cabello"></option>
                            </datalist>
                        </div>

                        <div class="form-group" style="margin-bottom: 20px;">
                            <label for="barbero-especialidad" style="display: block; margin-bottom: 8px; font-weight: 500; color: #333;">Especialidad *</label>
                            <input type="text" id="barbero-especialidad" class="form-control"
                                   value="${escaparDenis(barberoExistente?.especialidad || '')}"
                                   placeholder="Ej: Cortes modernos, Barbas, etc." required
                                   style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 1rem;">
                        </div>
                        
                        <div class="form-group" style="margin-bottom: 20px;">
                            <label for="barbero-telefono" style="display: block; margin-bottom: 8px; font-weight: 500; color: #333;">Teléfono</label>
                            <input type="tel" id="barbero-telefono" class="form-control"
                                   value="${escaparDenis(barberoExistente?.telefono || '')}"
                                   placeholder="Ej: 0981 123456"
                                   style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 1rem;">
                        </div>
                        
                        <div class="form-group" style="margin-bottom: 20px;">
                            <label for="barbero-email" style="display: block; margin-bottom: 8px; font-weight: 500; color: #333;">Email</label>
                            <input type="email" id="barbero-email" class="form-control"
                                   value="${escaparDenis(barberoExistente?.email || '')}"
                                   placeholder="Ej: barbero@ejemplo.com" ${barberoExistente && cuentasDenis?.has(String(barberoExistente.id)) ? 'readonly title="Correo vinculado a una cuenta"' : ''}
                                   style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 1rem;">
                        </div>
                        
                        <div class="form-group" style="margin-bottom: 20px;">
                            <label for="barbero-horario" style="display: block; margin-bottom: 8px; font-weight: 500; color: #333;">Horario de trabajo</label>
                            <input type="text" id="barbero-horario" class="form-control"
                                   value="${escaparDenis(barberoExistente?.horario || '')}"
                                   placeholder="Ej: Lunes a Viernes 9:00-18:00"
                                   style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 5px; font-size: 1rem;">
                        </div>
                        
                        ${!esNuevo ? `
                        <div class="form-group" style="margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
                            <input type="checkbox" id="barbero-activo" ${barberoExistente?.activo ? 'checked' : ''} 
                                   style="width: 18px; height: 18px;">
                            <label for="barbero-activo" style="font-weight: 500; color: #333; cursor: pointer;">
                                Disponible para turnos si tiene servicios asignados
                            </label>
                        </div>
                        ` : ''}
                    </form>
                </div>
                
                <div class="modal-footer" style="
                    padding: 20px;
                    border-top: 1px solid #eee;
                    display: flex;
                    justify-content: flex-end;
                    gap: 15px;
                ">
                    <button class="btn-secundario" onclick="cerrarModalBarbero()" style="
                        padding: 10px 20px;
                        background: #6c757d;
                        color: white;
                        border: none;
                        border-radius: 5px;
                        cursor: pointer;
                        font-size: 1rem;
                    ">Cancelar</button>
                    <button class="btn-primary" id="guardar-profesional" onclick="guardarBarbero()" style="
                        padding: 10px 20px;
                        background: #d4af37;
                        color: white;
                        border: none;
                        border-radius: 5px;
                        cursor: pointer;
                        font-size: 1rem;
                        font-weight: 500;
                    ">
                        ${esNuevo ? 'Crear profesional' : 'Guardar cambios'}
                    </button>
                </div>
            </div>
        </div>
    `;
    
    // Remover modal existente si hay
    const modalExistente = document.getElementById('modal-barbero');
    if (modalExistente) modalExistente.remove();
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function cerrarModalBarbero() {
    const modal = document.getElementById('modal-barbero');
    if (modal) modal.remove();
}

async function guardarBarbero() {
    const modal = document.getElementById('modal-barbero');
    const guardar = modal?.querySelector('#guardar-profesional');
    if (!guardar || guardar.disabled || !modal.querySelector('form').reportValidity()) return;

    // Obtener datos del formulario
    const barberoData = {
        tipo: document.getElementById('barbero-tipo').value.trim(),
        nombre: document.getElementById('barbero-nombre').value.trim(),
        especialidad: document.getElementById('barbero-especialidad').value.trim(),
        telefono: document.getElementById('barbero-telefono').value.trim() || null,
        email: document.getElementById('barbero-email').value.trim() || null,
        horario: document.getElementById('barbero-horario').value.trim() || null
    };
    
    const id = document.getElementById('barbero-id').value;
    const esNuevo = !id;
    
    // Validación
    if (!barberoData.nombre || !barberoData.especialidad || !barberoData.tipo) {
        mostrarNotificacion('Completá el nombre, el tipo y la especialidad', 'error');
        return;
    }
    
    // Si es edición, incluir el campo activo
    if (!esNuevo) {
        barberoData.activo = document.getElementById('barbero-activo').checked;
    } else {
        // Para nuevos barberos, activo por defecto
        barberoData.activo = true;
    }
    
    const acciones = [...modal.querySelectorAll('button')];
    acciones.forEach(boton => { boton.disabled = true; });
    
    try {
        const {data:idGuardado,error} = await db.rpc('denis_guardar_profesional', {
            p_id:id || null,
            p_datos:barberoData
        });
        if (error) throw error;
        cerrarModalBarbero();
        await cargarBarberosDesdeSupabase();
        mostrarNotificacion(esNuevo ? 'Profesional agregado' : 'Profesional actualizado', 'exito');
        if (esNuevo && idGuardado && cuentasDenis !== null && barberoData.email && confirm('¿Crear ahora la cuenta de acceso de este profesional?')) {
            mostrarCuentaDenis(idGuardado);
        }
        
    } catch (error) {
        console.error("Error en guardarBarbero:", error);
        mostrarNotificacion(error.message || 'No se pudo guardar el profesional', 'error');
    } finally {
        acciones.forEach(boton => { boton.disabled = false; });
    }
}

// 9. FUNCIONES DE TURNOS (ADAPTADAS A TU HTML)
async function cargarTurnosAdmin() {
    try {
        const { data, error } = await db
            .from('turnos')
            .select('*')
            .order('fecha', { ascending: true })
            .order('hora', { ascending: true });

        if (error) {
            console.error('Error cargando turnos:', error);
            mostrarNotificacion('Error al cargar turnos', 'error');
            return;
        }

        turnosReservados = data || [];
        renderizarTablaFiltrada();
        actualizarEstadisticas();
        console.log(`Turnos cargados: ${turnosReservados.length}`);
        
    } catch (error) {
        console.error("Error en cargarTurnosAdmin:", error);
    }
}

function renderizarTablaFiltrada() {
    const container = document.getElementById('turnos-admin-container');
    if (!container) {
        console.error("ERROR: No se encontró #turnos-admin-container");
        return;
    }

    const fFecha = document.getElementById('filtro-fecha')?.value;
    const fBarbero = document.getElementById('filtro-barbero')?.value;
    const fEstado = document.getElementById('filtro-estado')?.value;

    let filtrados = turnosReservados.filter(t => {
        const matchFecha = !fFecha || t.fecha === fFecha;
        const matchBarbero = !fBarbero || t.barbero_id == fBarbero;
        const matchEstado = !fEstado || 
                           (fEstado === 'pendiente' && !t.completado) || 
                           (fEstado === 'completado' && t.completado);
        return matchFecha && matchBarbero && matchEstado;
    });

    if (filtrados.length === 0) {
        container.innerHTML = `
            <div class="sin-turnos">
                <i class="fas fa-calendar-times"></i>
                <p>No hay turnos con esos filtros</p>
                <p class="subtitulo">Intenta con otros criterios de búsqueda</p>
            </div>
        `;
        return;
    }

    let html = `
        <table class="tabla-turnos-admin" style="width: 100%; border-collapse: collapse; margin-top: 15px;">
            <thead>
                <tr style="background: linear-gradient(135deg, #1a1a1a, #2d2d2d); color: white;">
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Cliente</th>
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Profesional</th>
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Servicios</th>
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Precio</th>
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Fecha</th>
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Hora</th>
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Estado</th>
                    <th style="padding: 12px 8px; text-align: left; font-weight: 600;">Acciones</th>
                </tr>
            </thead>
            <tbody>
    `;

    filtrados.forEach(t => {
        const barbero = barberos.find(b => b.id == t.barbero_id);
        const barberoNombre = barbero ? barbero.nombre : (t.barbero_nombre || `ID: ${t.barbero_id}`);
        
        const serviciosTxt = Array.isArray(t.servicios) ? 
            t.servicios.map(s => s.nombre).join(' + ') : 
            'Ver detalle';
            
        const estadoClase = t.completado ? 'completado' : 'pendiente';
        const estadoTexto = t.completado ? 'Completado' : 'Pendiente';
        const estadoColor = t.completado ? '#28a745' : '#dc3545';
            
        html += `
            <tr style="border-bottom: 1px solid #eee; background-color: ${t.completado ? '#f8f9fa' : 'white'};">
                <td data-label="Cliente" style="padding: 12px 8px; vertical-align: top;">
                    <strong>${escaparDenis(t.cliente)}</strong><br>
                    <small style="color: #666;">${escaparDenis(t.telefono)}</small>
                </td>
                <td data-label="Profesional" style="padding: 12px 8px; vertical-align: top;">${escaparDenis(barberoNombre)}${barbero?.tipo ? `<small class="denis-tipo-turno">${escaparDenis(barbero.tipo)}</small>` : ''}</td>
                <td data-label="Servicios" style="padding: 12px 8px; vertical-align: top;">${escaparDenis(serviciosTxt)}</td>
                <td data-label="Precio" style="padding: 12px 8px; vertical-align: top; font-weight: 500;">${escaparDenis((t.precio_total || 0).toLocaleString('es-PY'))} Gs</td>
                <td data-label="Fecha" style="padding: 12px 8px; vertical-align: top;">${escaparDenis(formatearFechaAdmin(t.fecha))}</td>
                <td data-label="Hora" style="padding: 12px 8px; vertical-align: top;">${escaparDenis(t.hora)} hs</td>
                <td data-label="Estado" style="padding: 12px 8px; vertical-align: top;">
                    <span style="display: inline-block; padding: 4px 10px; background-color: ${estadoColor}; color: white; border-radius: 4px; font-size: 0.85rem; font-weight: 500;">
                        ${estadoTexto}
                    </span>
                </td>
                <td data-label="Acciones" style="padding: 12px 8px; vertical-align: top;">
                    <div style="display: flex; gap: 5px; flex-wrap: wrap;">
                        ${!t.completado ? `
                            <button class="btn-secundario" onclick="marcarCompletado(${t.id})" style="padding: 6px 12px; background: #28a745; color: white; border: none; border-radius: 4px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                                <i class="fas fa-check"></i> Cobrar
                            </button>` : ''}
                        <button class="btn-danger" aria-label="Eliminar turno" onclick="eliminarTurno(${t.id})" style="padding: 6px 12px; background: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer; display: flex; align-items: center; gap: 5px;">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    });

    html += '</tbody></table>';
    
    container.innerHTML = html;
}

async function marcarCompletado(id) {
    try {
        const { error } = await db
            .from('turnos')
            .update({ completado: true })
            .eq('id', id);

        if (error) {
            console.error("Error al cobrar turno:", error);
            mostrarNotificacion("Error al actualizar el turno", "error");
        } else {
            mostrarNotificacion("¡Turno cobrado exitosamente!", "exito");
            // Recargar turnos
            await cargarTurnosAdmin();
        }
    } catch (error) {
        console.error("Error en marcarCompletado:", error);
    }
}

// 10. ELIMINAR TURNO
async function eliminarTurno(id) {
    if (!confirm("¿Eliminar este registro permanentemente?")) {
        return;
    }
    
    try {
        const { error } = await db
            .from('turnos')
            .delete()
            .eq('id', id);

        if (error) {
            console.error("Error al eliminar turno:", error);
            mostrarNotificacion("Error al eliminar el turno: " + error.message, "error");
        } else {
            mostrarNotificacion("Turno eliminado exitosamente", "exito");
            await cargarTurnosAdmin();
        }
    } catch (error) {
        console.error("Error en eliminarTurno:", error);
        mostrarNotificacion("Error al eliminar turno", "error");
    }
}

// 11. ESTADÍSTICAS
function actualizarEstadisticas() {
    const hoy = new Date().toISOString().split('T')[0];
    const turnosHoy = turnosReservados.filter(t => t.fecha === hoy).length;
    const pendientes = turnosReservados.filter(t => !t.completado).length;
    const completados = turnosReservados.filter(t => t.completado).length;
    const totalTurnos = turnosReservados.length;
    const ingresosTotal = turnosReservados
        .filter(t => t.completado)
        .reduce((sum, t) => sum + (t.precio_total || 0), 0);

    // Actualizar elementos
    const elementos = {
        'turnos-hoy': turnosHoy,
        'turnos-pendientes': pendientes,
        'turnos-completados': completados,
        'total-turnos': totalTurnos,
        'ingresos-totales': ingresosTotal.toLocaleString('es-PY') + ' Gs'
    };

    Object.entries(elementos).forEach(([id, valor]) => {
        const el = document.getElementById(id);
        if (el) el.textContent = valor;
    });
}



function configurarEventos() {
    document.getElementById('denis-abrir-catalogo')?.addEventListener('click', mostrarCatalogoDenis);
    // Eventos de filtros
    const filtros = ['filtro-fecha', 'filtro-barbero', 'filtro-estado'];
    filtros.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('change', () => {
                setTimeout(() => renderizarTablaFiltrada(), 300);
            });
        }
    });
    
    // 🔥 BOTÓN RESET TOTAL (funciona aunque tenga spans/iconos)
document.addEventListener('click', function (e) {
    const btn = e.target.closest('#btn-reset-total');
    if (btn) {
        resetTotalSistema();
    }
});


    // Botón limpiar filtros
    const limpiarBtn = document.getElementById('limpiar-filtros');
    if (limpiarBtn) {
        limpiarBtn.addEventListener('click', () => {
            filtros.forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    if (id === 'filtro-fecha') {
                        el.value = '';
                    } else {
                        el.value = '';
                    }
                }
            });
            renderizarTablaFiltrada();
        });
    }
    
    document.getElementById('btn-exportar')?.addEventListener('click', exportarPDF);
}

function exportarPDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    // 🔰 Título
    doc.setFontSize(18);
    doc.text("Denis Barber Shop", 14, 20);
    doc.setFontSize(14);
    doc.text("Reporte de Estadísticas", 14, 30);

    doc.setFontSize(11);

    // 📊 Datos (tomados del DOM, no recalculamos nada)
    const datos = [
        ["Turnos Hoy", document.getElementById('turnos-hoy').textContent],
        ["Turnos Pendientes", document.getElementById('turnos-pendientes').textContent],
        ["Turnos Completados", document.getElementById('turnos-completados').textContent],
        ["Total Turnos", document.getElementById('total-turnos').textContent],
        ["Ingresos Totales", document.getElementById('ingresos-totales').textContent],
    ];

    let y = 50;
    datos.forEach(([label, value]) => {
        doc.text(`${label}: ${value}`, 14, y);
        y += 10;
    });

    // 📅 Fecha
    const fecha = new Date().toLocaleString('es-ES');
    doc.setFontSize(9);
    doc.text(`Generado el: ${fecha}`, 14, y + 10);

    // 💾 Descargar
    doc.save("Reporte_DenisBarberShop.pdf");
}

function mostrarNotificacion(texto, tipo) {
    let notif = document.getElementById('notificacion-admin');
    if (!notif) {
        notif = document.createElement('div');
        notif.id = 'notificacion-admin';
        notif.setAttribute('role', 'status');
        notif.style.cssText = 'position:fixed;top:20px;right:20px;padding:12px 16px;border-radius:8px;color:white;z-index:11000;max-width:340px;box-shadow:0 4px 12px #0003';
        document.body.appendChild(notif);
    }
    clearTimeout(notif._timer);
    notif.textContent = texto;
    
    // Estilos según tipo
    if (tipo === 'exito') {
        notif.style.background = 'linear-gradient(135deg, #4CAF50, #2E7D32)';
    } else if (tipo === 'error') {
        notif.style.background = 'linear-gradient(135deg, #f44336, #d32f2f)';
    } else {
        notif.style.background = 'linear-gradient(135deg, #2196F3, #1976D2)';
    }
    
    notif.style.display = 'block';
    
    notif._timer = setTimeout(() => {
        notif.style.display = 'none';
    }, 5000);
}

function exportarDatos() {
    // Crear datos para exportar
    const datos = {
        barberos: barberos.map(b => ({
            ...b,
            activo: b.activo ? 'Sí' : 'No'
        })),
        turnos: turnosReservados.map(t => ({
            ...t,
            fecha: formatearFechaAdmin(t.fecha),
            completado: t.completado ? 'Sí' : 'No'
        })),
        estadisticas: {
            fecha_exportacion: new Date().toLocaleString('es-PY'),
            total_turnos: turnosReservados.length,
            ingresos_totales: turnosReservados
                .filter(t => t.completado)
                .reduce((sum, t) => sum + (t.precio_total || 0), 0)
        }
    };
    
    // Convertir a JSON
    const datosJSON = JSON.stringify(datos, null, 2);
    
    // Crear blob y descargar
    const blob = new Blob([datosJSON], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `denis_barber_shop_exportacion_${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    mostrarNotificacion('Datos exportados exitosamente', 'exito');
}

// ============================================
// RESET TOTAL - TURNOS + STORAGE + UI
// ============================================
async function resetTotalSistema() {

    const confirmacion = confirm(
        "⚠️ RESET TOTAL\n\n" +
        "Esto eliminará TODOS los turnos,\n" +
        "limpiará la sesión y recargará el sistema.\n\n" +
        "¿Seguro que deseas continuar?"
    );

    if (!confirmacion) return;

    try {
        // 1️⃣ BORRAR TODOS LOS TURNOS EN SUPABASE
        const { error } = await db
            .from('turnos')
            .delete()
            .neq('id', 0); // borrar todo

        if (error) throw error;

        // 2️⃣ LIMPIAR ESTADO LOCAL
        turnosReservados = [];

        // 3️⃣ LIMPIAR STORAGE
        localStorage.clear();
        sessionStorage.clear();

        // 4️⃣ LIMPIAR UI
        const contenedor = document.getElementById('turnos-admin-container');
        if (contenedor) {
            contenedor.innerHTML = `
                <div class="sin-turnos">
                    <i class="fas fa-broom"></i>
                    <p>Sistema reiniciado</p>
                </div>
            `;
        }

        // 5️⃣ NOTIFICACIÓN
        mostrarNotificacion("Reset total realizado correctamente", "exito");

        // 6️⃣ RECARGAR TODO
        setTimeout(() => location.reload(), 1500);

    } catch (err) {
        console.error("Error en reset total:", err);
        mostrarNotificacion("Error al realizar reset total", "error");
    }
}


// 13. Hacer funciones disponibles globalmente
window.mostrarModalNuevoBarbero = mostrarModalNuevoBarbero;
window.cerrarModalBarbero = cerrarModalBarbero;
window.guardarBarbero = guardarBarbero;
window.toggleActivoBarbero = toggleActivoBarbero;
window.editarBarbero = editarBarbero;
window.eliminarBarbero = eliminarBarbero;
window.marcarCompletado = marcarCompletado;
window.eliminarTurno = eliminarTurno;

console.log("admin.js cargado correctamente");
window.resetTotalSistema = resetTotalSistema;

document.addEventListener('DOMContentLoaded', () => {
    const logoutBtn = document.getElementById('logoutBtn');

    if (!logoutBtn) return;

    logoutBtn.addEventListener('click', async () => {
        if (!confirm('¿Cerrar sesión?')) return;

        await window.db.auth.signOut();
        window.location.href = 'login.html?rol=admin';
    });
});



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
    let canal = cliente.channel('denis-' + location.pathname + '-' + tablas.join('-'));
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

// Fase 2A: el navegador solo envía la solicitud autenticada. Nunca contiene la clave de servicio.
function mostrarCuentaDenis(id) {
    const b = barberos.find(x => String(x.id) === String(id));
    if (!b || b.archivado_at || cuentasDenis === null) return;
    const vinculada = cuentasDenis.has(String(id));
    if (!vinculada && !b.activo) return mostrarNotificacion('Activá primero al barbero', 'error');
    if (!vinculada && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email || '')) {
        return mostrarNotificacion('Guardá un correo válido desde Editar antes de crear la cuenta', 'error');
    }
    if (document.getElementById('modal-cuenta-denis')) return;

    const dialogo = document.createElement('dialog');
    dialogo.id = 'modal-cuenta-denis';
    dialogo.className = 'denis-dialogo denis-dialogo--cuenta';
    dialogo.setAttribute('aria-labelledby', 'titulo-cuenta-denis');
    dialogo.innerHTML = `
        <div class="agenda-cabecera">
            <h3 id="titulo-cuenta-denis">${vinculada ? 'Cambiar contraseña' : 'Crear cuenta de acceso'}</h3>
            <button class="agenda-cerrar" type="button" aria-label="Cerrar cuenta" data-cerrar autofocus>×</button>
        </div>
        <div class="agenda-contenido agenda-contenido-unico">
            <form class="agenda-panel agenda-formulario" id="form-cuenta-denis">
                <div class="agenda-tarjeta denis-cuenta-info">
                    <p class="agenda-tarjeta-fecha">${escaparDenis(b.nombre)}</p>
                    <p class="agenda-tarjeta-horario">${escaparDenis(b.email)}</p>
                </div>
                <div class="agenda-campo">
                    <label for="clave-denis">Nueva contraseña</label>
                    <input id="clave-denis" type="password" minlength="10" maxlength="72" autocomplete="new-password"
                        aria-describedby="denis-clave-ayuda" required>
                    <small id="denis-clave-ayuda">Usá al menos 10 caracteres.</small>
                </div>
                <div class="agenda-campo">
                    <label for="repetir-clave-denis">Confirmar contraseña</label>
                    <input id="repetir-clave-denis" type="password" minlength="10" maxlength="72" autocomplete="new-password" required>
                </div>
                <label class="denis-mostrar-clave">
                    <input type="checkbox" data-mostrar-clave>
                    Mostrar contraseñas
                </label>
                <p id="error-cuenta-denis" class="agenda-aviso" role="status"></p>
                <div class="agenda-acciones-form">
                    <button type="submit" id="guardar-cuenta-denis" class="agenda-boton agenda-boton-guardar">
                        ${vinculada ? 'Cambiar contraseña' : 'Crear cuenta'}
                    </button>
                    <button type="button" id="cancelar-cuenta-denis" class="agenda-boton">Cancelar</button>
                </div>
            </form>
        </div>`;
    document.body.appendChild(dialogo);
    const form = dialogo.querySelector('form');
    const clave = form.querySelector('#clave-denis');
    const repetir = form.querySelector('#repetir-clave-denis');
    const mensaje = form.querySelector('#error-cuenta-denis');
    const guardar = form.querySelector('#guardar-cuenta-denis');
    const cancelar = form.querySelector('#cancelar-cuenta-denis');
    const cerrar = dialogo.querySelector('[data-cerrar]');
    const mostrar = form.querySelector('[data-mostrar-clave]');

    const aplicarVisibilidad = () => {
        clave.type = repetir.type = mostrar.checked ? 'text' : 'password';
    };
    const anunciar = (texto, tipo = 'error') => {
        mensaje.dataset.tipo = tipo;
        mensaje.textContent = texto;
    };
    const cambiarEstado = ocupado => {
        guardar.disabled = cancelar.disabled = cerrar.disabled = mostrar.disabled = clave.disabled = repetir.disabled = ocupado;
    };

    mostrar.addEventListener('change', aplicarVisibilidad);
    cerrar.addEventListener('click', () => dialogo.close());
    cancelar.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('cancel', evento => {
        if (guardar.disabled) evento.preventDefault();
    });
    dialogo.addEventListener('close', () => {
        clave.value = repetir.value = '';
        dialogo.remove();
    }, {once:true});
    dialogo.showModal();

    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (guardar.disabled) return;
        const password = clave.value;
        if (password !== repetir.value) {
            anunciar('Las contraseñas no coinciden.');
            repetir.focus();
            return;
        }
        if (password.trim() !== password || new TextEncoder().encode(password).length > 72) {
            anunciar('Quitá los espacios del principio o del final y usá una contraseña más corta si supera los 72 bytes.');
            return;
        }

        mostrar.checked = false;
        aplicarVisibilidad();
        cambiarEstado(true);
        anunciar('Procesando…', 'proceso');
        try {
            const {data:{session}, error:sessionError} = await db.auth.getSession();
            if (sessionError || !session) throw new Error('Iniciá sesión nuevamente');
            const {data, error} = await db.functions.invoke('denis-cuentas', {
                headers:{Authorization:'Bearer ' + session.access_token},
                body:{accion:vinculada ? 'clave' : 'crear', barbero_id:String(id), password}
            });
            if (error) {
                let detalle;
                try { detalle = await error.context?.json(); } catch { /* respuesta no JSON */ }
                throw new Error(detalle?.error || 'No se pudo confirmar la operación. Revisá la Edge Function y el estado antes de reintentar.');
            }
            if (!data?.ok) throw new Error('No se confirmó la operación');
            clave.value = repetir.value = '';
            dialogo.close();
            await cargarBarberosDesdeSupabase();
            mostrarNotificacion(vinculada ? 'Contraseña actualizada' : 'Cuenta creada y vinculada', 'exito');
        } catch (error) {
            clave.value = repetir.value = '';
            anunciar(error.message || 'No se pudo confirmar la operación');
            cambiarEstado(false);
        }
    });
}
window.mostrarCuentaDenis = mostrarCuentaDenis;

// Bloqueos de agenda de un barbero. La lista se refresca sin tocar el formulario.
let refrescarAgendaDenis = null;

function desplazarDiaAgenda(fecha, dias) {
    const dia = new Date(fecha + 'T00:00:00Z');
    dia.setUTCDate(dia.getUTCDate() + dias);
    return dia.toISOString().slice(0, 10);
}

async function mostrarAgendaDenis(id) {
    if (document.getElementById('denis-dialog-agenda')) return;
    const barbero = barberos.find(b => String(b.id) === String(id) && !b.archivado_at);
    if (!barbero) return;

    const dialogo = document.createElement('dialog');
    dialogo.id = 'denis-dialog-agenda';
    dialogo.setAttribute('aria-labelledby', 'denis-titulo-agenda');
    dialogo.innerHTML = `
        <div class="agenda-cabecera">
            <h3 id="denis-titulo-agenda">Agenda de ${escaparDenis(barbero.nombre)}</h3>
            <button class="agenda-cerrar" type="button" aria-label="Cerrar agenda" data-cerrar autofocus>×</button>
        </div>
        <div class="agenda-contenido">
            <form class="agenda-panel agenda-formulario">
                <h4 data-form-titulo>Nuevo bloqueo</h4>
                <fieldset class="agenda-tipos">
                    <legend>Duración del bloqueo</legend>
                    <div class="agenda-opciones">
                        <label class="agenda-opcion">
                            <input type="radio" name="tipo-bloqueo" value="horas" checked>
                            <span>Por horas</span>
                        </label>
                        <label class="agenda-opcion">
                            <input type="radio" name="tipo-bloqueo" value="dia">
                            <span>Día completo</span>
                        </label>
                        <label class="agenda-opcion">
                            <input type="radio" name="tipo-bloqueo" value="varios">
                            <span>Varios días</span>
                        </label>
                    </div>
                </fieldset>
                <div class="agenda-campos">
                    <div class="agenda-campo agenda-fecha">
                        <label for="denis-agenda-fecha" data-fecha-etiqueta>Fecha</label>
                        <input type="date" id="denis-agenda-fecha" required>
                    </div>
                    <div class="agenda-campo" data-horas>
                        <label for="denis-agenda-desde">Desde</label>
                        <input type="time" id="denis-agenda-desde" required>
                    </div>
                    <div class="agenda-campo" data-horas>
                        <label for="denis-agenda-hasta">Hora de regreso</label>
                        <input type="time" id="denis-agenda-hasta" required>
                    </div>
                    <div class="agenda-campo agenda-fecha" data-ultimo hidden>
                        <label for="denis-agenda-ultimo">Último día incluido</label>
                        <input type="date" id="denis-agenda-ultimo" disabled required>
                    </div>
                </div>
                <div class="agenda-campo">
                    <label for="denis-agenda-motivo">Motivo <span>(opcional)</span></label>
                    <input type="text" id="denis-agenda-motivo" maxlength="160" aria-describedby="denis-agenda-privacidad">
                    <small id="denis-agenda-privacidad">Visible en los paneles del personal.</small>
                </div>
                <div class="agenda-acciones-form">
                    <button type="submit" class="agenda-boton agenda-boton-guardar">Guardar bloqueo</button>
                    <button type="button" class="agenda-boton" data-nuevo hidden>Cancelar edición</button>
                </div>
                <p class="agenda-aviso" data-estado role="status"></p>
            </form>
            <section class="agenda-panel agenda-bloqueos" aria-labelledby="denis-agenda-bloqueos">
                <h4 id="denis-agenda-bloqueos">Bloqueos programados</h4>
                <div data-lista aria-live="polite">
                    <p class="agenda-vacio">Cargando agenda…</p>
                </div>
            </section>
        </div>`;

    document.body.appendChild(dialogo);
    const form = dialogo.querySelector('form');
    const campo = nombre => form.querySelector('#denis-agenda-' + nombre);
    const tipo = form.elements['tipo-bloqueo'];
    const fecha = campo('fecha');
    const inicio = campo('desde');
    const fin = campo('hasta');
    const ultimo = campo('ultimo');
    const motivo = campo('motivo');
    const cerrar = dialogo.querySelector('[data-cerrar]');
    const nuevo = form.querySelector('[data-nuevo]');
    const guardar = form.querySelector('[type="submit"]');
    const aviso = dialogo.querySelector('[data-estado]');
    const tituloFormulario = form.querySelector('[data-form-titulo]');
    const etiquetaFecha = form.querySelector('[data-fecha-etiqueta]');
    const contenido = dialogo.querySelector('.agenda-contenido');
    const lista = dialogo.querySelector('[data-lista]');
    const hoy = new Intl.DateTimeFormat('en-CA', {timeZone:'America/Asuncion', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());
    let idEdicion = null;
    let pendiente = false;
    let solicitud = 0;
    let contenidoLista = null;

    function anunciar(mensaje, estado = 'exito') {
        aviso.textContent = mensaje;
        aviso.dataset.tipo = estado;
    }

    function sincronizarCampos() {
        const porHoras = tipo.value === 'horas';
        inicio.closest('[data-horas]').hidden = !porHoras;
        fin.closest('[data-horas]').hidden = !porHoras;
        inicio.disabled = !porHoras;
        fin.disabled = !porHoras;
        ultimo.disabled = tipo.value !== 'varios';
        ultimo.closest('[data-ultimo]').hidden = ultimo.disabled;
        ultimo.min = fecha.value;
        etiquetaFecha.textContent = ultimo.disabled ? 'Fecha' : 'Primer día';
    }

    function restaurarFormulario() {
        idEdicion = null;
        tipo.value = 'horas';
        fecha.value = hoy;
        inicio.value = '08:00';
        fin.value = '10:30';
        ultimo.value = hoy;
        motivo.value = '';
        guardar.textContent = 'Guardar bloqueo';
        tituloFormulario.textContent = 'Nuevo bloqueo';
        nuevo.hidden = true;
        sincronizarCampos();
    }

    function editar(bloqueo) {
        if (pendiente) return;
        idEdicion = bloqueo.id;
        fecha.value = bloqueo.desde.slice(0, 10);
        inicio.value = bloqueo.desde.slice(11, 16);
        fin.value = bloqueo.hasta.slice(11, 16);
        const diasCompletos = inicio.value === '00:00' && fin.value === '00:00';
        ultimo.value = diasCompletos ? desplazarDiaAgenda(bloqueo.hasta.slice(0, 10), -1) : fecha.value;
        tipo.value = diasCompletos ? (fecha.value === ultimo.value ? 'dia' : 'varios') : 'horas';
        motivo.value = bloqueo.motivo || '';
        guardar.textContent = 'Guardar cambios';
        tituloFormulario.textContent = 'Editar bloqueo';
        nuevo.hidden = false;
        anunciar('');
        sincronizarCampos();
        contenido.scrollTop = 0;
        form.querySelector('input[name="tipo-bloqueo"]:checked').focus();
    }

    function cambiarEstadoOcupado(ocupado) {
        pendiente = ocupado;
        guardar.disabled = ocupado;
        cerrar.disabled = ocupado;
        lista.querySelectorAll('button').forEach(boton => { boton.disabled = ocupado; });
    }

    async function refrescar() {
        const version = ++solicitud;
        try {
            const {data, error} = await db.rpc('denis_listar_bloqueos', {p_barbero: id});
            if (error) throw error;
            if (!dialogo.open || version !== solicitud) return;
            const firma = JSON.stringify(data);
            if (firma === contenidoLista) return;
            contenidoLista = firma;
            if (!data.length) {
                lista.innerHTML = '<p class="agenda-vacio">No hay bloqueos programados.</p>';
                return;
            }

            const tarjetas = document.createElement('ul');
            tarjetas.className = 'agenda-lista';
            for (const bloqueo of data) {
                const tarjeta = document.createElement('li');
                tarjeta.className = 'agenda-tarjeta';
                const fechas = document.createElement('p');
                fechas.className = 'agenda-tarjeta-fecha';
                const horario = document.createElement('p');
                horario.className = 'agenda-tarjeta-horario';
                const desde = bloqueo.desde.slice(0, 10);
                const hasta = bloqueo.hasta.slice(0, 10);
                const hInicio = bloqueo.desde.slice(11, 16);
                const hFin = bloqueo.hasta.slice(11, 16);
                fechas.textContent = formatearFechaAdmin(desde);
                horario.textContent = `${hInicio} a ${hFin}`;
                if (hInicio === '00:00' && hFin === '00:00') {
                    const ultimoIncluido = desplazarDiaAgenda(hasta, -1);
                    horario.textContent = 'Día completo';
                    if (desde !== ultimoIncluido) {
                        fechas.append(' al ' + formatearFechaAdmin(ultimoIncluido));
                        horario.textContent = 'Varios días completos';
                    }
                }
                tarjeta.append(fechas, horario);
                if (bloqueo.motivo) {
                    const nota = document.createElement('p');
                    nota.className = 'agenda-tarjeta-nota';
                    nota.textContent = bloqueo.motivo;
                    tarjeta.append(nota);
                }
                const acciones = document.createElement('div');
                acciones.className = 'agenda-acciones-tarjeta';
                const cambiar = document.createElement('button');
                cambiar.type = 'button';
                cambiar.className = 'agenda-boton';
                cambiar.textContent = 'Editar';
                cambiar.disabled = pendiente;
                cambiar.addEventListener('click', () => editar(bloqueo));
                const quitar = document.createElement('button');
                quitar.type = 'button';
                quitar.className = 'agenda-boton agenda-boton-quitar';
                quitar.textContent = 'Quitar';
                quitar.disabled = pendiente;
                quitar.addEventListener('click', () => quitarBloqueo(bloqueo.id));
                acciones.append(cambiar, quitar);
                tarjeta.append(acciones);
                tarjetas.append(tarjeta);
            }
            lista.replaceChildren(tarjetas);
        } catch (error) {
            if (dialogo.open && version === solicitud) {
                contenidoLista = null;
                lista.innerHTML = '<p class="agenda-vacio">No se pudo cargar la agenda.</p>';
            }
            console.error('Error al cargar bloqueos:', error);
        }
    }

    async function quitarBloqueo(idBloqueo) {
        if (pendiente || !confirm('¿Quitar este bloqueo de la agenda?')) return;
        cambiarEstadoOcupado(true);
        try {
            const {data, error} = await db.rpc('denis_quitar_bloqueo', {p_barbero: id, p_id: idBloqueo});
            if (error) throw error;
            if (String(idEdicion) === String(idBloqueo)) restaurarFormulario();
            anunciar(data ? 'Bloqueo quitado.' : 'El bloqueo ya se había quitado.');
            await refrescar();
        } catch (error) {
            anunciar(error.message || 'No se pudo quitar el bloqueo.', 'error');
        } finally {
            cambiarEstadoOcupado(false);
        }
    }

    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (pendiente) return;
        const porHoras = tipo.value === 'horas';
        if (porHoras && inicio.value >= fin.value) {
            anunciar('La hora de regreso debe ser posterior a la hora de inicio.', 'error');
            return;
        }

        const desde = fecha.value + 'T' + (porHoras ? inicio.value : '00:00');
        const hasta = porHoras ? fecha.value + 'T' + fin.value
            : desplazarDiaAgenda(tipo.value === 'varios' ? ultimo.value : fecha.value, 1) + 'T00:00';

        cambiarEstadoOcupado(true);
        anunciar('Guardando…', 'proceso');
        try {
            const {data, error} = await db.rpc('denis_guardar_bloqueo', {
                p_barbero: id, p_id: idEdicion, p_desde: desde, p_hasta: hasta, p_motivo: motivo.value
            });
            if (error) throw error;
            const existentes = Number(data.turnos_existentes);
            const mensaje = existentes === 0 ? 'Bloqueo guardado.'
                : existentes === 1 ? 'Bloqueo guardado. Se conservó 1 turno existente en ese horario.'
                : `Bloqueo guardado. Se conservaron ${existentes} turnos existentes en ese horario.`;
            anunciar(mensaje, existentes > 0 ? 'aviso' : 'exito');
            restaurarFormulario();
            await refrescar();
        } catch (error) {
            anunciar(error.message || 'No se pudo guardar el bloqueo.', 'error');
        } finally {
            cambiarEstadoOcupado(false);
        }
    });

    for (const opcion of tipo) opcion.addEventListener('change', sincronizarCampos);
    fecha.addEventListener('change', sincronizarCampos);
    nuevo.addEventListener('click', () => {
        restaurarFormulario();
        anunciar('');
        form.querySelector('input[name="tipo-bloqueo"]:checked').focus();
    });
    cerrar.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('cancel', evento => { if (pendiente) evento.preventDefault(); });
    dialogo.addEventListener('close', () => {
        refrescarAgendaDenis = null;
        dialogo.remove();
    }, {once:true});
    restaurarFormulario();
    dialogo.showModal();
    refrescarAgendaDenis = refrescar;
    await refrescar();
}

let refrescarCatalogoDenis = null;

function crearDialogoCatalogoDenis(id, titulo, contenido) {
    if (document.getElementById(id)) return null;
    const dialogo = document.createElement('dialog');
    dialogo.id = id;
    dialogo.className = 'denis-dialogo denis-dialogo--precios';
    dialogo.setAttribute('aria-labelledby', id + '-titulo');
    dialogo.innerHTML = `
        <div class="agenda-cabecera">
            <h3 id="${id}-titulo">${escaparDenis(titulo)}</h3>
            <button class="agenda-cerrar" type="button" aria-label="Cerrar" data-cerrar autofocus>×</button>
        </div>
        ${contenido}`;
    document.body.appendChild(dialogo);
    const cerrar = dialogo.querySelector('[data-cerrar]');
    cerrar.addEventListener('click', () => dialogo.close());
    dialogo.addEventListener('cancel', evento => {
        if (cerrar.disabled) evento.preventDefault();
    });
    dialogo.addEventListener('close', () => dialogo.remove(), {once:true});
    return dialogo;
}

function mostrarCatalogoDenis() {
    const dialogo = crearDialogoCatalogoDenis('denis-catalogo','Catálogo de servicios', `
        <div class="agenda-contenido">
            <form class="agenda-panel agenda-formulario">
                <h4 data-titulo-form>Nuevo servicio</h4>
                <fieldset class="denis-edicion-catalogo">
                    <div class="agenda-campo">
                        <label for="denis-servicio-nombre">Nombre del servicio</label>
                        <input id="denis-servicio-nombre" name="nombre" type="text" maxlength="80" required>
                    </div>
                    <div class="agenda-campo">
                        <label for="denis-servicio-precio">Precio base en guaraníes</label>
                        <input id="denis-servicio-precio" name="precio" type="number" inputmode="numeric" min="0" max="999999999" step="1" required>
                    </div>
                    <label class="denis-mostrar-clave">
                        <input name="activo" type="checkbox" checked> Servicio activo
                    </label>
                </fieldset>
                <p class="agenda-aviso" data-estado role="status"></p>
                <div class="agenda-acciones-form">
                    <button class="agenda-boton agenda-boton-guardar" type="submit">Guardar servicio</button>
                    <button class="agenda-boton" type="button" data-cancelar-edicion hidden>Cancelar edición</button>
                </div>
            </form>
            <section class="agenda-panel agenda-bloqueos">
                <h4>Servicios del negocio</h4>
                <div data-lista><p class="agenda-vacio">Cargando servicios…</p></div>
            </section>
        </div>`);
    if (!dialogo) return;

    const form = dialogo.querySelector('form');
    const campos = form.querySelector('fieldset');
    const {nombre,precio,activo} = form.elements;
    const titulo = form.querySelector('[data-titulo-form]');
    const guardar = form.querySelector('[type="submit"]');
    const cancelar = form.querySelector('[data-cancelar-edicion]');
    const cerrar = dialogo.querySelector('[data-cerrar]');
    const estado = form.querySelector('[data-estado]');
    const lista = dialogo.querySelector('[data-lista]');
    let servicios = [];
    let edicion = null;
    let ultimaConsulta = 0;

    function avisar(texto, tipo) {
        estado.textContent = texto;
        estado.dataset.tipo = tipo;
    }

    function cambiarServicio(servicio) {
        edicion = servicio?.id ?? null;
        nombre.value = servicio?.nombre ?? '';
        precio.value = servicio?.precio_base ?? '';
        activo.checked = servicio?.activo ?? true;
        titulo.textContent = servicio ? 'Editar servicio' : 'Nuevo servicio';
        cancelar.hidden = !servicio;
    }

    async function refrescar() {
        const consulta = ++ultimaConsulta;
        const {data,error} = await db.rpc('denis_catalogo_admin');
        if (!dialogo.open || consulta !== ultimaConsulta) return;
        if (error) {
            lista.innerHTML = '<p class="agenda-vacio">No se pudo cargar el catálogo.</p>';
            return;
        }
        servicios = data;
        lista.innerHTML = `<ul class="agenda-lista">${servicios.map(s => `
            <li class="agenda-tarjeta">
                <p class="agenda-tarjeta-fecha">${escaparDenis(s.nombre)}</p>
                <p class="agenda-tarjeta-horario">${s.precio_base.toLocaleString('es-PY')} Gs · ${s.fijo ? 'Servicio fijo' : s.activo ? 'Activo' : 'Inactivo'}</p>
                ${s.fijo ? '' : `<div class="agenda-acciones-tarjeta"><button type="button" class="agenda-boton" data-id-servicio="${s.id}" ${guardar.disabled ? 'disabled' : ''}>Editar</button></div>`}
            </li>`).join('')}</ul>`;
    }

    lista.addEventListener('click', evento => {
        const boton = evento.target.closest('[data-id-servicio]');
        if (!boton || guardar.disabled) return;
        const servicio = servicios.find(s => String(s.id) === boton.dataset.idServicio);
        if (!servicio) return;
        cambiarServicio(servicio);
        avisar('', 'proceso');
        nombre.focus();
    });
    cancelar.addEventListener('click', () => {
        cambiarServicio(null);
        avisar('', 'proceso');
        nombre.focus();
    });
    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (guardar.disabled) return;
        const datos = {p_id:edicion, p_nombre:nombre.value.trim(), p_precio_base:precio.valueAsNumber, p_activo:activo.checked};
        guardar.disabled = cerrar.disabled = campos.disabled = cancelar.disabled = true;
        lista.querySelectorAll('button').forEach(boton => { boton.disabled = true; });
        avisar('Guardando…','proceso');
        try {
            const {error} = await db.rpc('denis_guardar_servicio_catalogo', datos);
            if (error) throw error;
            avisar(edicion ? 'Servicio actualizado.' : 'Servicio creado. Asignalo desde la ficha del profesional.','exito');
            cambiarServicio(null);
            await refrescar();
        } catch (error) {
            avisar(error.message || 'No se pudo guardar el servicio.', 'error');
        } finally {
            guardar.disabled = cerrar.disabled = campos.disabled = cancelar.disabled = false;
            lista.querySelectorAll('button').forEach(boton => { boton.disabled = false; });
        }
    });

    dialogo.addEventListener('close', () => { refrescarCatalogoDenis = null; }, {once:true});
    dialogo.showModal();
    refrescarCatalogoDenis = refrescar;
    void refrescar();
}

async function mostrarServiciosProfesionalDenis(id) {
    const profesional = barberos.find(b => String(b.id) === String(id) && !b.archivado_at);
    if (!profesional) return;
    const dialogo = crearDialogoCatalogoDenis('denis-asignar-servicios', 'Servicios de ' + profesional.nombre, `
        <div class="agenda-contenido agenda-contenido-unico">
            <form class="agenda-panel agenda-formulario">
                <p class="denis-ayuda">Marcá los servicios que realiza. Después podés ajustar sus importes desde Precios.</p>
                <fieldset class="denis-tarifas" data-servicios aria-label="Servicios que realiza" disabled hidden></fieldset>
                <p class="agenda-aviso" data-estado data-tipo="proceso" role="status">Cargando servicios…</p>
                <div class="agenda-acciones-form">
                    <button class="agenda-boton agenda-boton-guardar" type="submit" disabled>Guardar servicios</button>
                </div>
            </form>
        </div>`);
    if (!dialogo) return;
    const form = dialogo.querySelector('form');
    const lista = form.querySelector('[data-servicios]');
    const estado = form.querySelector('[data-estado]');
    const guardar = form.querySelector('[type="submit"]');
    const cerrar = dialogo.querySelector('[data-cerrar]');
    dialogo.showModal();
    try {
        const {data,error} = await db.rpc('denis_asignacion_servicios_admin', {p_barbero:id});
        if (error) throw error;
        if (!dialogo.open) return;
        lista.innerHTML = data.map(s => `
            <label class="agenda-tarjeta denis-servicio-opcion">
                <input type="checkbox" value="${s.id}" ${s.habilitado ? 'checked' : ''}>
                <span><strong>${escaparDenis(s.nombre)}</strong>
                    <small>Base · ${s.precio_base.toLocaleString('es-PY')} Gs</small>
                </span>
            </label>`).join('');
        lista.hidden = lista.disabled = guardar.disabled = false;
        estado.textContent = '';
    } catch (error) {
        estado.dataset.tipo = 'error';
        estado.textContent = 'No se pudieron cargar los servicios. Volvé a abrir esta ficha.';
        return;
    }

    form.addEventListener('submit', async evento => {
        evento.preventDefault();
        if (guardar.disabled) return;
        const servicios = [...lista.querySelectorAll('input:checked')].map(input => Number(input.value));
        guardar.disabled = cerrar.disabled = lista.disabled = true;
        estado.dataset.tipo = 'proceso';
        estado.textContent = 'Guardando…';
        try {
            const {error} = await db.rpc('denis_guardar_servicios_barbero', {p_barbero:id, p_servicios:servicios});
            if (error) throw error;
            dialogo.close();
            mostrarNotificacion('Servicios guardados', 'exito');
        } catch (error) {
            estado.dataset.tipo = 'error';
            estado.textContent = error.message || 'No se pudieron guardar los servicios.';
        } finally {
            guardar.disabled = cerrar.disabled = lista.disabled = false;
        }
    });
}

async function crearMiniaturaDenis(archivo) {
    const tipos = ['image/jpeg', 'image/png', 'image/webp'];
    if (archivo.type && !tipos.includes(archivo.type)) {
        throw new Error('Elegí una imagen JPG, PNG o WebP.');
    }
    if (archivo.size > 15 * 1024 * 1024) {
        throw new Error('Elegí una imagen de hasta 15 MB.');
    }

    const origen = URL.createObjectURL(archivo);
    try {
        const imagen = new Image();
        imagen.src = origen;
        try {
            await imagen.decode();
        } catch {
            throw new Error('No se pudo abrir la imagen. Elegí otro archivo.');
        }

        const escala = Math.min(1, 480 / Math.max(imagen.naturalWidth, imagen.naturalHeight));
        const lienzo = document.createElement('canvas');
        lienzo.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
        lienzo.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
        const contexto = lienzo.getContext('2d', {alpha:false});
        contexto.fillStyle = '#fff';
        contexto.fillRect(0, 0, lienzo.width, lienzo.height);
        contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);

        let url = lienzo.toDataURL('image/jpeg', 0.82);
        if (url.length > 131095) url = lienzo.toDataURL('image/jpeg', 0.6);
        if (url.length > 131095) throw new Error('La miniatura es demasiado pesada. Probá con otra imagen.');
        return url;
    } finally {
        URL.revokeObjectURL(origen);
    }
}

async function refrescarFotosProfesionalesDenis() {
    const solicitud = ++solicitudFotosDenis;
    const {data, error} = await db.rpc('denis_fotos_profesional_admin');
    if (solicitud !== solicitudFotosDenis) return;
    if (error) {
        console.warn('No se pudo actualizar la lista de fotos.', error.message);
        return;
    }

    const versiones = new Map(data.map(foto => [String(foto.barbero_id), foto.version]));
    const cambio = versiones.size !== fotosProfesionalesDenis.size ||
        [...versiones].some(([id, version]) => fotosProfesionalesDenis.get(id) !== version);
    fotosProfesionalesDenis = versiones;
    if (cambio && barberos.length) renderizarBarberosAdmin();
}

async function mostrarFotoProfesionalDenis(id) {
    const profesional = barberos.find(b => String(b.id) === String(id) && !b.archivado_at);
    if (!profesional) return;

    const dialogo = crearDialogoCatalogoDenis('denis-dialog-foto', 'Foto de ' + profesional.nombre, `
        <div class="agenda-contenido agenda-contenido-unico">
            <form class="agenda-panel agenda-formulario denis-foto-form">
                <p class="denis-ayuda">La foto es opcional y aparece en la tarjeta pública de Reservar.</p>
                <div class="agenda-tarjeta denis-foto-vista">
                    <img class="denis-foto-perfil" alt="" data-vista hidden>
                    <p data-resumen>Sin foto</p>
                </div>
                <div class="agenda-campo">
                    <label for="denis-foto-archivo">Imagen</label>
                    <input id="denis-foto-archivo" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="denis-foto-ayuda">
                    <small id="denis-foto-ayuda">JPG, PNG o WebP. Hasta 15 MB.</small>
                </div>
                <p class="agenda-aviso" data-estado role="status"></p>
                <div class="agenda-acciones-form">
                    <button class="agenda-boton agenda-boton-guardar" type="submit" disabled>Guardar foto</button>
                    <button class="agenda-boton agenda-boton-quitar" type="button" data-quitar hidden>Quitar foto</button>
                </div>
            </form>
        </div>`);
    if (!dialogo) return;

    const form = dialogo.querySelector('form');
    const input = form.querySelector('input');
    const img = dialogo.querySelector('[data-vista]');
    const resumen = dialogo.querySelector('[data-resumen]');
    const estado = form.querySelector('[data-estado]');
    const guardar = form.querySelector('[type="submit"]');
    const quitar = form.querySelector('[data-quitar]');
    const cerrar = dialogo.querySelector('[data-cerrar]');
    const versionActual = fotosProfesionalesDenis.get(String(id)) ?? null;
    let fotoGuardada = '';
    let nuevaFoto = '';
    let lectura = 0;

    function mostrarVista(foto, texto) {
        img.hidden = !foto;
        if (foto) img.src = foto;
        else img.removeAttribute('src');
        resumen.textContent = texto;
    }

    function avisar(texto, tipo) {
        estado.textContent = texto;
        estado.dataset.tipo = tipo;
    }

    input.addEventListener('change', async () => {
        const turno = ++lectura;
        nuevaFoto = '';
        guardar.disabled = true;
        const archivo = input.files[0];
        if (!archivo) {
            mostrarVista(fotoGuardada, versionActual ? 'Foto actual' : 'Sin foto');
            avisar('', '');
            return;
        }
        avisar('Preparando foto…', 'proceso');
        try {
            const resultado = await crearMiniaturaDenis(archivo);
            if (turno !== lectura || !dialogo.open) return;
            nuevaFoto = resultado;
            mostrarVista(resultado, 'Vista previa de la nueva foto');
            avisar('', '');
            guardar.disabled = false;
        } catch (error) {
            if (turno !== lectura || !dialogo.open) return;
            input.value = '';
            mostrarVista(fotoGuardada, versionActual ? 'Foto actual' : 'Sin foto');
            avisar(error.message || 'No se pudo preparar la foto.', 'error');
        }
    });

    async function guardarCambio(jpeg) {
        ++lectura;
        guardar.disabled = quitar.disabled = input.disabled = cerrar.disabled = true;
        avisar(jpeg ? 'Guardando…' : 'Quitando…', 'proceso');
        try {
            const {data:version, error} = await db.rpc('denis_guardar_foto_profesional', {
                p_barbero:id, p_version_actual:versionActual, p_jpeg:jpeg
            });
            if (error) throw error;
            ++solicitudFotosDenis;
            if (version) fotosProfesionalesDenis.set(String(id), version);
            else fotosProfesionalesDenis.delete(String(id));
            dialogo.close();
            renderizarBarberosAdmin();
            void refrescarFotosProfesionalesDenis();
            mostrarNotificacion(jpeg ? 'Foto guardada' : 'Foto quitada', 'exito');
        } catch (error) {
            avisar(error.message || 'No se pudo actualizar la foto.', 'error');
            quitar.disabled = input.disabled = cerrar.disabled = false;
            guardar.disabled = !nuevaFoto;
            if (error.code === 'PT409') {
                guardar.disabled = quitar.disabled = input.disabled = true;
                void refrescarFotosProfesionalesDenis();
            }
        }
    }

    form.addEventListener('submit', evento => {
        evento.preventDefault();
        if (nuevaFoto && !guardar.disabled) void guardarCambio(nuevaFoto.split(',')[1]);
    });
    quitar.addEventListener('click', () => {
        if (confirm('¿Quitar la foto de la tarjeta pública?')) void guardarCambio(null);
    });

    quitar.hidden = !versionActual;
    if (versionActual) mostrarVista('', 'Cargando foto actual…');
    dialogo.showModal();

    if (!versionActual) return;
    try {
        fotoGuardada = await DenisFotos.vista(db, versionActual);
        if (dialogo.open && lectura === 0) {
            mostrarVista(fotoGuardada, fotoGuardada ? 'Foto actual' : 'Vista previa no disponible');
        }
    } catch (_) {
        if (dialogo.open && lectura === 0) mostrarVista('', 'Vista previa no disponible');
    }
}
