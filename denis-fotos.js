(() => {
    const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    const JPEG = /^\/9j\/[A-Za-z0-9+/]+={0,2}$/;
    const miniaturas = new Map();

    async function cargar(cliente, versiones) {
        const nuevas = [...new Set(versiones.filter(v => UUID.test(v) && !miniaturas.has(v)))];
        for (let offset = 0; offset < nuevas.length; offset += 12) {
            const {data, error} = await cliente.rpc('denis_obtener_fotos_profesional', {
                p_versiones: nuevas.slice(offset, offset + 12)
            });
            if (error) throw error;
            for (const foto of data) {
                if (UUID.test(foto.version) && JPEG.test(foto.jpeg)) {
                    miniaturas.set(foto.version, 'data:image/jpeg;base64,' + foto.jpeg);
                }
            }
        }
    }

    function colocar(imagen) {
        const url = miniaturas.get(imagen.dataset.denisFoto);
        if (!url) return;
        imagen.addEventListener('error', () => { imagen.hidden = true; }, {once:true});
        imagen.src = url;
        imagen.hidden = false;
    }

    async function pintarTarjetas(cliente, contenedor) {
        const imagenes = [...contenedor.querySelectorAll('img[data-denis-foto]')];
        imagenes.forEach(colocar);
        const versiones = imagenes.map(img => img.dataset.denisFoto);
        const vigentes = new Set(versiones);
        for (const version of miniaturas.keys()) {
            if (!vigentes.has(version)) miniaturas.delete(version);
        }
        try {
            await cargar(cliente, versiones);
            imagenes.filter(img => img.isConnected && img.hidden).forEach(colocar);
        } catch (error) {
            console.warn('No se pudieron cargar las fotos del personal.', error.message);
        }
    }

    function identidad(version, nombreHTML) {
        if (!version || !UUID.test(version)) return nombreHTML;
        return `<div class="denis-identidad-con-foto">
            <img class="denis-foto-perfil" width="52" height="52" alt="" data-denis-foto="${version}" loading="lazy" decoding="async" hidden>
            ${nombreHTML}
        </div>`;
    }

    async function vista(cliente, version) {
        if (!version) return '';
        await cargar(cliente, [version]);
        return miniaturas.get(version) || '';
    }

    window.DenisFotos = {identidad, pintarTarjetas, vista};
})();
