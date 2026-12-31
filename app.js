// APP DEL CELULAR DE GINA
//
// Lee lo que sube la compu del local (gina_docs) y lo muestra: el dia, los
// productos con fotos y stock, las cuentas corrientes y los condicionales.
// Lo unico que escribe es la "cola": un producto nuevo con sus fotos, que la
// compu levanta sola y lo da de alta. Asi el local sigue siendo el dueño de
// los datos y nunca hay dos lugares editando lo mismo.
//
// Sin señal muestra lo ultimo que bajo (queda guardado en el telefono).

;(function () {
  'use strict'
  const N = window.NUBE
  const raiz = document.getElementById('app')
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const $ = (c) => { const s = Dinero.formatoPesos(Math.round((c || 0) / 100) * 100); return s.endsWith(',00') ? s.slice(0, -3) : s }
  const num = (n) => Number(n || 0).toLocaleString('es-AR')
  const iniciales = (s) => String(s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('')
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  const fecha = (f, hora) => { if (!f) return '—'; const d = new Date(f.length === 10 ? f + 'T12:00:00' : f); return d.getDate() + ' ' + MESES[d.getMonth()] + (hora ? ', ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : '') }
  const hace = (f) => { if (!f) return 'nunca'; const m = Math.round((Date.now() - new Date(f)) / 60000); return m < 1 ? 'recién' : m < 60 ? 'hace ' + m + ' min' : m < 1440 ? 'hace ' + Math.round(m / 60) + ' h' : fecha(f) }
  const guardar = (k, v) => { try { localStorage.setItem('gina.' + k, JSON.stringify(v)) } catch (e) { /* sin lugar */ } }
  const leer = (k) => { try { return JSON.parse(localStorage.getItem('gina.' + k)) } catch (e) { return null } }

  const P = {
    hoy: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
    productos: '<path d="M8 3 4 6v4h3v11h10V10h3V6l-4-3c-.5 1.5-2 2.5-4 2.5S8.5 4.5 8 3Z"/>',
    cargar: '<path d="M12 5v14M5 12h14"/>',
    cuentas: '<path d="M5 3h11a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2Z"/><path d="M8 8h6M8 12h6M8 16h3"/>',
    condicional: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    camara: '<path d="M4 8h3l2-3h6l2 3h3v11H4V8Z"/><circle cx="12" cy="13" r="3.5"/>',
    wa: '<path d="M4 20l1.5-4A8 8 0 1 1 9 19.5L4 20Z"/>',
    gastos: '<rect x="2.5" y="6" width="19" height="13" rx="2.5"/><path d="M2.5 10h19M16 14.5h2.5"/><path d="M6 6V4.5h12V6"/>',
    codigo: '<path d="M3 7V4h3M18 4h3v3M21 17v3h-3M6 20H3v-3M7 8v8M10 8v8M13 8v8M17 8v8"/>',
    salir: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>',
    clientas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.6.2 4.3 1.8 5 4.5"/>',
    mas: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
    actualizar: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>',
    regalo: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-1.5-3-5-3-5-1s3 1 5 1c1.5-3 5-3 5-1s-3 1-5 1"/>'
  }
  const ico = (n) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (P[n] || '') + '</svg>'

  function aviso (t, tipo) {
    const el = document.createElement('div')
    el.className = 'aviso ' + (tipo || '')
    el.textContent = t
    document.getElementById('avisos').appendChild(el)
    setTimeout(() => el.remove(), tipo === 'error' ? 5000 : 3000)
  }

  // --- sesion y pedidos a la nube -------------------------------------------

  let sesion = leer('sesion')

  async function pedir (metodo, ruta, { cuerpo, tipo, crudo, cabeceras, reintento } = {}) {
    if (sesion && sesion.vence < Date.now() + 60000 && ruta.indexOf('/auth/') !== 0) await renovar()
    const h = Object.assign({ apikey: N.clave }, cabeceras || {})
    if (sesion && ruta.indexOf('/auth/') !== 0) h.Authorization = 'Bearer ' + sesion.token
    if (cuerpo !== undefined && !crudo) h['Content-Type'] = 'application/json'
    if (tipo) h['Content-Type'] = tipo
    const r = await fetch(N.url + ruta, { method: metodo, headers: h, body: cuerpo === undefined ? undefined : crudo ? cuerpo : JSON.stringify(cuerpo) })
    if (r.status === 401 && !reintento && sesion) { await renovar(true); return pedir(metodo, ruta, { cuerpo, tipo, crudo, cabeceras, reintento: true }) }
    if (!r.ok) { const e = new Error((await r.text().catch(() => '')).slice(0, 200) || ('Error ' + r.status)); e.status = r.status; throw e }
    return r
  }

  async function entrar (email, password) {
    const r = await pedir('POST', '/auth/v1/token?grant_type=password', { cuerpo: { email, password } })
    const d = await r.json()
    sesion = { token: d.access_token, refresh: d.refresh_token, vence: Date.now() + d.expires_in * 1000, email }
    guardar('sesion', sesion)
  }

  async function renovar () {
    try {
      const d = await (await fetch(N.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: N.clave, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: sesion.refresh }) })).json()
      if (!d.access_token) throw new Error('vencida')
      sesion = Object.assign(sesion, { token: d.access_token, refresh: d.refresh_token, vence: Date.now() + d.expires_in * 1000 })
      guardar('sesion', sesion)
    } catch (e) { salir(); throw new Error('Volvé a entrar con tu usuario.') }
  }

  function salir () { sesion = null; guardar('sesion', null); login() }

  // --- datos ----------------------------------------------------------------

  let D = leer('docs') || {}
  // Productos editados en el celular que la compu todavia no aplico.
  const pendientes = {}
  // Gastos mandados desde aca que la compu todavia no devolvio en los datos.
  let gastosEnviados = []
  let bajado = leer('bajado')
  async function bajar () {
    const filas = await (await pedir('GET', '/rest/v1/gina_docs?select=clave,datos,actualizado')).json()
    D = {}
    // Las listas (ventas) quedan como lista: la fecha va en una propiedad aparte.
    for (const f of filas) D[f.clave] = Array.isArray(f.datos) ? Object.assign(f.datos.slice(), { _actualizado: f.actualizado }) : Object.assign({ _actualizado: f.actualizado }, f.datos)
    bajado = new Date().toISOString()
    guardar('docs', D)
    guardar('bajado', bajado)
  }

  // Las fotos son privadas: se bajan con el usuario y quedan en memoria.
  const fotos = {}
  function cargarFotos (cont) {
    cont.querySelectorAll('[data-foto]').forEach(async (el) => {
      const id = el.dataset.foto
      try {
        if (!fotos[id]) fotos[id] = pedir('GET', '/storage/v1/object/authenticated/fotos/' + id + '.jpg').then((r) => r.blob()).then((b) => URL.createObjectURL(b))
        el.style.backgroundImage = 'url(' + await fotos[id] + ')'
        el.textContent = ''
      } catch (e) { /* queda la inicial */ }
    })
  }

  // --- lector de codigos de barra con la camara -------------------------------
  // Android trae lector propio (BarcodeDetector). Donde no hay (iPhone) se usa
  // ZXing: zxing.js se baja recien la primera vez que se abre el lector.
  let zxing = null
  function cargarZxing () {
    if (window.ZXing) return Promise.resolve()
    return zxing || (zxing = new Promise((ok, mal) => {
      const s = document.createElement('script')
      s.src = 'zxing.js'
      s.onload = ok
      s.onerror = () => { zxing = null; mal(new Error('no se pudo bajar el lector (¿hay señal?)')) }
      document.head.appendChild(s)
    }))
  }
  function escanear () {
    return new Promise((resolver) => {
      const velo = document.createElement('div')
      velo.className = 'lector'
      velo.innerHTML = '<video playsinline muted autoplay></video><div class="lector-marco"></div><div class="lector-pie"><span>Apuntá al código de barras de la etiqueta</span><button class="btn bloque" id="lCerrar">Cancelar</button></div>'
      document.body.appendChild(velo)
      const video = velo.querySelector('video')
      let fin = false
      let stream = null
      let lector = null
      const terminar = (codigo) => {
        if (fin) return
        fin = true
        if (lector) try { lector.reset() } catch (e) { /* ya cerrado */ }
        if (stream) stream.getTracks().forEach((t) => t.stop())
        velo.remove()
        if (codigo && navigator.vibrate) navigator.vibrate(80)
        resolver(codigo ? String(codigo).trim() : null)
      }
      velo.querySelector('#lCerrar').addEventListener('click', () => terminar(null))
      ;(async () => {
        try {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('este navegador no deja usar la cámara')
          const formatos = 'BarcodeDetector' in window ? await BarcodeDetector.getSupportedFormats() : []
          if (formatos.length) {
            const det = new BarcodeDetector({ formats: formatos })
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
            video.srcObject = stream
            await video.play()
            const mirar = async () => {
              if (fin) return
              try { const r = await det.detect(video); if (r.length) return terminar(r[0].rawValue) } catch (e) { /* cuadro sin imagen todavia */ }
              setTimeout(mirar, 120)
            }
            mirar()
          } else {
            await cargarZxing()
            if (fin) return
            lector = new ZXing.BrowserMultiFormatReader()
            await lector.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (r) => { if (r) terminar(r.getText()) })
          }
        } catch (e) {
          aviso(e.name === 'NotAllowedError' ? 'Dale permiso a la cámara para leer códigos (en la configuración del navegador).' : 'No se pudo abrir la cámara: ' + (e.message || e), 'error')
          terminar(null)
        }
      })()
    })
  }
  // Codigos comparados sin mayusculas ni simbolos, como en la compu.
  const clave = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '')
  const porCodigo = (codigo) => (D.productos || []).find((p) => p.variantes.some((v) => clave(v.codigoBarras) === clave(codigo) || (v.sku && clave(v.sku) === clave(codigo))))
  // Leido en Productos y no encontrado: se pasa a Cargar ya escrito.
  let codigoParaCargar = ''

  // --- armazon ----------------------------------------------------------------

  const TABS = [['hoy', 'Hoy'], ['productos', 'Productos'], ['cargar', 'Cargar'], ['clientas', 'Clientas'], ['mas', 'Más']]
  const TITULOS = { hoy: 'Hoy', productos: 'Productos', cargar: 'Cargar producto', cuentas: 'Clientas', condicional: 'Clientas', apartados: 'Clientas', vales: 'Clientas', gastos: 'Gastos', mas: 'Más' }
  // A que boton de abajo pertenece cada pantalla.
  const GRUPO = { cuentas: 'clientas', condicional: 'clientas', apartados: 'clientas', vales: 'clientas', gastos: 'mas' }
  const SUB_CLIENTAS = [['cuentas', 'Deben'], ['condicional', 'Condicionales'], ['apartados', 'Apartados'], ['vales', 'Vales']]
  let ultimaClientas = leer('subClientas') || 'cuentas'

  // La ayuda de cada pestaña (el "?" de arriba): pasos cortos, sin palabras tecnicas.
  const AYUDA = {
    hoy: [['Lo del día', 'Arriba ves lo vendido hoy, el ticket promedio y si la caja del local está abierta.'], ['Cierres de caja', 'Cada vez que cierran la caja aparece acá: lo vendido por medio de pago y si el efectivo cerró justo, faltó o sobró.'], ['De dónde salen los datos', 'Los sube la compu del local cada minuto, si está prendida y con internet. Arriba a la derecha dice hace cuánto llegaron.'], ['Reponer', 'Abajo aparecen las prendas que llegaron al mínimo: hay que pedirlas.']],
    productos: [['Buscar', 'Escribí el nombre o tocá el botón del código de barras y apuntá la cámara a la etiqueta: te abre la prenda.'], ['Ver y editar', 'Tocá una prenda para ver el stock por talle y color. Con "Editar" cambiás nombre, precio, costo, fotos y el stock contado.'], ['Si no está cargada', 'Si escaneás algo que no existe, te ofrece cargarlo con ese código ya puesto.']],
    cargar: [['Igual que en la compu', 'Elegí Ropa, Joyería o Marroquinería, sacá fotos y escribí el nombre con el color ("Pantalón rústico negro"): el color se completa solo.'], ['Precio', 'Poné el costo y el % de ganancia: el precio se calcula solo. Si no sabés el costo, poné solo el precio.'], ['Talles y combinaciones', 'Escribí los talles separados por espacio y tocá "Generar combinaciones". En cada una ponés el stock y, si la etiqueta trae código, lo leés con la cámara.'], ['Enviar', 'Tocá "Enviar a la compu del local": en un minuto aparece en el sistema con sus códigos para imprimir las etiquetas.']],
    gastos: [['Cargar un gasto', 'Tocá "Cargar un gasto": el monto, de qué es (Alquiler, Luz, Bolsas…), con qué se pagó y la fecha.'], ['Efectivo de la caja', 'Si elegís "Efectivo de la caja", sale de la caja del local (si está abierta). Si no, queda anotado aparte.'], ['Cuánto va del mes', 'Arriba ves lo gastado este mes y el anterior. En la compu, en Reportes, ves la ganancia neta (ganancia menos gastos).']],
    cuentas: [['Quién debe', 'La lista de clientas con deuda, la más vencida primero.'], ['Resumen en PDF', 'Tocá una clienta, elegí el período y "Armar el PDF": sale todo lo que se llevó prenda por prenda, los pagos con fecha y hora, y el saldo. Se comparte directo por WhatsApp.'], ['Saldo a favor', 'Las que pagaron de más: cuánto tienen para usar en otra compra.'], ['Al día', 'En "Al día" están las que ya no deben: también se les puede sacar el resumen.']],
    condicional: [['Ropa afuera', 'Las clientas que se llevaron ropa a probar y para cuándo la tienen que traer. Las vencidas, en rojo.'], ['Recordarle', 'Tocá el condicional y "Escribirle por WhatsApp": le llega la lista de lo que se llevó.']],
    apartados: [['Prendas apartadas', 'Las clientas que dejaron seña: cuánto pagaron, cuánto falta y hasta cuándo se guarda.'], ['Avisarle', 'Tocá el apartado y "Escribirle por WhatsApp" para recordarle que lo pase a buscar.']],
    vales: [['Vales de regalo', 'Los vales vendidos que todavía tienen saldo, para quién son y cuándo vencen.']],
    mas: [['Gastos', 'Para cargar lo que se paga (alquiler, luz, bolsas) y ver cuánto va del mes.'], ['Actualizar', 'Los datos se actualizan solos cada minuto. También podés tocar "Actualizar ahora" o tirar la pantalla para abajo.']]
  }
  AYUDA.hoy = [['Elegí el período', 'Arriba: Hoy, Ayer, 7 días, 30 días o el Mes. Todo lo de abajo cambia según lo que elijas.'], ['Ganancia', 'Es lo vendido menos lo que costó la mercadería. "Te queda" es la ganancia menos los gastos cargados. Si un producto no tiene el costo cargado, la ganancia sale más alta de lo real.'], ['Día por día', 'Cada barra es un día: lo claro es lo vendido y lo oscuro lo que se ganó. Tocá un día para ver sus ventas hora por hora.'], ['Mapa de horas', 'Cada cuadrito es un día de la semana a una hora: más oscuro, más plata. Sirve para saber cuándo tiene que haber más chicas.'], ['Comparación', 'Al lado de lo vendido ves si es más o menos que el mismo día de la semana pasada (o que el período anterior).'], ['Estrellas y lo que no se vende', 'Los productos que más salen y los que tienen stock pero no se vendieron: candidatos a promo.'], ['Horas y días', 'Cuándo entra más gente: sirve para armar los horarios de las chicas.'], ['Caja en vivo', 'Si la caja está abierta, ves el efectivo que debería haber y cada ingreso, gasto o retiro.'], ['Tocá una venta', 'En Últimas ventas, tocá una para ver qué prendas se llevaron, quién la cobró y con qué pagó.']]
  function mostrarAyuda (ruta) {
    const pasos = AYUDA[ruta] || []
    hoja('<h3 style="margin:0 0 4px">Cómo se usa: ' + TITULOS[ruta] + '</h3><div class="ayuda-pasos">' + pasos.map(([t, d], i) => '<div><span>' + (i + 1) + '</span><div><b>' + t + '</b><p>' + d + '</p></div></div>').join('') + '</div><p class="mini muted">¿Dudas? Escribile a Pablo.</p>')
  }

  // Hace cuanto llego lo ultimo de la compu. El "latido" se manda cada 5 minutos
  // aunque no haya cambios: si es viejo, la compu esta apagada o sin internet.
  function ultimoDato () { const r = D.resumen; return r ? (r.latido && r.latido > (r._actualizado || '') ? r.latido : r._actualizado) : null }
  function armazon (ruta) {
    const actualizado = ultimoDato()
    const grupo = GRUPO[ruta] || ruta
    const viejo = actualizado && (Date.now() - new Date(actualizado)) > 20 * 60000 && D.resumen.latido
    raiz.innerHTML = '<header class="cab"><img src="logo.png" alt=""><h1>' + TITULOS[ruta] + '</h1><div class="estado" id="estado">' + (actualizado ? 'Datos de la compu<br>' + esc(hace(actualizado)) : '') + '</div><button class="ayuda" id="ayuda" aria-label="Ayuda">?</button></header>' +
      '<div class="tirar" id="tirar">' + ico('actualizar') + '<span>Soltá para actualizar</span></div>' +
      (viejo ? '<div class="alerta-compu">⚠️ La compu del local no manda datos desde ' + esc(hace(actualizado)) + '. ¿Está apagada o sin internet? Lo que ves puede estar desactualizado.</div>' : '') +
      '<main class="contenido" id="cont"></main>' +
      '<nav class="tabbar">' + TABS.map(([k, n]) => '<a href="#/' + (k === 'clientas' ? ultimaClientas : k) + '" class="' + (k === grupo ? 'activo ' : '') + (k === 'cargar' ? 'cargar' : '') + '">' + ico(k) + '<span>' + n + '</span></a>').join('') + '</nav>'
    raiz.querySelector('#ayuda').addEventListener('click', () => mostrarAyuda(ruta))
  }

  const rutaActual = () => { const r = (location.hash.replace(/^#\//, '') || 'hoy').split('/')[0]; return r === 'clientas' ? ultimaClientas : r }
  function dibujarRuta (p) {
    armazon(p)
    PANTALLAS[p](document.getElementById('cont'))
  }
  async function ir () {
    if (!sesion) return login()
    const ruta = rutaActual()
    const p = PANTALLAS[ruta] ? ruta : 'hoy'
    if (GRUPO[p] === 'clientas') { ultimaClientas = p; guardar('subClientas', p) }
    dibujarRuta(p)
    window.scrollTo(0, 0)
    if (p !== 'cargar') await refrescar(p)
  }
  // Baja lo nuevo y redibuja en el mismo lugar (sin saltar arriba), salvo que
  // haya una ventana abierta o se este cargando algo.
  let refrescando = false
  async function refrescar (p, avisar) {
    if (refrescando) return
    refrescando = true
    try {
      const antes = JSON.stringify(D.resumen && D.resumen._actualizado) + (D.productos && D.productos._actualizado)
      await bajar()
      const cambio = antes !== JSON.stringify(D.resumen && D.resumen._actualizado) + (D.productos && D.productos._actualizado)
      if (rutaActual() === p && !document.querySelector('.velo') && (cambio || avisar)) { const y = window.scrollY; dibujarRuta(p); window.scrollTo(0, y) } else { const est = document.getElementById('estado'); if (est && ultimoDato()) est.innerHTML = 'Datos de la compu<br>' + esc(hace(ultimoDato())) }
      if (avisar) aviso('Actualizado.', 'ok')
    } catch (e) {
      const est = document.getElementById('estado')
      if (est) est.innerHTML = 'Sin conexión<br>' + esc(bajado ? 'datos de ' + hace(bajado) : '')
      if (avisar) aviso('No se pudo actualizar. ¿Hay señal?', 'error')
    } finally { refrescando = false }
  }
  // Cada minuto, con la app a la vista (no en Cargar, para no tocar lo que se escribe).
  setInterval(() => { const p = rutaActual(); if (sesion && document.visibilityState === 'visible' && p !== 'cargar' && PANTALLAS[p]) refrescar(p) }, 60000)
  document.addEventListener('visibilitychange', () => { const p = rutaActual(); if (sesion && document.visibilityState === 'visible' && p !== 'cargar' && PANTALLAS[p]) refrescar(p) })
  // Tirar la pantalla para abajo estando arriba de todo.
  ;(function () {
    let y0 = null
    let tirado = 0
    document.addEventListener('touchstart', (e) => { y0 = window.scrollY <= 0 && !document.querySelector('.velo') && rutaActual() !== 'cargar' ? e.touches[0].clientY : null; tirado = 0 }, { passive: true })
    document.addEventListener('touchmove', (e) => {
      if (y0 == null) return
      tirado = e.touches[0].clientY - y0
      const el = document.getElementById('tirar')
      if (el) { el.style.height = Math.max(0, Math.min(70, tirado / 2)) + 'px'; el.classList.toggle('listo', tirado > 110) }
    }, { passive: true })
    document.addEventListener('touchend', () => {
      const el = document.getElementById('tirar')
      if (el) el.style.height = '0px'
      if (y0 != null && tirado > 110) refrescar(rutaActual(), true)
      y0 = null
    })
  })()

  function login () {
    raiz.innerHTML = '<div class="login"><div class="card"><img src="logo.png" alt=""><div class="campo"><span>Email</span><input class="input" id="lEmail" type="email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></div><div class="campo"><span>Contraseña</span><div style="position:relative"><input class="input" id="lPass" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" style="padding-right:56px"><button type="button" id="lVer" style="position:absolute;right:6px;top:6px;height:34px;border:0;background:transparent;font-size:13px;color:var(--muted)">Ver</button></div></div><button class="btn primario bloque" id="lOk">Entrar</button><p class="mini muted" style="text-align:center;margin-top:14px">Para ver la tienda desde el celular. Los datos los sube la compu del local.</p></div></div>'
    const ok = async () => {
      const b = raiz.querySelector('#lOk')
      b.disabled = true; b.textContent = 'Entrando…'
      try { await entrar(raiz.querySelector('#lEmail').value.trim().toLowerCase(), raiz.querySelector('#lPass').value); location.hash = '#/hoy'; ir() } catch (e) { aviso(e.status === 400 ? (/confirm/i.test(e.message) ? 'Falta confirmar el email de este usuario.' : 'Email o contraseña incorrectos. Tocá "Ver" para revisar lo que escribiste (mayúsculas incluidas).') : 'No se pudo entrar. ¿Hay señal?', 'error'); b.disabled = false; b.textContent = 'Entrar' }
    }
    raiz.querySelector('#lVer').addEventListener('click', () => { const p = raiz.querySelector('#lPass'); const ver = p.type === 'password'; p.type = ver ? 'text' : 'password'; raiz.querySelector('#lVer').textContent = ver ? 'Ocultar' : 'Ver' })
    raiz.querySelector('#lOk').addEventListener('click', ok)
    raiz.querySelector('#lPass').addEventListener('keydown', (e) => { if (e.key === 'Enter') ok() })
  }

  function hoja (html) {
    const v = document.createElement('div')
    v.className = 'velo'
    v.innerHTML = '<div class="hoja"><div class="asa"></div>' + html + '</div>'
    v.addEventListener('click', (e) => { if (e.target === v) v.remove() })
    document.body.appendChild(v)
    return v
  }

  // --- cuenta corriente: detalle y resumen en PDF ---------------------------

  function detalleCuenta (x) {
    const texto = 'Hola ' + x.nombre.split(' ')[0] + '! Te paso el resumen de tu cuenta en ' + (D.listas ? D.listas.negocio : 'la tienda') + ':\n\n' + x.pendientes.map((p) => '• ' + fecha(p.fecha) + ' — ' + (p.nota || 'Compra') + ': ' + $(p.pendiente) + (p.vencida ? ' (vencida)' : ' (vence ' + fecha(p.vence) + ')')).join('\n') + '\n\nTotal: ' + $(x.deuda) + '.' + (x.saldoFavor ? ' Tenés ' + $(x.saldoFavor) + ' a favor.' : '') + ' ¡Gracias!'
    const movs = x.movimientos || []
    const v = hoja('<h3 style="margin:0">' + esc(x.nombre) + '</h3><div class="muted mini">' + esc(x.telefono || 'sin celular') + '</div><div class="entre mt"><span>' + (x.deuda < 0 ? 'A favor' : 'Debe') + '</span><b class="num" style="font-size:22px">' + $(Math.abs(x.deuda)) + '</b></div>' + (x.saldoFavor ? '<div class="entre"><span>Saldo a favor</span><b class="num" style="font-size:18px;color:var(--ok)">' + $(x.saldoFavor) + '</b></div>' : '') +
      '<div class="card mt" style="padding:12px"><div class="nombre" style="margin-bottom:8px">Resumen en PDF</div><div class="mini muted" style="margin-bottom:8px">Todo lo que se llevó (prenda por prenda), los pagos, con fecha y hora, y el saldo. Para mandarle a la clienta.</div>' +
      '<select class="input" id="ccDesde" style="height:40px;font-size:14px"><option value="">Toda la cuenta</option><option value="30">Últimos 30 días</option><option value="90">Últimos 3 meses</option><option value="180">Últimos 6 meses</option><option value="mes">Este mes</option></select>' +
      '<button class="btn primario bloque mt" id="ccPdf">Armar el PDF</button></div>' +
      (x.pendientes.length ? '<h2>Deudas pendientes</h2><div class="card lista">' + x.pendientes.map((p) => '<div><div class="crece"><div class="nombre">' + esc(p.nota || 'Compra') + '</div><div class="mini muted">' + esc(fecha(p.fecha)) + '</div></div><div style="text-align:right"><b class="num">' + $(p.pendiente) + '</b><div>' + (p.vencida ? '<span class="badge bad">vencida ' + p.diasVencida + ' d</span>' : '<span class="badge">vence ' + esc(fecha(p.vence)) + '</span>') + '</div></div></div>').join('') + '</div>' : '') +
      (movs.length ? '<h2>Movimientos</h2><div class="card lista">' + movs.slice().reverse().slice(0, 30).map((m) => '<div><div class="crece"><div class="nombre">' + esc(m.tipo === 'pago' ? 'Pago' + (m.medio ? ' · ' + m.medio : '') : (m.nota || 'Compra')) + '</div><div class="mini muted">' + esc(fecha(m.fecha, true)) + (m.venta ? ' · ' + ((n) => n === 1 ? '1 prenda' : num(n) + ' prendas')(m.venta.items.reduce((s, i) => s + i.cantidad, 0)) : '') + (m.tipo === 'pago' && m.nota ? ' · ' + esc(m.nota) : '') + '</div></div><div style="text-align:right"><b class="num" style="color:' + (m.tipo === 'pago' ? 'var(--ok)' : 'inherit') + '">' + (m.tipo === 'pago' ? '− ' : '+ ') + $(m.monto) + '</b><div class="mini muted">saldo ' + $(m.saldo) + '</div></div></div>').join('') + '</div>' : '') +
      (x.telefono && x.deuda > 0 ? '<button class="btn wa bloque mt" id="wa">' + ico('wa') + 'Mandarle el resumen por WhatsApp</button>' : '') + '<p class="mini muted">Los pagos se cargan en la compu del local (Cuentas corrientes).</p>')
    const b = v.querySelector('#wa')
    if (b) b.addEventListener('click', () => whatsapp(x.telefono, texto))
    const bp = v.querySelector('#ccPdf')
    bp.addEventListener('click', async () => {
      if (!x.movimientos) { aviso('Falta actualizar el programa de la compu del local para tener el detalle.', 'error'); return }
      const k = v.querySelector('#ccDesde').value
      const hoyD = new Date()
      const desde = !k ? null : k === 'mes' ? new Date(hoyD.getFullYear(), hoyD.getMonth(), 1) : new Date(hoyD.getFullYear(), hoyD.getMonth(), hoyD.getDate() - Number(k))
      bp.disabled = true; bp.textContent = 'Armando…'
      try {
        const blob = await resumenPDF(x, desde)
        const nombre = 'Resumen de cuenta - ' + x.nombre.replace(/[\\/:*?"<>|]/g, '') + ' - ' + hoyD.toISOString().slice(0, 10) + '.pdf'
        await compartirPDF(blob, nombre, x)
      } catch (e) { aviso('No se pudo armar el PDF: ' + (e.message || e), 'error') }
      bp.disabled = false; bp.textContent = 'Armar el PDF'
    })
  }

  async function compartirPDF (blob, nombre, x) {
    const archivo = new File([blob], nombre, { type: 'application/pdf' })
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try {
        await navigator.share({ files: [archivo], title: nombre, text: 'Resumen de tu cuenta en ' + ((D.listas && D.listas.negocio) || 'la tienda') })
        return
      } catch (e) { if (e && e.name === 'AbortError') return }
    }
    // Sin "Compartir" (una compu, o un celular viejo): se descarga.
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = nombre
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    aviso('PDF descargado: mandalo desde Descargas' + (x.telefono ? ' por WhatsApp.' : '.'))
  }

  // El resumen: encabezado con el logo y el negocio, la clienta, los numeros
  // del periodo, y renglon por renglon cada compra (con sus prendas) y cada
  // pago, con fecha, hora y el saldo que iba quedando.
  async function resumenPDF (x, desde) {
    const d = PDF.nuevo()
    const L = 40
    const R = d.ANCHO - 40
    const NEGRO = [0.11, 0.1, 0.09]
    const GRIS = [0.45, 0.43, 0.4]
    const CLARO = [0.85, 0.82, 0.77]
    const CREMA = [0.97, 0.955, 0.925]
    const ROJO = [0.7, 0.15, 0.12]
    const VERDE = [0.1, 0.45, 0.25]
    const negocio = (D.listas && D.listas.negocio) || 'Gina Joyas & Boutique'
    const datos = (D.listas && D.listas.datos) || ''
    const dd = (n) => String(n).padStart(2, '0')
    const fechaL = (f) => { const t = new Date(f.length === 10 ? f + 'T12:00:00' : f); return dd(t.getDate()) + '/' + dd(t.getMonth() + 1) + '/' + t.getFullYear() }
    const horaL = (f) => { const t = new Date(f); return dd(t.getHours()) + ':' + dd(t.getMinutes()) }
    const P = (c) => $(c).replace(/ /g, ' ')
    const ahora = new Date()

    const todos = (x.movimientos || []).slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
    const antes = desde ? todos.filter((m) => new Date(m.fecha) < desde) : []
    const movs = desde ? todos.filter((m) => new Date(m.fecha) >= desde) : todos
    const saldoAnterior = antes.length ? antes[antes.length - 1].saldo : 0
    const compras = movs.filter((m) => m.tipo === 'cargo').reduce((s, m) => s + m.monto, 0)
    const pagos = movs.filter((m) => m.tipo === 'pago').reduce((s, m) => s + m.monto, 0)

    const logo = await PDF.jpegDe('logo.png', 300)
    if (logo) d.ponerImagen(logo.datos, logo.ancho, logo.alto)

    let y = 40
    // Encabezado de la primera hoja
    let xTxt = L
    if (logo) { const h = 58; const w = h * logo.ancho / logo.alto; d.imagen(L, y, w, h); xTxt = L + w + 14 }
    d.texto(negocio, xTxt, y + 18, { tam: 16, negrita: true, color: NEGRO })
    let yd = y + 33
    for (const r of String(datos).split('\n').filter(Boolean).slice(0, 3)) { d.texto(r, xTxt, yd, { tam: 8.5, color: GRIS }); yd += 11 }
    d.texto('RESUMEN DE CUENTA', R, y + 16, { tam: 13, negrita: true, color: NEGRO, alinear: 'der' })
    d.texto('Emitido el ' + fechaL(ahora.toISOString()) + ' a las ' + horaL(ahora.toISOString()), R, y + 30, { tam: 8.5, color: GRIS, alinear: 'der' })
    d.texto(desde ? 'Período: ' + fechaL(desde.toISOString()) + ' al ' + fechaL(ahora.toISOString()) : 'Período: toda la cuenta', R, y + 42, { tam: 8.5, color: GRIS, alinear: 'der' })
    y = Math.max(y + 66, yd + 8)
    d.linea(L, y, R, y, NEGRO, 1)
    y += 18

    // La clienta
    d.texto('Clienta', L, y, { tam: 8, color: GRIS })
    d.texto(x.nombre, L, y + 15, { tam: 13, negrita: true, color: NEGRO })
    const contacto = [x.telefono, x.email].filter(Boolean).join('  ·  ')
    if (contacto) d.texto(contacto, L, y + 28, { tam: 9, color: GRIS })
    y += contacto ? 44 : 32

    // Los numeros
    const cajas = [
      desde ? ['Saldo anterior', P(saldoAnterior), NEGRO] : null,
      ['Compras a cuenta', P(compras), NEGRO],
      ['Pagos', P(pagos), VERDE],
      [x.deuda < 0 ? 'Saldo a favor' : 'Saldo actual', P(Math.abs(x.deuda)), x.deuda > 0 ? ROJO : VERDE],
      x.saldoFavor ? ['A favor', P(x.saldoFavor), VERDE] : null
    ].filter(Boolean)
    const gap = 8
    const cw = (R - L - gap * (cajas.length - 1)) / cajas.length
    cajas.forEach(([t, val, color], i) => {
      const cx = L + i * (cw + gap)
      d.rect(cx, y, cw, 42, /^Saldo (actual|a favor)$/.test(t) ? CREMA : null, CLARO)
      d.texto(t, cx + 9, y + 14, { tam: 8, color: GRIS })
      d.texto(val, cx + 9, y + 32, { tam: 13, negrita: true, color })
    })
    y += 54
    if (x.vencido > 0) { d.texto('Vencido: ' + P(x.vencido) + (x.desde ? '  ·  debe desde el ' + fechaL(x.desde) : ''), L, y, { tam: 9, negrita: true, color: ROJO }); y += 16 }
    y += 6

    // La tabla
    const CF = L + 4 // fecha
    const CD = L + 76 // detalle
    const CC = R - 150 // cargo (alineado a la derecha)
    const CP = R - 78 // pago
    const CS = R - 4 // saldo
    const anchoDet = CC - 60 - CD
    const BAJO = d.ALTO - 50
    const cabecera = () => {
      d.rect(L, y, R - L, 18, NEGRO)
      const o = { tam: 8, negrita: true, color: [1, 1, 1] }
      d.texto('FECHA', CF, y + 12, o); d.texto('DETALLE', CD, y + 12, o)
      d.texto('COMPRA', CC, y + 12, Object.assign({ alinear: 'der' }, o)); d.texto('PAGO', CP, y + 12, Object.assign({ alinear: 'der' }, o)); d.texto('SALDO', CS, y + 12, Object.assign({ alinear: 'der' }, o))
      y += 31
    }
    const lugar = (alto, sinTabla) => {
      if (y + alto <= BAJO) return
      d.hojaNueva()
      y = 40
      d.texto(negocio + '  ·  Resumen de cuenta de ' + x.nombre + ' (continúa)', L, y, { tam: 9, color: GRIS })
      y += 14
      if (sinTabla) y += 10
      else cabecera()
    }
    cabecera()

    if (desde) {
      lugar(18)
      d.texto(fechaL(desde.toISOString()), CF, y, { tam: 9, color: GRIS })
      d.texto('Saldo anterior', CD, y, { tam: 9.5, negrita: true, color: NEGRO })
      d.texto(P(saldoAnterior), CS, y, { tam: 9.5, negrita: true, color: NEGRO, alinear: 'der' })
      y += 8; d.linea(L, y, R, y, CLARO); y += 12
    }
    if (!movs.length) {
      lugar(20)
      d.texto('No hay movimientos en este período.', CD, y, { tam: 10, color: GRIS })
      y += 20
    }

    for (const m of movs) {
      const esPago = m.tipo === 'pago'
      let titulo
      if (esPago) titulo = m.medio === 'Devolución' ? 'Devolución' : 'Pago' + (m.medio ? ' en ' + m.medio.toLowerCase() : '')
      else if (m.venta) titulo = 'Compra N° ' + m.venta.numero
      else titulo = m.nota || 'Cargo'
      const notaExtra = esPago ? m.nota : (!m.venta && m.nota && m.nota !== titulo ? m.nota : '')
      // Renglones de las prendas
      const prendas = m.venta ? m.venta.items.map((i) => {
        const desc = [i.nombre, i.marca, i.color, i.talle ? 'talle ' + i.talle : ''].filter(Boolean).join(' · ')
        return { texto: i.cantidad + ' × ' + desc, monto: P(i.total != null ? i.total : i.precio * i.cantidad), unit: i.cantidad > 1 ? '(' + P(i.precio) + ' c/u)' : '', devuelto: i.devuelto }
      }) : []
      const extras = []
      if (m.venta) {
        if (m.venta.descuento) extras.push(['Descuento', '− ' + P(m.venta.descuento)])
        if (m.venta.recargo) extras.push(['Recargo', '+ ' + P(m.venta.recargo)])
        extras.push(['Total de la compra', P(m.venta.total)])
        for (const p of m.venta.pagos) extras.push(['Pagó en el momento (' + String(p.nombre).toLowerCase() + ')', '− ' + P(p.monto)])
        extras.push(['Quedó a cuenta', P(m.monto)])
      }
      const lineasTit = d.partir(titulo, anchoDet, 9.5, true)
      const lineasNota = notaExtra ? d.partir(notaExtra, anchoDet, 8.5) : []
      const lineasPr = prendas.map((pr) => d.partir(pr.texto, CC - 60 - 62 - (CD + 8), 8.5))
      const alto = lineasTit.length * 12 + lineasNota.length * 11 + lineasPr.reduce((s, l) => s + l.length * 11 + 1, 0) + extras.length * 11 + (prendas.length ? 6 : 0) + 14
      lugar(Math.min(alto, BAJO - 120))

      const y0 = y
      d.texto(fechaL(m.fecha), CF, y, { tam: 9, color: NEGRO })
      d.texto(horaL(m.fecha) + ' h', CF, y + 11, { tam: 8, color: GRIS })
      lineasTit.forEach((t, i) => d.texto(t, CD, y + i * 12, { tam: 9.5, negrita: true, color: NEGRO }))
      if (esPago) d.texto(P(m.monto), CP, y, { tam: 9.5, negrita: true, color: VERDE, alinear: 'der' })
      else d.texto(P(m.monto), CC, y, { tam: 9.5, negrita: true, color: NEGRO, alinear: 'der' })
      d.texto(P(m.saldo), CS, y, { tam: 9.5, negrita: true, color: m.saldo > 0 ? NEGRO : VERDE, alinear: 'der' })
      y += lineasTit.length * 12
      for (const t of lineasNota) { d.texto(t, CD, y, { tam: 8.5, color: GRIS }); y += 11 }
      if (prendas.length) y += 2
      prendas.forEach((pr, i) => {
        lugar(12)
        lineasPr[i].forEach((t, j) => {
          d.texto(t, CD + 8, y, { tam: 8.5, color: NEGRO })
          if (j === 0) d.texto(pr.monto, CC - 60, y, { tam: 8.5, color: NEGRO, alinear: 'der' })
          y += 11
        })
        if (pr.unit || pr.devuelto) { d.texto([pr.unit, pr.devuelto ? 'devolvió ' + pr.devuelto : ''].filter(Boolean).join('  ·  '), CD + 16, y - 1, { tam: 7.5, color: GRIS }); y += 10 }
      })
      if (extras.length) {
        y += 2
        for (const [t, val] of extras) {
          lugar(12)
          const fuerte = t === 'Quedó a cuenta'
          d.texto(t, CD + 8, y, { tam: 8.5, negrita: fuerte, color: fuerte ? NEGRO : GRIS })
          d.texto(val, CC - 60, y, { tam: 8.5, negrita: fuerte, color: fuerte ? NEGRO : GRIS, alinear: 'der' })
          y += 11
        }
      }
      y = Math.max(y, y0 + 22) + 2
      d.linea(L, y, R, y, CLARO)
      y += 13
    }

    // Lo que queda por pagar
    if (x.pendientes && x.pendientes.length) {
      lugar(40 + x.pendientes.length * 13, true)
      y += 6
      d.texto('Lo que queda por pagar', L, y, { tam: 11, negrita: true, color: NEGRO })
      y += 14
      for (const p of x.pendientes) {
        lugar(14, true)
        d.texto(fechaL(p.fecha) + '  ·  ' + (p.nota || 'Compra'), L + 4, y, { tam: 9, color: NEGRO })
        d.texto(p.vencida ? 'vencida hace ' + p.diasVencida + ' días' : 'vence el ' + fechaL(p.vence), CP, y, { tam: 8.5, color: p.vencida ? ROJO : GRIS, alinear: 'der' })
        d.texto(P(p.pendiente), CS, y, { tam: 9, negrita: true, color: NEGRO, alinear: 'der' })
        y += 13
      }
    }
    lugar(76, true)
    y += 8
    d.rect(L, y, R - L, 30, CREMA, CLARO)
    d.texto(x.deuda < 0 ? 'SALDO A FAVOR AL ' + fechaL(ahora.toISOString()) : 'TOTAL ADEUDADO AL ' + fechaL(ahora.toISOString()), L + 12, y + 19, { tam: 10, negrita: true, color: NEGRO })
    d.texto(P(Math.abs(x.deuda)), R - 12, y + 20, { tam: 14, negrita: true, color: x.deuda > 0 ? ROJO : VERDE, alinear: 'der' })
    y += 44
    if (x.saldoFavor) { d.texto('Además tiene ' + P(x.saldoFavor) + ' de saldo a favor para usar en otra compra o en su cuenta.', L, y, { tam: 9.5, negrita: true, color: VERDE }); y += 16 }
    d.texto('Gracias por elegirnos. Ante cualquier duda sobre este resumen, escribinos.', L, y, { tam: 8.5, color: GRIS })

    // Pie con numero de hoja en todas
    const total = d.hoja
    for (let i = 0; i < total; i++) {
      d.irAHoja(i)
      d.linea(L, d.ALTO - 32, R, d.ALTO - 32, CLARO)
      d.texto(negocio + '  ·  ' + x.nombre, L, d.ALTO - 20, { tam: 7.5, color: GRIS })
      d.texto('Hoja ' + (i + 1) + ' de ' + total, R, d.ALTO - 20, { tam: 7.5, color: GRIS, alinear: 'der' })
    }
    return d.terminar()
  }

  const sinDatos = '<div class="vacio">Todavía no llegaron datos de la compu del local. Fijate que el programa esté abierto y conectado a la nube (Configuración → Nube).</div>'

  function whatsapp (tel, texto) {
    let t = String(tel || '').replace(/\D/g, '')
    if (t.length === 10) t = '549' + t
    location.href = 'https://wa.me/' + t + '?text=' + encodeURIComponent(texto)
  }

  // --- pantallas --------------------------------------------------------------

  const PANTALLAS = {
    hoy (cont) {
      const r = D.resumen
      if (!r) { cont.innerHTML = sinDatos; return }
      const t = r.tablero
      const PER = [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['d7', '7 días'], ['d30', '30 días'], ['mes', 'Mes']].filter(([k]) => k !== 'mes' || (r.periodos && r.periodos.mes))
      if (!PER.some(([k]) => k === periodoHoy)) periodoHoy = 'hoy'
      const P = r.periodos && r.periodos[periodoHoy]
      const largo = periodoHoy === 'd7' || periodoHoy === 'd30' || periodoHoy === 'mes'
      const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
      const contra = { hoy: 'vs el ' + DIAS[new Date().getDay()] + ' pasado', ayer: 'vs el ' + DIAS[(new Date().getDay() + 6) % 7] + ' anterior', d7: 'vs los 7 días anteriores', d30: 'vs los 30 días anteriores', mes: 'vs el mismo tramo del mes pasado' }[periodoHoy]
      const variacion = (a, b) => { if (!b) return a ? '<span class="sube">nuevo</span>' : ''; const v = Math.round(((a - b) / b) * 100); return '<span class="' + (v >= 0 ? 'sube' : 'baja') + '">' + (v >= 0 ? '↑ ' : '↓ ') + Math.abs(v) + '%</span>' }
      const seg = '<div class="seg seg' + PER.length + '" id="hPer">' + PER.map(([k, n]) => '<button data-p="' + k + '" class="' + (k === periodoHoy ? 'activo' : '') + '">' + n + '</button>').join('') + '</div>'
      const pct = (n) => String(n || 0).replace('.', ',') + '%'
      const foto = (id, nombre) => '<div class="mini-foto"' + (id ? ' data-foto="' + esc(id) + '"' : '') + '>' + esc(iniciales(nombre)) + '</div>'
      let h = seg

      if (!P) {
        // La compu todavia tiene el programa viejo: lo de siempre.
        const hoy = t.hoy
        h += '<div class="alerta-compu" style="margin:0 0 12px">Para ver todo el detalle, actualizá el programa de la compu del local (se actualiza solo al reiniciarlo).</div><div class="kpis"><div class="card kpi grande"><div class="t">Vendido hoy</div><div class="v num">' + $(hoy.ingresos) + '</div><div class="mini" style="color:#d9c7b6">' + num(hoy.ventas) + ' ventas · ' + num(hoy.unidades) + ' prendas</div></div></div>'
      } else {
        const T = P.totales
        const A = P.antes
        const nomPer = { hoy: 'hoy', ayer: 'ayer', d7: 'en 7 días', d30: 'en 30 días', mes: 'este mes' }[periodoHoy]
        const kpi = (t, v, sub) => '<div class="card kpi"><div class="t">' + t + '</div><div class="v num" style="font-size:19px">' + v + '</div><div class="mini muted">' + sub + '</div></div>'
        h += '<div class="kpis"><div class="card kpi grande"><div class="t">Vendido ' + nomPer + '</div><div class="v num">' + $(T.ingresos) + '</div><div class="mini" style="color:#d9c7b6">' + (A ? variacion(T.ingresos, A.ingresos) + ' ' + contra + ' (' + $(A.ingresos) + ')' : num(T.ventas) + ' ventas') + '</div></div>' +
          '<div class="card kpi ganancia-kpi"><div class="entre"><div><div class="t">Ganancia ' + nomPer + '</div><div class="v num">' + $(T.ganancia) + '</div></div><div class="margen-anillo" style="--p:' + Math.max(0, Math.min(100, T.margen || 0)) + '"><span>' + Math.round(T.margen || 0) + '%</span></div></div>' +
          '<div class="mini muted">Lo vendido menos lo que costó la mercadería' + (A && A.ganancia != null ? ' · ' + variacion(T.ganancia, A.ganancia) + ' (' + $(A.ganancia) + ')' : '') + '</div>' +
          (T.gastos != null && (largo || T.gastos) ? '<div class="queda"><span>Gastos ' + $(T.gastos || 0) + '</span><span>Te queda <b class="num" style="color:' + ((T.gananciaNeta || 0) >= 0 ? 'var(--ok)' : 'var(--bad)') + '">' + $(T.gananciaNeta || 0) + '</b></span></div>' : '') + '</div>' +
          kpi('Ventas', num(T.ventas), num(T.unidades) + ' prendas' + (A ? ' · ' + variacion(T.ventas, A.ventas) : '')) +
          kpi('Ticket promedio', $(T.ticket), (A ? variacion(T.ticket, A.ticket) + ' · ' : '') + (T.prendasPorVenta ? String(T.prendasPorVenta).replace('.', ',') + ' prendas por venta' : 'por venta')) +
          (largo
            ? kpi('Vendido por día', $(P.promedioDiario), 'en ' + num(P.dias) + ' días' + (P.diasConVentas != null ? ' · ' + num(P.diasConVentas) + ' con ventas' : '')) +
              kpi('Ganancia por día', $(P.gananciaDiaria != null ? P.gananciaDiaria : Math.round(T.ganancia / (P.dias || 1))), 'promedio') +
              (P.mejorDia ? kpi('Mejor día', $(P.mejorDia.ingresos), esc(DIAS[new Date(P.mejorDia.dia + 'T12:00:00').getDay()] + ' ' + fecha(P.mejorDia.dia))) : '') +
              (P.peorDia ? kpi('Día más flojo', $(P.peorDia.ingresos), esc(DIAS[new Date(P.peorDia.dia + 'T12:00:00').getDay()] + ' ' + fecha(P.peorDia.dia))) : '')
            : kpi('Con clienta cargada', (P.clientas.conClientaPct || 0) + '%', 'de las ventas') +
              kpi('Descuentos', $(T.descuentos || 0), 'hechos ' + nomPer)) +
          '</div>'
        // Hoy: como va contra el mismo dia de la semana pasada, a esta misma hora.
        if (periodoHoy === 'hoy' && P.mismoDiaPasado) {
          const ah = new Date()
          const hs = P.mismoDiaPasado
          const hasta = Object.keys(hs).reduce((s, k) => s + (Number(k) < ah.getHours() ? hs[k] : Number(k) === ah.getHours() ? hs[k] * ah.getMinutes() / 60 : 0), 0)
          const lleva = Math.round(hasta / 100) * 100
          h += '<div class="card pad mt mini">⏱️ El ' + DIAS[ah.getDay()] + ' pasado a esta hora llevaba <b class="num">' + $(lleva) + '</b>' + (lleva || T.ingresos ? ' · hoy vas ' + (variacion(T.ingresos, lleva) || 'igual') : '') + '</div>'
        }
      }

      // La caja en vivo: efectivo que deberia haber y cada movimiento.
      if (r.caja && (periodoHoy === 'hoy' || !P)) {
        const c = r.caja
        const movs = (c.movimientos || []).slice().reverse()
        h += '<h2>Caja abierta en vivo</h2><div class="card"><div class="pad" style="padding-bottom:6px"><div class="entre"><div><div class="mini muted">Efectivo que tiene que haber</div><div class="num" style="font-size:24px;font-weight:700">' + $(c.esperado) + '</div></div><div style="text-align:right" class="mini muted">' + esc(c.responsable || '') + '<br>abrió ' + esc(fecha(c.apertura, true)) + '</div></div>' +
          '<div class="kpis mt" style="grid-template-columns:1fr 1fr 1fr;gap:6px">' + [['Fondo', c.montoInicial], ['Vendido', c.vendido], ['Efectivo vend.', (c.porMedio || {}).efectivo], ['Ingresos', c.ingresos], ['Gastos', (c.egresos || 0) - (c.retiros || 0)], ['Retiros', c.retiros]].map(([n, v]) => '<div class="mini-dato"><span>' + n + '</span><b class="num">' + $(v || 0) + '</b></div>').join('') + '</div></div>' +
          (movs.length ? '<div class="lista">' + movs.slice(0, 12).map((m) => '<div' + (m.anulado ? ' class="tachado"' : '') + '><div class="crece"><div class="nombre">' + esc(m.concepto || (m.clase === 'retiro' ? 'Retiro' : m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso')) + '</div><div class="mini muted">' + esc((m.clase === 'retiro' ? 'Retiro' : m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto') + (m.usuario ? ' · ' + m.usuario : '') + (m.fecha ? ' · ' + fecha(m.fecha, true).split(', ')[1] : '')) + (m.anulado ? ' · <b>anulado</b>' : '') + ((m.cambios || []).length ? ' · editado' : '') + '</div></div><b class="num" style="color:' + (m.tipo === 'ingreso' ? 'var(--ok)' : 'var(--bad)') + '">' + (m.tipo === 'ingreso' ? '+' : '−') + $(m.monto) + '</b></div>').join('') + '</div>' : '<div class="mini muted" style="padding:0 16px 14px">Sin ingresos, gastos ni retiros todavía.</div>') +
          ((c.correcciones || []).length ? '<div class="mini" style="padding:10px 16px;border-top:1px solid var(--border);color:var(--warn)">✏️ ' + c.correcciones.length + ' corrección(es): ' + esc(c.correcciones.slice(-2).map((x) => x.que + (x.motivo ? ' (' + x.motivo + ')' : '') + (x.usuario ? ' — ' + x.usuario : '')).join(' · ')) + '</div>' : '') +
          '</div>'
      } else if (periodoHoy === 'hoy') h += '<div class="card pad mt mini muted">La caja del local está cerrada.</div>'

      if (P) {
        if (!P.totales.ventas) h += '<div class="card vacio mt">Sin ventas ' + { hoy: 'todavía hoy', ayer: 'ayer', d7: 'en los últimos 7 días', d30: 'en los últimos 30 días' }[periodoHoy] + '.</div>'
        else {
          if (largo && P.diario) h += graficoDias(P.diario, 'Día por día', true)
          if (P.porHora.length) {
            const HV = [['ingresos', 'Vendido'], ['ganancia', 'Ganancia'], ['ventas', 'Ventas']]
            const k = P.porHora[0].ganancia == null && horaVer === 'ganancia' ? 'ingresos' : horaVer
            const flojas = P.porHora.filter((x) => x.ventas).sort((a, b) => a.ingresos - b.ingresos)
            h += '<h2>Hora por hora' + (P.mejorHora ? ' · <span class="muted" style="font-weight:500">mejor de ' + P.mejorHora.hora + ' a ' + (P.mejorHora.hora + 1) + ' h</span>' : '') + '</h2><div class="card pad">' +
              '<div class="seg seg3 chico" id="hHora">' + HV.map(([v, n]) => '<button data-h="' + v + '" class="' + (v === k ? 'activo' : '') + '">' + n + '</button>').join('') + '</div>' +
              columnas(P.porHora, k, (x) => x.hora + 'h', k === 'ventas') +
              (largo && flojas.length > 2 ? '<div class="mini muted" style="margin-top:8px">El horario más flojo: de ' + flojas[0].hora + ' a ' + (flojas[0].hora + 1) + ' h (' + $(flojas[0].ingresos) + ' en total).</div>' : '') +
              '<div class="tabla-horas"><div class="th"><span>Hora</span><span>Ventas</span><span>Vendido</span><span>Ganancia</span></div>' +
              P.porHora.filter((x) => x.ventas).map((x) => '<div><span>' + x.hora + ' a ' + (x.hora + 1) + ' h</span><span class="num">' + num(x.ventas) + '</span><span class="num">' + $(x.ingresos) + '</span><span class="num gan">' + (x.ganancia != null ? $(x.ganancia) : '—') + '</span></div>').join('') + '</div></div>'
          }
          if (largo && P.mapa && P.mapa.hasta >= P.mapa.desde) h += mapaCalor(P.mapa)
          h += '<h2>⭐ Lo que más se vende</h2><div class="card lista ranking">' + P.estrellas.slice(0, largo ? 8 : 5).map((p) => '<div>' + foto(p.foto, p.nombre) + '<div class="crece"><div class="nombre">' + esc(p.nombre) + '</div><div class="mini muted">' + esc(p.categoria || '') + ' · ' + (p.stock ? 'quedan ' + num(p.stock) : '<b style="color:var(--bad)">sin stock</b>') + '</div></div><div style="text-align:right"><b class="num">' + num(p.unidades) + ' u.</b><div class="mini muted num">' + $(p.ingresos) + '</div></div></div>').join('') + '</div>'
          if (largo) h += '<h2>Por día de la semana · <span class="muted" style="font-weight:500">promedio</span></h2><div class="card pad">' + columnas(P.porDia, 'promedio', (x) => x.nombre.slice(0, 2)) + (P.mejorDiaSemana ? '<div class="mini muted" style="margin-top:8px">El mejor día es el <b>' + esc(P.mejorDiaSemana.nombre.toLowerCase()) + '</b>: ' + $(P.mejorDiaSemana.promedio) + ' de promedio.</div>' : '') + '</div>'
          if (P.vendedoras.length) h += '<h2>Vendedoras</h2><div class="card lista">' + P.vendedoras.map((v) => '<div><div class="avatar">' + esc(iniciales(v.nombre)) + '</div><div class="crece"><div class="nombre">' + esc(v.nombre) + '</div><div class="mini muted">' + num(v.ventas) + (v.ventas === 1 ? ' venta · ' : ' ventas · ') + num(v.unidades) + (v.unidades === 1 ? ' prenda · ticket ' : ' prendas · ticket ') + $(v.ticket) + '</div></div><div style="text-align:right"><b class="num">' + $(v.ingresos) + '</b><div class="mini muted">' + pct(v.pct) + '</div></div></div>').join('') + '</div>'
          if (P.categorias.length) h += '<h2>Por categoría</h2><div class="card pad">' + barrasH(P.categorias.slice(0, 8), (x) => $(x.ingresos) + ' · ' + pct(x.pct)) + '</div>'
          if (P.clientas.top.length) h += '<h2>💛 Clientas que más compraron</h2><div class="card"><div class="mini muted" style="padding:12px 14px 0">' + num(P.clientas.compradoras) + ' clientas · ' + num(P.clientas.nuevas) + ' nuevas · ' + num(P.clientas.vuelven) + ' volvieron · ' + P.clientas.conClientaPct + '% de las ventas con clienta</div><div class="lista ranking">' + P.clientas.top.slice(0, largo ? 8 : 5).map((c) => '<div><div class="avatar">' + esc(iniciales(c.nombre)) + '</div><div class="crece"><div class="nombre">' + esc(c.nombre) + '</div><div class="mini muted">' + num(c.compras) + (c.compras === 1 ? ' compra' : ' compras') + ' · ' + num(c.unidades) + ' prendas</div></div><b class="num">' + $(c.total) + '</b></div>').join('') + '</div></div>'
          if (largo && (P.talles.length || P.colores.length)) h += '<h2>Talles y colores que más salen</h2><div class="card pad">' + (P.talles.length ? '<div class="chips-lista">' + P.talles.slice(0, 10).map((x) => '<span>' + esc(x.nombre) + '<b>' + num(x.unidades) + '</b></span>').join('') + '</div>' : '') + (P.colores.length ? '<div class="chips-lista" style="margin-top:8px">' + P.colores.slice(0, 10).map((x) => '<span><i style="background:' + esc((window.Colores && Colores.hex(x.nombre)) || '#d8c3a5') + '"></i>' + esc(x.nombre) + '<b>' + num(x.unidades) + '</b></span>').join('') + '</div>' : '') + '</div>'
        }
        if (largo && P.quietos.length) h += '<h2>🧊 Lo que no se vende</h2><div class="card"><div class="mini muted" style="padding:12px 14px 0">' + num(P.quietosTotal) + ' productos con stock y ninguna venta en ' + (periodoHoy === 'd7' ? '7' : '30') + ' días. Plata parada: candidatos a promo.</div><div class="lista">' + P.quietos.slice(0, 8).map((p) => '<div>' + foto(p.foto, p.nombre) + '<div class="crece"><div class="nombre">' + esc(p.nombre) + '</div><div class="mini muted">' + num(p.stock) + ' u. · ' + (p.ultimaVenta ? 'última venta hace ' + num(p.diasSinVender) + ' días' : 'nunca se vendió') + '</div></div><b class="num">' + $(p.valorParado) + '</b></div>').join('') + '</div></div>'
      }

      const d30 = r.periodos && r.periodos.d30
      if (!largo && d30 && d30.diario) h += graficoDias(d30.diario.slice(-14), 'Últimas 2 semanas', false)
      const serie = t.serie.slice(-14)
      const max = Math.max(1, ...serie.map((d) => d.ingresos))
      if (!(d30 && d30.diario)) h += '<h2>Últimas 2 semanas</h2><div class="card"><div class="barras">' + serie.map((d) => '<i style="height:' + Math.max(2, (d.ingresos / max) * 100) + '%" title="' + esc(fecha(d.dia) + ' ' + $(d.ingresos)) + '"></i>').join('') + '</div><div class="entre mini muted" style="padding:0 14px 10px"><span>' + esc(fecha(serie[0].dia)) + '</span><span>hoy</span></div></div>'
      if (r.cierres && r.cierres.length) h += '<h2>Cierres de caja</h2><div class="card lista">' + r.cierres.map((c) => '<div><div class="crece"><div class="nombre">' + esc(fecha(c.cierre)) + ' · ' + esc(c.responsable || 'Sin responsable') + '</div><div class="mini muted">' + num(c.ventas) + ' ventas · ' + Object.entries(c.porMedio || {}).filter(([, v]) => v > 0).map(([k, v]) => esc((r.medios || {})[k] || k) + ' ' + $(v)).join(' · ') + '</div><div class="mini muted">Efectivo: esperado ' + $(c.esperado) + ' · contado ' + $(c.contado) + (c.nota ? ' · ' + esc(c.nota) : '') + '</div></div><div style="text-align:right"><b class="num">' + $(c.vendido) + '</b><div><span class="badge ' + (!c.diferencia ? 'ok' : c.diferencia < 0 ? 'bad' : 'warn') + '">' + (!c.diferencia ? 'Cerró justo' : (c.diferencia < 0 ? 'Faltan ' : 'Sobran ') + $(Math.abs(c.diferencia))) + '</span></div></div></div>').join('') + '</div>'
      const ventas = (D.ventas || []).filter((v) => !v.anulada).slice(0, 20)
      h += '<h2>Últimas ventas <span class="muted mini" style="font-weight:500">· tocá una para ver el detalle</span></h2><div class="card lista">' + (ventas.length ? ventas.map((v, i) => '<div data-v="' + i + '" class="tocable"><div class="avatar">' + esc(iniciales(v.cliente || 'CF')) + '</div><div class="crece"><div class="nombre">' + esc(v.cliente || 'Consumidor final') + '</div><div class="mini muted">#' + v.numero + ' · ' + esc(fecha(v.fecha, true)) + ' · ' + esc(v.vendedora || '') + '</div></div><b class="num">' + $(v.total) + '</b></div>').join('') : '<div class="vacio">Todavía no hay ventas.</div>') + '</div>'
      if (t.alertas.length) h += '<h2>Para reponer</h2><div class="card lista">' + t.alertas.map((v) => '<div><div class="crece"><div class="nombre">' + esc(v.nombre) + '</div><div class="mini muted">' + esc(v.color + ' · ' + v.talle) + '</div></div><span class="badge ' + (v.stock <= 0 ? 'bad' : 'warn') + '">' + (v.stock <= 0 ? 'Sin stock' : 'Quedan ' + v.stock) + '</span></div>').join('') + '</div>'

      cont.innerHTML = h
      cont.querySelectorAll('#hPer [data-p]').forEach((b) => b.addEventListener('click', () => { periodoHoy = b.dataset.p; diaSel = null; verTodosDias = false; guardar('periodoHoy', periodoHoy); PANTALLAS.hoy(cont) }))
      cont.querySelectorAll('#hHora [data-h]').forEach((b) => b.addEventListener('click', () => { horaVer = b.dataset.h; guardar('horaVer', horaVer); PANTALLAS.hoy(cont) }))
      cont.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => { diaSel = diaSel === b.dataset.dia ? null : b.dataset.dia; PANTALLAS.hoy(cont); const el = cont.querySelector('#diaDet'); if (el) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }))
      const vt = cont.querySelector('#verTodosDias')
      if (vt) vt.addEventListener('click', () => { verTodosDias = true; PANTALLAS.hoy(cont) })
      cont.querySelectorAll('[data-celda]').forEach((b) => b.addEventListener('click', () => aviso(b.dataset.celda)))
      cont.querySelectorAll('[data-v]').forEach((el) => el.addEventListener('click', () => detalleVenta(ventas[Number(el.dataset.v)])))
      cargarFotos(cont)
    },

    productos (cont) {
      if (!D.productos) { cont.innerHTML = sinDatos; return }
      let rubro = ''
      let texto = ''
      let orden = leer('ordenProd') || 'vendidos'
      let talle = ''
      const talles = [...new Set(D.productos.flatMap((p) => p.variantes.filter((v) => v.stock > 0).map((v) => v.talle)))].filter((x) => x && x !== 'U').sort((a, b) => (Number(a) && Number(b) ? Number(a) - Number(b) : 'XXS XS S M L XL XXL XXXL'.indexOf(a) - 'XXS XS S M L XL XXL XXXL'.indexOf(b)))
      cont.innerHTML = '<div class="buscar-fila"><input class="input" id="pBuscar" placeholder="Buscar producto o código…"><button class="btn" id="pLeer" title="Leer código de barras">' + ico('codigo') + '</button></div><div class="chips mt" id="pRubro">' + [['', 'Todo'], ['ropa', 'Ropa'], ['joyeria', 'Joyería'], ['marroquineria', 'Marroquinería'], ['bajo', 'Poco stock']].map(([k, n]) => '<button class="chip' + (k === rubro ? ' activo' : '') + '" data-r="' + k + '">' + n + '</button>').join('') + '</div><div class="fila mt" style="gap:8px"><select class="input" id="pOrden" style="height:38px;font-size:14px">' + [['vendidos', 'Más vendidos (30 días)'], ['nuevos', 'Más nuevos'], ['stock', 'Menos stock'], ['quietos', 'Sin ventas (30 días)'], ['az', 'A → Z']].map(([k, n]) => '<option value="' + k + '"' + (k === orden ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' + (talles.length ? '<select class="input" id="pTalle" style="height:38px;font-size:14px;width:120px"><option value="">Todo talle</option>' + talles.map((x) => '<option>' + esc(x) + '</option>').join('') + '</select>' : '') + '</div><div class="mini muted" id="pCuenta" style="margin:8px 2px 0"></div><div class="grilla mt" id="pGrilla"></div>'
      const ORDEN = {
        vendidos: (a, b) => (b.vendidos30 || 0) - (a.vendidos30 || 0) || a.nombre.localeCompare(b.nombre),
        nuevos: (a, b) => String(b.creado || '').localeCompare(String(a.creado || '')),
        stock: (a, b) => a.stock - b.stock,
        quietos: (a, b) => b.stock * b.precio - a.stock * a.precio,
        az: (a, b) => a.nombre.localeCompare(b.nombre, 'es')
      }
      const dibujar = () => {
        const f = texto.toLowerCase()
        const k = clave(f)
        const todos = D.productos.filter((p) => (!rubro || (rubro === 'bajo' ? p.stock <= 3 : p.rubro === rubro)) && (!talle || p.variantes.some((v) => v.talle === talle && v.stock > 0)) && (orden !== 'quietos' || (p.stock > 0 && !p.vendidos30)) && (!f || (p.nombre + ' ' + p.categoria + ' ' + p.marca).toLowerCase().includes(f) || (k.length >= 4 && p.variantes.some((v) => clave(v.codigoBarras).includes(k))))).sort(ORDEN[orden])
        const lista = todos.slice(0, 120)
        cont.querySelector('#pCuenta').textContent = todos.length === 1 ? '1 producto' : num(todos.length) + ' productos' + (todos.length > lista.length ? ' (se muestran 120: buscá para ver el resto)' : '')
        const g = cont.querySelector('#pGrilla')
        g.innerHTML = lista.length ? lista.map((p) => '<button class="card prod" data-id="' + esc(p.id) + '"><div class="img"' + (p.fotos[0] ? ' data-foto="' + esc(p.fotos[0]) + '"' : '') + '>' + esc(iniciales(p.nombre)) + (p.vendidos30 ? '<span class="vend">' + num(p.vendidos30) + ' vendidos</span>' : '') + '</div><div class="info"><div class="nombre">' + esc(p.nombre) + '</div><div class="entre"><b class="num">' + $(p.precio) + '</b><span class="mini ' + (p.stock <= 3 ? 'stock-bajo' : 'muted') + '">' + num(p.stock) + ' u.</span></div></div></button>').join('') : '<div class="vacio" style="grid-column:1/-1">No hay productos con esa búsqueda.</div>'
        g.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => detalle(D.productos.find((p) => p.id === b.dataset.id))))
        cargarFotos(g)
      }
      cont.querySelector('#pBuscar').addEventListener('input', (e) => { texto = e.target.value; dibujar() })
      cont.querySelector('#pOrden').addEventListener('change', (e) => { orden = e.target.value; guardar('ordenProd', orden); dibujar() })
      if (cont.querySelector('#pTalle')) cont.querySelector('#pTalle').addEventListener('change', (e) => { talle = e.target.value; dibujar() })
      cont.querySelector('#pLeer').addEventListener('click', async () => {
        const codigo = await escanear()
        if (!codigo) return
        const p = porCodigo(codigo)
        if (p) return detalle(p)
        const v = hoja('<h3 style="margin:0 0 6px">No está cargado</h3><p class="muted">Ningún producto tiene el código <b>' + esc(codigo) + '</b>.</p><button class="btn primario bloque mt" id="hCargar">Cargar producto nuevo con este código</button><button class="btn bloque mt" id="hOtro">Leer otro</button>')
        v.querySelector('#hCargar').addEventListener('click', () => { v.remove(); codigoParaCargar = codigo; location.hash = '#/cargar' })
        v.querySelector('#hOtro').addEventListener('click', () => { v.remove(); cont.querySelector('#pLeer').click() })
      })
      cont.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { rubro = b.dataset.r; cont.querySelectorAll('[data-r]').forEach((x) => x.classList.toggle('activo', x === b)); dibujar() }))
      dibujar()
      function detalle (p) {
        const talles = [...new Set(p.variantes.map((v) => v.talle))]
        const colores = [...new Set(p.variantes.map((v) => v.color))]
        const v = hoja('<div class="fotos" style="flex-wrap:nowrap;overflow-x:auto;margin-bottom:12px">' + p.fotos.map((f) => '<div class="f" data-foto="' + esc(f) + '" style="width:150px;height:190px;flex:none"></div>').join('') + '</div><h3 style="margin:0 0 2px">' + esc(p.nombre) + '</h3><div class="muted mini">' + esc([p.categoria, p.marca, p.metal && D.listas && D.listas.metales[p.metal], p.gramos && String(p.gramos).replace('.', ',') + ' g'].filter(Boolean).join(' · ')) + '</div>' +
          '<div class="entre mt"><b style="font-size:22px" class="num">' + $(p.precio) + '</b>' + (p.costo != null ? '<span class="mini muted">costo ' + $(p.costo) + '</span>' : '') + '</div>' +
          '<div class="kpis mt"><div class="card kpi"><div class="t">Vendidos (30 días)</div><div class="v num">' + num(p.vendidos30 || 0) + '</div></div><div class="card kpi"><div class="t">En stock</div><div class="v num">' + num(p.stock) + '</div><div class="mini muted">' + (p.stock ? 'vale ' + $(p.stock * p.precio) : 'agotado') + '</div></div></div>' +
          '<button class="btn primario bloque mt" id="pEditar">Editar producto, fotos y stock</button>' + (pendientes[p.id] ? '<p class="mini muted">Hay cambios enviados que la compu todavía no aplicó.</p>' : '') +
          '<h2>Stock por ' + (p.rubro === 'joyeria' ? 'medida' : 'talle') + '</h2><table class="t"><tr><th></th>' + talles.map((t) => '<th>' + esc(t) + '</th>').join('') + '</tr>' + colores.map((c) => '<tr><td>' + esc(c) + '</td>' + talles.map((t) => { const x = p.variantes.find((y) => y.talle === t && y.color === c); return '<td class="num' + (x && x.stock <= x.minimo ? ' stock-bajo' : '') + '">' + (x ? x.stock : '') + '</td>' }).join('') + '</tr>').join('') + '</table>')
        cargarFotos(v)
        v.querySelector('#pEditar').addEventListener('click', () => { v.remove(); editar(p) })
      }

      // EDITAR DESDE EL CELULAR: viaja por la cola y la compu lo aplica.
      function editar (p) {
        const fotos = p.fotos.map((id) => ({ id }))
        const v = hoja('<h3 style="margin:0 0 12px">Editar producto</h3>' +
          '<div class="campo"><span>Fotos</span><div class="fotos" id="eFotos"></div></div>' +
          '<div class="campo"><span>Nombre</span><input class="input" id="eNombre" value="' + esc(p.nombre) + '"></div>' +
          '<div class="dos"><div class="campo"><span>Costo (opcional)</span><input class="input" id="eCosto" inputmode="decimal" value="' + (p.costo ? p.costo / 100 : '') + '"></div><div class="campo"><span>Ganancia %</span><input class="input" id="ePct" inputmode="decimal" value="' + (p.costo > 0 ? Math.round(((p.precio / p.costo) - 1) * 100) : '') + '"></div></div>' +
          '<div class="campo"><span>Precio de venta</span><input class="input" id="ePrecio" inputmode="decimal" value="' + p.precio / 100 + '"></div>' +
          '<h2>Stock (lo que hay contado)</h2><div class="card lista">' + p.variantes.map((x) => '<div><div class="crece"><div class="nombre">' + esc(x.color + ' · ' + (x.talle === 'U' ? 'Único' : x.talle)) + '</div><div class="mini muted">' + esc(x.codigoBarras || '') + '</div></div><input class="input" type="number" inputmode="numeric" min="0" data-v="' + esc(x.id) + '" value="' + x.stock + '" style="width:84px"></div>').join('') + '</div>' +
          '<button class="btn primario bloque mt" id="eOk">Guardar cambios</button><p class="mini muted">Se aplican en la compu del local en un minuto.</p>')
        const $e = (s) => v.querySelector(s)
        const dibujarFotos = () => {
          const caja = $e('#eFotos')
          caja.innerHTML = fotos.map((x, i) => '<div class="f"' + (x.id && !x.blob ? ' data-foto="' + esc(x.id) + '"' : '') + ' style="' + (x.url ? 'background-image:url(' + x.url + ')' : '') + '"><button data-q="' + i + '">✕</button></div>').join('') +
            (fotos.length < 6 ? '<label class="agregar">' + ico('camara') + 'Sacar o elegir<input type="file" accept="image/*" multiple class="oculto" id="eArchivo"></label>' : '')
          cargarFotos(caja)
          caja.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { fotos.splice(Number(b.dataset.q), 1); dibujarFotos() }))
          const inp = caja.querySelector('#eArchivo')
          if (inp) inp.addEventListener('change', async () => { for (const a of [...inp.files].slice(0, 6 - fotos.length)) { try { const blob = await achicar(a); fotos.push({ blob, url: URL.createObjectURL(blob) }) } catch (e) { aviso(e.message, 'error') } } dibujarFotos() })
        }
        const desdeCosto = () => { const c = Dinero.aCentavos($e('#eCosto').value); const pct = Number(String($e('#ePct').value).replace(',', '.')); if (c > 0 && $e('#ePct').value !== '' && pct >= 0) $e('#ePrecio').value = Math.ceil(c * (1 + pct / 100) / 10000) * 100 }
        const desdePrecio = () => { const c = Dinero.aCentavos($e('#eCosto').value); const pr = Dinero.aCentavos($e('#ePrecio').value); if (c > 0 && pr > 0) $e('#ePct').value = Math.round(((pr / c) - 1) * 100) }
        $e('#eCosto').addEventListener('input', desdeCosto)
        $e('#ePct').addEventListener('input', desdeCosto)
        $e('#ePrecio').addEventListener('input', desdePrecio)
        dibujarFotos()
        $e('#eOk').addEventListener('click', async () => {
          const b = $e('#eOk')
          const precio = Dinero.aCentavos($e('#ePrecio').value)
          if (!(precio > 0)) return aviso('Poné el precio de venta.', 'error')
          b.disabled = true
          try {
            const ids = []
            for (const [i, x] of fotos.entries()) {
              if (!x.blob) { ids.push(x.id); continue }
              b.textContent = 'Subiendo foto ' + (i + 1) + '…'
              const id = 'f_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
              await pedir('POST', '/storage/v1/object/fotos/' + id + '.jpg', { cuerpo: x.blob, crudo: true, tipo: 'image/jpeg', cabeceras: { 'x-upsert': 'true' } })
              ids.push(id)
            }
            const stock = {}
            v.querySelectorAll('[data-v]').forEach((inp) => { stock[inp.dataset.v] = Math.max(0, Math.round(Number(inp.value) || 0)) })
            const datos = { id: p.id, nombre: $e('#eNombre').value.trim(), precio, costo: Dinero.aCentavos($e('#eCosto').value) || null, fotos: ids, stock }
            b.textContent = 'Enviando…'
            await pedir('POST', '/rest/v1/gina_cola', { cuerpo: { tipo: 'producto.editar', datos }, cabeceras: { Prefer: 'return=minimal' } })
            // Se ve el cambio ya en el telefono, hasta que la compu suba los datos nuevos.
            Object.assign(p, { nombre: datos.nombre || p.nombre, precio, costo: datos.costo || p.costo, fotos: ids })
            for (const x of p.variantes) if (x.id in stock) x.stock = stock[x.id]
            p.stock = p.variantes.reduce((s, x) => s + x.stock, 0)
            pendientes[p.id] = true
            guardar('docs', D)
            v.remove()
            aviso('Cambios enviados. Se aplican en la compu en un minuto.', 'ok')
            ir()
          } catch (e) { aviso('No se pudo enviar: ' + (e.message || 'sin señal'), 'error'); b.disabled = false; b.textContent = 'Guardar cambios' }
        })
      }
    },

    cuentas (cont) {
      const c = D.cuentas
      if (!c) { cont.innerHTML = sinDatos; return }
      let ver = leer('cuentasVer') || 'deben'
      const pintar = () => {
        const filas = c.filas.map((x, i) => Object.assign({ i }, x)).filter((x) => ver === 'deben' ? x.deuda > 0 : ver === 'afavor' ? x.saldoFavor > 0 : x.deuda <= 0)
        if (ver === 'aldia') filas.sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es', { sensitivity: 'base' }))
        if (ver === 'afavor') filas.sort((a, b) => b.saldoFavor - a.saldoFavor)
        cont.innerHTML = '<div class="seg seg4">' + SUB_CLIENTAS.map(([x, n]) => '<a href="#/' + x + '" class="' + (x === 'cuentas' ? 'activo' : '') + '">' + n + '</a>').join('') + '</div>' + '<div class="kpis"><div class="card kpi"><div class="t">Te deben</div><div class="v num">' + $(c.totales.deuda) + '</div><div class="mini muted">' + num(c.totales.deudoras) + ' clientas</div></div><div class="card kpi"><div class="t">Vencido</div><div class="v num" style="color:' + (c.totales.vencido ? 'var(--bad)' : 'inherit') + '">' + $(c.totales.vencido) + '</div><div class="mini muted">' + num(c.totales.conVencido) + ' atrasadas</div></div></div>' +
          '<div class="chips mt" id="ccVer">' + [['deben', 'Deben'], ['afavor', 'Saldo a favor'], ['aldia', 'Al día']].map(([k, n]) => '<button class="chip' + (k === ver ? ' activo' : '') + '" data-v="' + k + '">' + n + '</button>').join('') + '</div>' +
          '<div class="card lista mt">' + (filas.length ? filas.map((x) => '<div data-i="' + x.i + '"><div class="avatar">' + esc(iniciales(x.nombre)) + '</div><div class="crece"><div class="nombre">' + esc(x.nombre) + '</div><div class="mini muted">' + (x.deuda > 0 ? 'desde ' + esc(fecha(x.desde)) + ' · ' : '') + 'último pago ' + esc(hace(x.ultimoPago)) + '</div></div><div style="text-align:right"><b class="num">' + $(Math.max(0, x.deuda)) + '</b>' + (x.saldoFavor ? '<div class="mini" style="color:var(--ok)">' + $(x.saldoFavor) + ' a favor</div>' : '') + (x.vencido ? '<div><span class="badge bad">vencido ' + $(x.vencido) + '</span></div>' : '') + '</div></div>').join('') : '<div class="vacio">' + (ver === 'deben' ? 'Nadie debe nada. ✓' : ver === 'afavor' ? 'Nadie tiene saldo a favor.' : 'No hay cuentas al día.') + '</div>') + '</div>'
        cont.querySelectorAll('#ccVer [data-v]').forEach((b) => b.addEventListener('click', () => { ver = b.dataset.v; guardar('cuentasVer', ver); pintar() }))
        cont.querySelectorAll('[data-i]').forEach((el) => el.addEventListener('click', () => detalleCuenta(c.filas[Number(el.dataset.i)])))
      }
      pintar()
    },

    // CARGAR UN PRODUCTO: lo mismo que en la compu (Productos > Nuevo): rubro,
    // listas, costo y ganancia, joyeria por gramo y la grilla de combinaciones
    // con stock, codigo de barras y precio propio. Viaja por la cola y la compu
    // lo da de alta en un minuto.
    cargar (cont) {
      const L = Object.assign({ categorias: [], marcas: [], colecciones: [], temporadas: [], metales: {}, preciosMetal: {}, dolar: 0, gananciaDefault: 100, redondeoPrecio: 10000 }, D.listas || {})
      let f = nuevo()
      function nuevo () {
        const x = { rubro: 'ropa', fotos: [], vars: [], coloresAMano: false, costoAuto: true, codigoInicial: codigoParaCargar }
        codigoParaCargar = ''
        return x
      }
      const $c = (s) => cont.querySelector(s)
      const campoF = (k) => $c('[data-f="' + k + '"]')
      // Lo escrito pasa a "f" antes de redibujar: cambiar de rubro no borra nada.
      const tomar = () => {
        for (const k of ['nombre', 'categoria', 'marca', 'coleccion', 'temporada', 'costo', 'pct', 'precio', 'descripcion', 'talles', 'colores', 'metal', 'gramos', 'adicional']) { const el = campoF(k); if (el) f[k] = el.value }
        if ($c('#cAuto')) f.costoAuto = $c('#cAuto').checked
      }
      const datalist = (id, items) => '<datalist id="' + id + '">' + (items || []).map((c) => '<option value="' + esc(c.nombre) + '">').join('') + '</datalist>'
      const campo = (k, titulo, extra) => '<div class="campo"><span>' + titulo + '</span><input class="input" data-f="' + k + '" value="' + esc(f[k] || '') + '"' + (extra || '') + '></div>'
      const redondear = (c) => { const r = L.redondeoPrecio || 100; return Math.ceil(c / r) * r }

      function dibujar () {
        const joya = f.rubro === 'joyeria'
        const marro = f.rubro === 'marroquineria'
        const cats = L.categorias.filter((c) => !c.rubro || c.rubro === f.rubro)
        if (joya && !f.metal) f.metal = Object.keys(L.metales)[0] || ''
        cont.innerHTML = '<div class="seg" style="grid-template-columns:1fr 1fr 1fr">' + [['ropa', 'Ropa'], ['joyeria', 'Joyería'], ['marroquineria', 'Marroquinería']].map(([k, n]) => '<button data-rubro="' + k + '" class="' + (f.rubro === k ? 'activo' : '') + '">' + n + '</button>').join('') + '</div>' +
          '<div class="campo"><span>Fotos <span class="muted" style="font-weight:400">· la primera es la principal</span></span><div class="fotos" id="cFotos"></div></div>' +
          campo('nombre', 'Nombre', ' placeholder="' + (joya ? 'Ej: Anillo solitario plata' : marro ? 'Ej: Cartera de cuero negra' : 'Ej: Pantalón rústico negro') + '"') +
          '<div class="dos">' + campo('categoria', 'Categoría', ' list="lCat" placeholder="Elegí o escribí"') + campo('marca', 'Marca', ' list="lMarca" placeholder="Elegí o escribí"') + '</div>' +
          '<div class="dos">' + campo('coleccion', 'Colección', ' list="lCol" placeholder="Opcional"') + campo('temporada', 'Temporada', ' list="lTem" placeholder="Opcional"') + '</div>' +
          datalist('lCat', cats) + datalist('lMarca', L.marcas) + datalist('lCol', L.colecciones) + datalist('lTem', L.temporadas) +
          (joya ? '<div class="card pad" style="margin-bottom:12px"><b>Metal y peso</b><div class="dos mt"><div class="campo"><span>Metal</span><select class="input" data-f="metal">' + Object.entries(L.metales).map(([k, n]) => '<option value="' + k + '"' + (f.metal === k ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></div>' + campo('gramos', 'Gramos', ' inputmode="decimal" placeholder="3,5"') + '</div>' + campo('adicional', 'Adicional (piedras, hechura)', ' inputmode="decimal" placeholder="0"') + '<label class="tilde"><input type="checkbox" id="cAuto"' + (f.costoAuto ? ' checked' : '') + '> Calcular el costo con el precio del metal</label><div class="calc" id="cCalc" style="margin:10px 0 0"></div></div>' : '') +
          '<div class="dos">' + campo('costo', 'Costo (opcional)', ' inputmode="decimal"') + campo('pct', 'Ganancia %', ' inputmode="decimal" placeholder="' + L.gananciaDefault + '"') + '</div>' +
          campo('precio', 'Precio de venta', ' inputmode="decimal"') +
          '<div class="campo"><span>Descripción <span class="muted" style="font-weight:400">(opcional)</span></span><textarea class="input" data-f="descripcion" rows="2">' + esc(f.descripcion || '') + '</textarea></div>' +
          '<h2>Variantes</h2><p class="mini muted" style="margin:-4px 2px 10px">Cada combinación tiene su stock, su código de barras y, si querés, su propio precio.</p>' +
          '<div class="card pad" style="background:var(--surface-2)">' +
            campo('talles', joya ? 'Medidas (anillos: 12 14 16; si no tiene, vacío)' : marro ? 'Modelo o medida (si no tiene, vacío)' : 'Talles (separados por espacio; si es único, vacío)', ' placeholder="' + (joya ? '12 14 16' : marro ? 'Chica Grande' : 'S M L  ó  36 38 40') + '" autocapitalize="characters"') +
            campo('colores', joya ? 'Terminación (separadas por coma)' : 'Colores (separados por coma)', ' placeholder="' + (joya ? 'Plata, Dorado' : 'Negro, Crudo, Camel') + '"') +
            '<div id="cDetect" class="detect"></div>' +
            '<button class="btn bloque" id="cGenerar">Generar combinaciones</button>' +
            '<div class="campo mt" style="margin-bottom:0"><span>Código de barras de la etiqueta</span><div class="buscar-fila"><input class="input" id="cBarras" placeholder="Escribilo o leelo con la cámara →" value="' + esc(f.codigoInicial || '') + '" autocapitalize="characters"><button class="btn" id="cBarrasLeer" title="Leer con la cámara">' + ico('codigo') + '</button></div><button class="btn chico bloque mt" id="cBarrasOk">Poner el código</button><div class="mini muted" style="margin-top:6px">Va a la primera combinación sin código. Si cada talle tiene su etiqueta, leelas una por una. Si no tiene, el sistema le hace uno.</div></div></div>' +
          '<div id="cVars" class="mt"></div>' +
          '<button class="btn primario bloque mt" id="cOk">Enviar a la compu del local</button><p class="mini muted">El producto aparece en el sistema del local en un minuto, con los códigos de barras listos para imprimir las etiquetas.</p>'
        cont.querySelectorAll('[data-rubro]').forEach((b) => b.addEventListener('click', () => { tomar(); f.rubro = b.dataset.rubro; dibujar() }))
        dibujarFotos()
        dibujarVars()
        mostrarDetectados()
        // El color sale del nombre ("Pantalón rústico negro" -> Negro) mientras no lo escriban a mano.
        campoF('nombre').addEventListener('input', (e) => {
          if (f.coloresAMano) return
          campoF('colores').value = Colores.detectar(e.target.value).map((c) => c.nombre).join(', ')
          mostrarDetectados()
        })
        campoF('colores').addEventListener('input', () => { f.coloresAMano = true; mostrarDetectados() })
        campoF('costo').addEventListener('input', desdeCosto)
        campoF('pct').addEventListener('input', desdeCosto)
        campoF('precio').addEventListener('input', desdePrecio)
        if (joya) {
          for (const k of ['gramos', 'adicional']) campoF(k).addEventListener('input', calcJoya)
          campoF('metal').addEventListener('change', calcJoya)
          $c('#cAuto').addEventListener('change', calcJoya)
          calcJoya()
        }
        $c('#cGenerar').addEventListener('click', () => { const n = generar(); if (n >= 0) aviso(n ? 'Se agregaron ' + n + ' combinaciones.' : 'Esas combinaciones ya estaban.') })
        $c('#cOk').addEventListener('click', enviar)
        $c('#cBarrasOk').addEventListener('click', () => ponerCodigo($c('#cBarras').value))
        $c('#cBarras').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ponerCodigo($c('#cBarras').value) } })
        $c('#cBarrasLeer').addEventListener('click', async () => { const cod = await escanear(); if (cod) ponerCodigo(cod) })
      }
      // El codigo leido va a la primera combinacion sin codigo (si no hay, se arman).
      function ponerCodigo (codigo) {
        const cod = String(codigo || '').trim()
        if (!cod) return aviso('Escribí o leé el código.', 'error')
        const ya = porCodigo(cod)
        if (ya) return aviso('Ese código ya es de "' + ya.nombre + '". Buscalo en Productos para editarlo.', 'error')
        if (f.vars.some((v) => clave(v.codigoBarras) === clave(cod))) return aviso('Ese código ya lo pusiste en otra combinación.', 'error')
        f.codigoInicial = ''
        $c('#cBarras').value = ''
        if (!f.vars.length) generar()
        const libre = f.vars.find((v) => !String(v.codigoBarras || '').trim())
        if (!libre) return aviso('Todas las combinaciones ya tienen código.', 'error')
        libre.codigoBarras = cod
        $c('#cBarras').value = ''
        dibujarVars()
        aviso('Código puesto en ' + libre.color + ' · ' + (libre.talle === 'U' ? 'talle único' : 'talle ' + libre.talle) + '.', 'ok')
      }

      // Las muestras de los colores escritos (los que se conocen).
      function mostrarDetectados () {
        const el = $c('#cDetect')
        const lista = campoF('colores').value.split(/[,;]+/).map((c) => c.trim()).filter(Boolean)
        el.innerHTML = lista.length ? lista.map((c) => '<span class="muestra-chip"><i style="background:' + esc(Colores.hex(c) || '#d8c3a5') + '"></i>' + esc(c) + '</span>').join('') + (f.coloresAMano ? '' : '<span class="mini muted">tomado del nombre</span>') : ''
      }
      function desdeCosto () {
        const c = Dinero.aCentavos(campoF('costo').value)
        const pv = campoF('pct').value.trim()
        const pct = pv === '' ? L.gananciaDefault : Number(pv.replace(',', '.'))
        if (c > 0 && pct >= 0) campoF('precio').value = redondear(Math.round(c * (1 + pct / 100))) / 100
      }
      function desdePrecio () {
        const c = Dinero.aCentavos(campoF('costo').value)
        const pr = Dinero.aCentavos(campoF('precio').value)
        if (c > 0 && pr > 0) campoF('pct').value = String(Math.round(((pr / c) - 1) * 1000) / 10).replace('.', ',')
      }
      // Joyeria: gramos x precio del metal (US$) x dolar + adicional, como en la compu.
      function calcJoya () {
        const el = $c('#cCalc')
        const g = Number(String(campoF('gramos').value || '').replace(',', '.')) || 0
        const metal = campoF('metal').value
        const usd = L.preciosMetal[metal] || 0
        const adic = Dinero.aCentavos(campoF('adicional').value)
        if (!g || !usd) { el.textContent = usd ? 'Poné los gramos para calcular el costo.' : 'Este metal no tiene precio por gramo en la compu: poné el costo a mano.'; return }
        const costo = Math.round((g * usd * L.dolar) / 100) + adic
        el.innerHTML = String(g).replace('.', ',') + ' g × US$ ' + (usd / 100).toLocaleString('es-AR') + ' × dólar ' + $(L.dolar) + (adic ? ' + ' + $(adic) : '') + ' = <b>costo ' + $(costo) + '</b>'
        if ($c('#cAuto').checked) { campoF('costo').value = costo / 100; desdeCosto() }
      }

      // Talles x colores; sin talle va "U" (unico) y sin color "Único".
      function generar () {
        tomar()
        const talles = String(f.talles || '').trim() ? f.talles.split(/[\s,;]+/).map((t) => t.trim().toUpperCase()).filter(Boolean) : ['U']
        const colores = String(f.colores || '').split(/[,;]+/).map((c) => c.trim()).filter(Boolean).map((c) => c[0].toUpperCase() + c.slice(1))
        if (!colores.length) colores.push('Único')
        let sumadas = 0
        for (const c of colores) for (const t of talles) {
          if (f.vars.some((v) => v.talle === t && v.color.toLowerCase() === c.toLowerCase())) continue
          f.vars.push({ talle: t, color: c, colorHex: (f.vars.find((v) => v.color === c) || {}).colorHex || Colores.hex(c) || '#d8c3a5', stock: 1, codigoBarras: '', precio: null })
          sumadas++
        }
        // El codigo leido en Productos (no estaba cargado) va a la primera combinacion.
        const pend = ($c('#cBarras') && $c('#cBarras').value.trim()) || f.codigoInicial
        if (pend && f.vars.length && !f.vars.some((v) => clave(v.codigoBarras) === clave(pend))) { const libre = f.vars.find((v) => !v.codigoBarras); if (libre) libre.codigoBarras = pend; f.codigoInicial = ''; if ($c('#cBarras')) $c('#cBarras').value = '' }
        dibujarVars()
        return sumadas
      }

      function dibujarVars () {
        const caja = $c('#cVars')
        caja.innerHTML = f.vars.length
          ? '<div class="mini muted" style="margin:0 2px 6px">' + f.vars.length + ' combinaciones · tocá la muestra para cambiar el color</div>' + f.vars.map((v, i) => '<div class="card pad var">' +
            '<div class="entre"><div class="fila"><input type="color" class="muestra" data-vk="colorHex" data-i="' + i + '" value="' + esc(v.colorHex || '#d8c3a5') + '"><div><b>' + esc(v.color) + '</b><div class="mini muted">' + esc(v.talle === 'U' ? 'Talle único' : (f.rubro === 'joyeria' ? 'Medida ' : 'Talle ') + v.talle) + '</div></div></div><button class="btn chico" data-x="' + i + '" title="Quitar">✕</button></div>' +
            '<div class="dos mt"><div class="campo"><span>Stock</span><input class="input" type="number" inputmode="numeric" min="0" data-vk="stock" data-i="' + i + '" value="' + v.stock + '"></div><div class="campo"><span>Precio propio</span><input class="input" inputmode="decimal" data-vk="precio" data-i="' + i + '" value="' + (v.precio ? v.precio / 100 : '') + '" placeholder="Igual"></div></div>' +
            '<div class="buscar-fila"><input class="input" data-vk="codigoBarras" data-i="' + i + '" value="' + esc(v.codigoBarras || '') + '" placeholder="Código de barras (si no, automático)" autocapitalize="characters"><button class="btn" data-leer="' + i + '" title="Leer con la cámara">' + ico('codigo') + '</button></div></div>').join('')
          : '<div class="card pad mini muted">Escribí los talles y los colores y tocá <b>Generar combinaciones</b>. Si no lo hacés, se arman solas al enviar.</div>'
        caja.querySelectorAll('[data-vk]').forEach((inp) => inp.addEventListener('input', () => {
          const v = f.vars[Number(inp.dataset.i)]
          const k = inp.dataset.vk
          v[k] = k === 'stock' ? Math.max(0, Math.round(Number(inp.value) || 0)) : k === 'precio' ? (Dinero.aCentavos(inp.value) || null) : inp.value.trim()
        }))
        caja.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => { f.vars.splice(Number(b.dataset.x), 1); dibujarVars() }))
        caja.querySelectorAll('[data-leer]').forEach((b) => b.addEventListener('click', async () => {
          const i = Number(b.dataset.leer)
          const codigo = await escanear()
          if (!codigo) return
          const ya = porCodigo(codigo)
          if (ya) return aviso('Ese código ya es de "' + ya.nombre + '". Buscalo en Productos para editarlo.', 'error')
          if (f.vars.some((v, j) => j !== i && clave(v.codigoBarras) === clave(codigo))) return aviso('Ese código ya lo pusiste en otra combinación.', 'error')
          f.vars[i].codigoBarras = codigo
          dibujarVars()
        }))
      }

      function dibujarFotos () {
        const caja = $c('#cFotos')
        caja.innerHTML = f.fotos.map((x, i) => '<div class="f" style="background-image:url(' + x.url + ')">' + (i === 0 ? '<span class="ppal">Principal</span>' : '') + '<button data-q="' + i + '">✕</button></div>').join('') +
          (f.fotos.length < 6 ? '<label class="agregar">' + ico('camara') + 'Sacar o elegir<input type="file" accept="image/*" multiple class="oculto" id="cArchivo"></label>' : '')
        caja.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => { f.fotos.splice(Number(b.dataset.q), 1); dibujarFotos() }))
        const inp = caja.querySelector('#cArchivo')
        if (inp) inp.addEventListener('change', async () => { for (const a of [...inp.files].slice(0, 6 - f.fotos.length)) { try { const blob = await achicar(a); f.fotos.push({ blob, url: URL.createObjectURL(blob) }) } catch (e) { aviso(e.message, 'error') } } dibujarFotos() })
      }

      async function enviar () {
        tomar()
        if (!String(f.nombre || '').trim()) return aviso('Poné el nombre.', 'error')
        const precio = Dinero.aCentavos(f.precio)
        if (!(precio > 0)) return aviso('Poné el precio de venta.', 'error')
        if (!f.vars.length) generar()
        const codigos = f.vars.map((v) => clave(v.codigoBarras)).filter(Boolean)
        if (new Set(codigos).size !== codigos.length) return aviso('Hay dos combinaciones con el mismo código de barras.', 'error')
        const joya = f.rubro === 'joyeria'
        const datos = {
          rubro: f.rubro, nombre: f.nombre.trim(), categoria: (f.categoria || '').trim(), marca: (f.marca || '').trim(), coleccion: (f.coleccion || '').trim(), temporada: (f.temporada || '').trim(),
          precio, costo: Dinero.aCentavos(f.costo), descripcion: (f.descripcion || '').trim(),
          variantes: f.vars.map((v) => ({ talle: v.talle, color: v.color, colorHex: v.colorHex, stock: v.stock, codigoBarras: v.codigoBarras || null, precio: v.precio || null })),
          metal: joya ? f.metal || null : null,
          gramos: joya ? Number(String(f.gramos || '').replace(',', '.')) || null : null,
          adicional: joya ? Dinero.aCentavos(f.adicional) : 0,
          costoAuto: joya ? !!f.costoAuto : false,
          // Para una compu que todavia no se actualizo: talles, colores y stock sueltos.
          talles: [...new Set(f.vars.map((v) => v.talle))], colores: [...new Set(f.vars.map((v) => v.color))], stock: f.vars[0].stock, codigoBarras: (f.vars.find((v) => v.codigoBarras) || {}).codigoBarras || null,
          fotos: []
        }
        const b = $c('#cOk')
        b.disabled = true
        try {
          for (const [i, x] of f.fotos.entries()) {
            b.textContent = 'Subiendo foto ' + (i + 1) + ' de ' + f.fotos.length + '…'
            const id = 'f_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
            await pedir('POST', '/storage/v1/object/fotos/' + id + '.jpg', { cuerpo: x.blob, crudo: true, tipo: 'image/jpeg', cabeceras: { 'x-upsert': 'true' } })
            datos.fotos.push(id)
          }
          b.textContent = 'Enviando…'
          await pedir('POST', '/rest/v1/gina_cola', { cuerpo: { tipo: 'producto', datos }, cabeceras: { Prefer: 'return=minimal' } })
          aviso('Enviado: "' + datos.nombre + '" aparece en la compu del local en un minuto.', 'ok')
          f = nuevo()
          dibujar()
          window.scrollTo(0, 0)
        } catch (e) { aviso('No se pudo enviar: ' + (e.message || 'sin señal') + '. Probá de nuevo: lo que cargaste sigue acá.', 'error'); b.disabled = false; b.textContent = 'Enviar a la compu del local' }
      }
      dibujar()
    },

    // GASTOS: cargar lo que se paga (alquiler, luz, bolsas…) y ver cuanto va del mes.
    gastos (cont) {
      const G = D.gastos
      if (!G) { cont.innerHTML = sinDatos; return }
      // Los enviados recien, hasta que la compu los toma y vuelven en los datos.
      gastosEnviados = gastosEnviados.filter((x) => !G._actualizado || G._actualizado < x.enviado)
      const total = G.mes + gastosEnviados.reduce((s, x) => s + x.monto, 0)
      cont.innerHTML = '<div class="kpis"><div class="card kpi grande"><div class="t">Gastos de este mes</div><div class="v num">' + $(total) + '</div><div class="mini" style="color:#d9c7b6">El mes pasado: ' + $(G.anterior) + '</div></div></div>' +
        '<button class="btn primario bloque mt" id="gNuevo">' + ico('cargar') + 'Cargar un gasto</button>' +
        (G.porCategoria.length ? '<h2>En qué se gastó este mes</h2><div class="card lista">' + G.porCategoria.map((c) => '<div><div class="crece">' + esc(c.nombre) + '</div><b class="num">' + $(c.monto) + '</b></div>').join('') + '</div>' : '') +
        '<h2>Últimos gastos</h2><div class="card lista">' +
          gastosEnviados.map((x) => '<div><div class="crece"><div class="nombre">' + esc(x.categoria) + '</div><div class="mini muted">' + esc(x.concepto || '') + ' · <span class="badge warn">enviado, la compu lo toma en un minuto</span></div></div><b class="num">' + $(x.monto) + '</b></div>').join('') +
          (G.filas.length ? G.filas.map((x) => '<div><div class="crece"><div class="nombre"' + (x.anulado ? ' style="text-decoration:line-through;color:var(--muted)"' : '') + '>' + esc(x.categoria) + '</div><div class="mini muted">' + esc(fecha(x.fecha) + (x.concepto ? ' · ' + x.concepto : '') + ' · ' + x.medioNombre + (x.usuario ? ' · ' + x.usuario : '')) + '</div></div>' + (x.anulado ? '<span class="badge bad">Anulado</span>' : '<b class="num">' + $(x.monto) + '</b>') + '</div>').join('') : (gastosEnviados.length ? '' : '<div class="vacio">Todavía no hay gastos cargados.</div>')) +
        '</div>'
      cont.querySelector('#gNuevo').addEventListener('click', () => {
        let categoria = ''
        const hoyDia = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
        const v = hoja('<h3 style="margin:0 0 12px">Cargar gasto</h3>' +
          '<div class="campo"><span>Monto</span><input class="input num" id="gMonto" inputmode="decimal" placeholder="0" style="font-size:22px;height:54px"></div>' +
          '<div class="campo"><span>¿De qué es?</span><div class="chips envolver" id="gCats">' + G.categorias.map((c) => '<button type="button" class="chip" data-cat="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div></div>' +
          '<div class="campo"><span>Detalle (opcional)</span><input class="input" id="gConcepto" placeholder="Ej: factura de luz de octubre"></div>' +
          '<div class="dos"><div class="campo"><span>Pagado con</span><select class="input" id="gMedio">' + Object.entries(G.medios).map(([k, n]) => '<option value="' + k + '"' + (k === 'transferencia' ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select></div><div class="campo"><span>Fecha</span><input class="input" type="date" id="gFecha" value="' + hoyDia + '" max="' + hoyDia + '"></div></div>' +
          '<button class="btn primario bloque" id="gOk">Guardar gasto</button><p class="mini muted">"Efectivo de la caja" lo saca de la caja del local si está abierta.</p>')
        v.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
          categoria = categoria === b.dataset.cat ? '' : b.dataset.cat
          v.querySelectorAll('[data-cat]').forEach((x) => x.classList.toggle('activo', x.dataset.cat === categoria))
        }))
        v.querySelector('#gOk').addEventListener('click', async () => {
          const monto = Dinero.aCentavos(v.querySelector('#gMonto').value)
          if (!(monto > 0)) return aviso('Poné el monto.', 'error')
          const concepto = v.querySelector('#gConcepto').value.trim()
          if (!categoria && !concepto) return aviso('Elegí de qué es el gasto.', 'error')
          const b = v.querySelector('#gOk')
          b.disabled = true
          b.textContent = 'Enviando…'
          const datos = { monto, categoria: categoria || 'Otros', concepto, medio: v.querySelector('#gMedio').value, fecha: v.querySelector('#gFecha').value, cargadoPor: sesion && sesion.email }
          try {
            await pedir('POST', '/rest/v1/gina_cola', { cuerpo: { tipo: 'gasto', datos }, cabeceras: { Prefer: 'return=minimal' } })
            gastosEnviados.unshift(Object.assign({ enviado: new Date().toISOString() }, datos))
            v.remove()
            aviso('Gasto enviado. La compu lo anota en un minuto.', 'ok')
            PANTALLAS.gastos(cont)
          } catch (e) { aviso('No se pudo enviar: ' + (e.message || 'sin señal'), 'error'); b.disabled = false; b.textContent = 'Guardar gasto' }
        })
        setTimeout(() => v.querySelector('#gMonto').focus(), 80)
      })
    },

    condicional (cont) {
      const c = D.condicionales
      if (!c) { cont.innerHTML = sinDatos; return }
      const abiertos = c.filas.filter((x) => x.estado === 'abierto')
      cont.innerHTML = '<div class="seg seg4">' + SUB_CLIENTAS.map(([x, n]) => '<a href="#/' + x + '" class="' + (x === 'condicional' ? 'activo' : '') + '">' + n + '</a>').join('') + '</div>' + '<div class="kpis"><div class="card kpi"><div class="t">Ropa afuera</div><div class="v num">' + num(c.totales.prendas) + ' prendas</div><div class="mini muted">' + $(c.totales.valor) + '</div></div><div class="card kpi"><div class="t">Vencidos</div><div class="v num" style="color:' + (c.totales.vencidos ? 'var(--bad)' : 'inherit') + '">' + num(c.totales.vencidos) + '</div><div class="mini muted">de ' + num(c.totales.abiertos) + ' abiertos</div></div></div>' +
        '<div class="card lista mt">' + (abiertos.length ? abiertos.map((x, i) => '<div data-i="' + i + '"><div class="avatar">' + esc(iniciales(x.cliente)) + '</div><div class="crece"><div class="nombre">' + esc(x.cliente) + '</div><div class="mini muted">C' + x.numero + ' · ' + num(x.prendas) + ' prendas · ' + esc(x.telefono) + '</div></div>' + (x.vencido ? '<span class="badge bad">Vencido</span>' : '<span class="badge">' + esc(fecha(x.vence)) + '</span>') + '</div>').join('') : '<div class="vacio">No hay ropa afuera.</div>') + '</div>'
      cont.querySelectorAll('[data-i]').forEach((el) => el.addEventListener('click', () => {
        const x = abiertos[Number(el.dataset.i)]
        const texto = 'Hola ' + x.cliente.split(' ')[0] + '! Te escribo de ' + (D.listas ? D.listas.negocio : 'la tienda') + ' por las prendas que te llevaste a probar el ' + fecha(x.fecha) + ':\n' + x.items.map((i) => '• ' + i.nombre + ' ' + i.color + ' talle ' + i.talle).join('\n') + '\n\n¿Te las quedás o las traés? ¡Gracias!'
        const v = hoja('<h3 style="margin:0">Condicional C' + x.numero + '</h3><div class="muted mini">' + esc(x.cliente) + ' · 📱 ' + esc(x.telefono) + '</div><div class="mini muted">Se lo llevó el ' + esc(fecha(x.fecha, true)) + ' · vuelve el ' + esc(fecha(x.vence)) + '</div><div class="card lista mt">' +
          x.items.map((i) => '<div><div class="img" ' + (i.foto ? 'data-foto="' + esc(i.foto) + '"' : '') + ' style="width:48px;height:48px;border-radius:10px;background:var(--oro-soft) center/cover"></div><div class="crece"><div class="nombre">' + esc(i.nombre) + '</div><div class="mini muted">' + esc(i.color + ' · ' + i.talle) + '</div></div><b class="num">' + $(i.precio * i.cantidad) + '</b></div>').join('') + '</div>' +
          (x.telefono ? '<button class="btn wa bloque mt" id="wa">' + ico('wa') + 'Escribirle por WhatsApp</button>' : ''))
        cargarFotos(v)
        const b = v.querySelector('#wa')
        if (b) b.addEventListener('click', () => whatsapp(x.telefono, texto))
      }))
    },
  }

  // --- graficos chicos y pantallas nuevas ---------------------------------------

  let periodoHoy = leer('periodoHoy') || 'hoy'
  let horaVer = leer('horaVer') || 'ingresos'
  let diaSel = null
  let verTodosDias = false
  const DIAS_L = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
  const diaDe = (f) => new Date(f + 'T12:00:00')

  // Barras dia por dia: lo vendido (claro) y adentro la ganancia (oscuro).
  // Tocando un dia se abre su detalle con las horas.
  function graficoDias (lista, titulo, conTabla) {
    if (!lista.length) return ''
    const max = Math.max(1, ...lista.map((d) => d.ingresos))
    const hoyK = (() => { const x = new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0') })()
    const cada = lista.length > 16 ? 5 : lista.length > 8 ? 2 : 1
    const totI = lista.reduce((s, d) => s + d.ingresos, 0)
    const totG = lista.reduce((s, d) => s + d.ganancia, 0)
    let h = '<h2>' + titulo + ' <span class="muted mini" style="font-weight:500">· tocá un día</span></h2><div class="card pad">' +
      '<div class="leyenda"><span><i class="l-ven"></i>Vendido</span><span><i class="l-gan"></i>Ganancia</span><span class="muted">' + $(totI) + ' · gan. ' + $(totG) + '</span></div>' +
      '<div class="dias-graf">' + lista.map((d, i) => {
        const dd = diaDe(d.dia)
        const fin = dd.getDay() === 0 || dd.getDay() === 6
        return '<button data-dia="' + d.dia + '" class="dg' + (d.dia === diaSel ? ' sel' : '') + (d.dia === hoyK ? ' hoy' : '') + '" title="' + esc(fecha(d.dia) + ' ' + $(d.ingresos)) + '"><span class="dg-pista"><i class="dg-v" style="height:' + (d.ingresos ? Math.max(3, (d.ingresos / max) * 100) : 0) + '%"><i class="dg-g" style="height:' + (d.ingresos > 0 ? Math.max(0, Math.min(100, (d.ganancia / d.ingresos) * 100)) : 0) + '%"></i></i></span><span class="dg-n' + (fin ? ' fin' : '') + '">' + (i % cada === 0 || i === lista.length - 1 ? (lista.length <= 8 ? DIAS_L[dd.getDay()].slice(0, 2) + ' ' : '') + dd.getDate() : '') + '</span></button>'
      }).join('') + '</div>'
    const sel = lista.find((d) => d.dia === diaSel)
    if (sel) h += detalleDia(sel)
    h += '</div>'
    if (conTabla) {
      const filas = lista.slice().reverse()
      const ver = verTodosDias ? filas : filas.slice(0, 10)
      h += '<h2>Cada día <span class="muted mini" style="font-weight:500">· lo vendido y lo ganado</span></h2><div class="card lista dias-lista">' + ver.map((d) => '<div data-dia="' + d.dia + '" class="tocable' + (d.dia === diaSel ? ' sel' : '') + '"><div class="dia-fecha"><b>' + diaDe(d.dia).getDate() + '</b><span>' + DIAS_L[diaDe(d.dia).getDay()].slice(0, 3) + '</span></div><div class="crece"><div class="mini muted">' + (d.ventas ? num(d.ventas) + (d.ventas === 1 ? ' venta' : ' ventas') + ' · ticket ' + $(d.ticket) : 'Sin ventas') + (d.gastos ? ' · gastos ' + $(d.gastos) : '') + '</div><div class="pista-dia"><i style="width:' + (d.ingresos ? Math.max(2, (d.ingresos / max) * 100) : 0) + '%"></i></div></div><div style="text-align:right"><b class="num">' + $(d.ingresos) + '</b><div class="mini num gan">gan. ' + $(d.ganancia) + '</div></div></div>').join('') +
        (!verTodosDias && filas.length > 10 ? '<button class="ver-mas" id="verTodosDias">Ver los ' + filas.length + ' días</button>' : '') + '</div>'
    }
    return h
  }
  function detalleDia (d) {
    const hs = Object.keys(d.horas || {}).map(Number)
    const horas = hs.length ? Array.from({ length: Math.max(...hs) - Math.min(...hs) + 1 }, (_, i) => { const hr = Math.min(...hs) + i; return { hora: hr, ingresos: Math.round((d.horas[hr] || 0) / 100) * 100 } }) : []
    return '<div id="diaDet" class="dia-det"><div class="entre"><b>' + esc(DIAS_L[diaDe(d.dia).getDay()] + ' ' + fecha(d.dia)) + '</b><span class="mini muted">' + num(d.ventas) + (d.ventas === 1 ? ' venta' : ' ventas') + '</span></div>' +
      '<div class="kpis" style="grid-template-columns:1fr 1fr 1fr;gap:6px;margin-top:8px">' + [['Vendido', $(d.ingresos)], ['Ganancia', $(d.ganancia)], ['Ticket', $(d.ticket)], ['Prendas', num(d.unidades)], ['Gastos', $(d.gastos || 0)], ['Te quedó', $(d.neta != null ? d.neta : d.ganancia)]].map(([n, v]) => '<div class="mini-dato"><span>' + n + '</span><b class="num">' + v + '</b></div>').join('') + '</div>' +
      (horas.length ? '<div class="mini muted" style="margin:10px 0 4px">Lo vendido hora por hora</div>' + columnas(horas, 'ingresos', (x) => x.hora + 'h') : '') + '</div>'
  }
  // Mapa de calor: dia de la semana x hora (mas oscuro = mas plata).
  function mapaCalor (m) {
    const max = Math.max(1, ...m.filas.flatMap((f) => f.valores))
    const horas = Array.from({ length: m.hasta - m.desde + 1 }, (_, i) => m.desde + i)
    return '<h2>¿Cuándo entra la plata? <span class="muted mini" style="font-weight:500">· tocá un cuadrito</span></h2><div class="card pad"><div class="mapa" style="grid-template-columns:30px repeat(' + horas.length + ',1fr)"><span></span>' + horas.map((x) => '<span class="mh">' + x + '</span>').join('') +
      m.filas.map((f) => '<span class="md">' + esc(f.nombre.slice(0, 2)) + '</span>' + f.valores.map((v, i) => '<button class="mc" data-celda="' + esc(f.nombre + 's de ' + horas[i] + ' a ' + (horas[i] + 1) + ' h: ' + $(v) + ' en total') + '" style="background:' + (v ? 'rgba(29,26,23,' + (0.12 + 0.88 * (v / max)).toFixed(2) + ')' : 'var(--surface-2)') + '"></button>').join('')).join('') +
      '</div><div class="entre mini muted" style="margin-top:8px"><span>Menos</span><span class="mapa-escala"></span><span>Más</span></div></div>'
  }
  const corto = (c) => { const p = (c || 0) / 100; return p >= 1e6 ? (Math.round(p / 1e5) / 10).toString().replace('.', ',') + ' M' : p >= 1000 ? Math.round(p / 1000) + ' mil' : String(Math.round(p)) }
  // Columnas verticales: la mas alta, resaltada.
  function columnas (items, valor, nombre, cantidad) {
    const max = Math.max(1, ...items.map((x) => x[valor] || 0))
    return '<div class="columnas">' + items.map((x) => '<div class="columna' + (x[valor] === max && (max > 1 || cantidad) ? ' top' : '') + '"><span class="col-val">' + (x[valor] && (cantidad || items.length <= 8 || x[valor] === max) ? (cantidad ? num(x[valor]) : corto(x[valor])) : '') + '</span><div class="col-pista"><i style="height:' + (x[valor] ? Math.max(3, (x[valor] / max) * 100) : 0) + '%"></i></div><span class="col-nom">' + esc(nombre(x)) + '</span></div>').join('') + '</div>'
  }
  function barrasH (items, etiqueta) {
    const max = Math.max(1, ...items.map((x) => x.ingresos))
    return items.map((x) => '<div class="barra-h"><div class="entre"><span>' + esc(x.nombre) + '</span><span class="mini muted num">' + etiqueta(x) + '</span></div><div class="pista"><i style="width:' + Math.max(2, (x.ingresos / max) * 100) + '%"></i></div></div>').join('')
  }

  // El detalle de una venta: que se llevo, quien la cobro y con que pago.
  function detalleVenta (v) {
    if (!v) return
    const prendas = String(v.prendas || '').split(', ').filter(Boolean)
    hoja('<h3 style="margin:0">Venta #' + v.numero + '</h3><div class="mini muted">' + esc(fecha(v.fecha, true)) + '</div>' +
      '<div class="entre mt"><span>Total</span><b class="num" style="font-size:24px">' + $(v.total) + '</b></div>' +
      '<div class="card lista mt">' +
        '<div><div class="crece mini muted">Clienta</div><b>' + esc(v.cliente || 'Consumidor final') + '</b></div>' +
        '<div><div class="crece mini muted">La cobró</div><b>' + esc(v.vendedora || '—') + '</b></div>' +
        '<div><div class="crece mini muted">Pagó con</div><b>' + esc(v.medios || '—') + '</b></div>' +
        '<div><div class="crece mini muted">Prendas</div><b>' + num(v.unidades) + '</b></div>' +
      '</div>' +
      '<h2>Lo que se llevó</h2><div class="card lista">' + prendas.map((p) => { const m = p.match(/^(\d+)× (.*)$/); return '<div><span class="badge">' + esc(m ? m[1] : '1') + '×</span><div class="crece">' + esc(m ? m[2] : p) + '</div></div>' }).join('') + '</div>' +
      (v.conCambios ? '<p class="mini" style="color:var(--warn)">Esta venta tiene cambios o devoluciones.</p>' : ''))
  }

  // La botonera de arriba en Clientas.
  const subClientas = (k) => '<div class="seg seg4">' + SUB_CLIENTAS.map(([x, n]) => '<a href="#/' + x + '" class="' + (x === k ? 'activo' : '') + '">' + n + '</a>').join('') + '</div>'

  PANTALLAS.apartados = function (cont) {
    const A = D.apartados
    if (!A) { cont.innerHTML = subClientas('apartados') + '<div class="vacio">Todavía no llegaron los apartados. Se ven cuando la compu del local tenga la versión nueva del programa.</div>'; return }
    const tot = A.totales
    cont.innerHTML = subClientas('apartados') + '<div class="kpis"><div class="card kpi"><div class="t">Apartados</div><div class="v num">' + num(tot.abiertos) + '</div><div class="mini muted">' + (tot.vencidos ? '<b style="color:var(--bad)">' + num(tot.vencidos) + ' vencidos</b>' : 'ninguno vencido') + '</div></div><div class="card kpi"><div class="t">Señas cobradas</div><div class="v num" style="font-size:19px">' + $(tot.senas) + '</div><div class="mini muted">falta cobrar ' + $(tot.falta) + '</div></div></div>' +
      '<div class="card lista mt">' + (A.filas.length ? A.filas.map((x, i) => '<div data-i="' + i + '" class="tocable"><div class="avatar">' + esc(iniciales(x.cliente)) + '</div><div class="crece"><div class="nombre">' + esc(x.cliente) + '</div><div class="mini muted">A' + x.numero + ' · ' + num(x.prendas) + ' prendas · seña ' + $(x.pagado) + '</div></div><div style="text-align:right"><b class="num">falta ' + $(x.falta) + '</b><div>' + (x.vencido ? '<span class="badge bad">Venció</span>' : '<span class="badge">hasta ' + esc(fecha(x.vence)) + '</span>') + '</div></div></div>').join('') : '<div class="vacio">No hay prendas apartadas.</div>') + '</div>'
    cont.querySelectorAll('[data-i]').forEach((el) => el.addEventListener('click', () => {
      const x = A.filas[Number(el.dataset.i)]
      const negocio = D.listas ? D.listas.negocio : 'la tienda'
      const texto = 'Hola ' + x.cliente.split(' ')[0] + '! Te escribo de ' + negocio + ' por lo que apartaste:\n' + x.items.map((i) => '• ' + i.nombre + ' ' + i.color + ' talle ' + i.talle).join('\n') + '\n\nDejaste ' + $(x.pagado) + ' de seña y faltan ' + $(x.falta) + '. Te lo guardamos hasta el ' + fecha(x.vence) + '. ¡Te esperamos!'
      const v = hoja('<h3 style="margin:0">Apartado A' + x.numero + '</h3><div class="muted mini">' + esc(x.cliente) + (x.telefono ? ' · 📱 ' + esc(x.telefono) : '') + '</div><div class="mini muted">Apartó el ' + esc(fecha(x.fecha, true)) + ' · se guarda hasta el ' + esc(fecha(x.vence)) + '</div>' +
        '<div class="kpis mt"><div class="card kpi"><div class="t">Dejó de seña</div><div class="v num" style="font-size:19px">' + $(x.pagado) + '</div></div><div class="card kpi"><div class="t">Falta</div><div class="v num" style="font-size:19px">' + $(x.falta) + '</div></div></div>' +
        '<div class="card lista mt">' + x.items.map((i) => '<div>' + '<div class="mini-foto"' + (i.foto ? ' data-foto="' + esc(i.foto) + '"' : '') + '>' + esc(iniciales(i.nombre)) + '</div><div class="crece"><div class="nombre">' + esc(i.nombre) + '</div><div class="mini muted">' + esc(i.color + ' · ' + i.talle) + '</div></div><b class="num">' + $(i.precio * i.cantidad) + '</b></div>').join('') + '</div>' +
        (x.telefono ? '<button class="btn wa bloque mt" id="wa">' + ico('wa') + 'Escribirle por WhatsApp</button>' : '') + '<p class="mini muted">Lo que paga se cobra en la compu del local (Apartados).</p>')
      cargarFotos(v)
      const b = v.querySelector('#wa')
      if (b) b.addEventListener('click', () => whatsapp(x.telefono, texto))
    }))
  }

  PANTALLAS.vales = function (cont) {
    const V = D.vales
    if (!V) { cont.innerHTML = subClientas('vales') + '<div class="vacio">Todavía no llegaron los vales. Se ven cuando la compu del local tenga la versión nueva del programa.</div>'; return }
    cont.innerHTML = subClientas('vales') + '<div class="kpis"><div class="card kpi"><div class="t">Vales sin usar</div><div class="v num">' + num(V.totales.vigentes) + '</div></div><div class="card kpi"><div class="t">Saldo pendiente</div><div class="v num" style="font-size:19px">' + $(V.totales.saldo) + '</div><div class="mini muted">plata ya cobrada</div></div></div>' +
      '<div class="card lista mt">' + (V.filas.length ? V.filas.map((x) => '<div><div class="avatar">' + ico('regalo') + '</div><div class="crece"><div class="nombre">' + esc(x.para || 'Vale #' + x.numero) + '</div><div class="mini muted">#' + x.numero + (x.de ? ' · de ' + esc(x.de) : '') + ' · ' + esc(x.codigo || '') + '</div></div><div style="text-align:right"><b class="num">' + $(x.saldo) + '</b><div>' + (x.estado === 'vencido' ? '<span class="badge bad">Venció ' + esc(fecha(x.vence)) + '</span>' : '<span class="badge">vence ' + esc(fecha(x.vence)) + '</span>') + '</div></div></div>').join('') : '<div class="vacio">No hay vales pendientes.</div>') + '</div>'
  }

  PANTALLAS.mas = function (cont) {
    cont.innerHTML = '<div class="card lista">' +
      '<a href="#/gastos" class="opcion"><span class="avatar">' + ico('gastos') + '</span><div class="crece"><div class="nombre">Gastos</div><div class="mini muted">Cargar lo que se paga y ver cuánto va del mes</div></div>›</a>' +
      '<button class="opcion" id="mAct"><span class="avatar">' + ico('actualizar') + '</span><div class="crece"><div class="nombre">Actualizar ahora</div><div class="mini muted">Último dato de la compu: ' + esc(hace(ultimoDato())) + '</div></div></button>' +
      '<button class="opcion" id="mAyuda"><span class="avatar">?</span><div class="crece"><div class="nombre">Cómo se usa</div><div class="mini muted">La ayuda de la pantalla Hoy</div></div></button>' +
      '</div><div class="card lista mt"><button class="opcion" id="mSalir"><span class="avatar">' + ico('salir') + '</span><div class="crece"><div class="nombre">Salir</div><div class="mini muted">' + esc((sesion && sesion.email) || '') + '</div></div></button></div>'
    cont.querySelector('#mAct').addEventListener('click', () => refrescar('mas', true))
    cont.querySelector('#mAyuda').addEventListener('click', () => mostrarAyuda('hoy'))
    cont.querySelector('#mSalir').addEventListener('click', salir)
  }

  // La foto del telefono (5 MB) se achica a 1200 px antes de subirla.
  function achicar (archivo) {
    return new Promise((ok, mal) => {
      const img = new Image()
      const url = URL.createObjectURL(archivo)
      img.onload = () => {
        const e = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight))
        const c = document.createElement('canvas')
        c.width = Math.round(img.naturalWidth * e); c.height = Math.round(img.naturalHeight * e)
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
        URL.revokeObjectURL(url)
        c.toBlob((b) => (b ? ok(b) : mal(new Error('No se pudo leer la foto.'))), 'image/jpeg', 0.85)
      }
      img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No se pudo abrir la foto (si es HEIC, mandala por WhatsApp y elegila desde ahí).')) }
      img.src = url
    })
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {})
  window.addEventListener('hashchange', ir)
  ir()
})()
