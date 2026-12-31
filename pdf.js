// PDF CHIQUITO, HECHO A MANO (sin librerias de afuera)
//
// Lo justo para el resumen de cuenta: hojas A4, texto en Helvetica (normal y
// negrita, con tildes y ñ), lineas, rectangulos de color y una imagen JPEG
// (el logo). Devuelve un Blob "application/pdf" listo para compartir.
//
//   const d = PDF.nuevo()
//   d.texto('Hola', 40, 60, { tam: 12, negrita: true, color: [0, 0, 0], alinear: 'der' })
//   d.linea(40, 70, 555, 70); d.rect(40, 80, 100, 20, [0.9, 0.9, 0.9]); d.hojaNueva()
//   const blob = d.terminar()
//
// Las coordenadas van en puntos (1/72 de pulgada) y desde ARRIBA a la izquierda
// (como en la pantalla); aca se dan vuelta para el PDF.
;(function () {
  'use strict'
  const ANCHO = 595.28
  const ALTO = 841.89

  // Anchos de Helvetica (de 32 a 126), en milesimas del tamaño de letra.
  const W_N = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]
  const W_B = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]
  // Letras con tilde: miden como la letra sin tilde.
  const BASE = { '−': '-', á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n', Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ü: 'U', Ñ: 'N', ç: 'c', Ç: 'C', à: 'a', è: 'e', ì: 'i', ò: 'o', ù: 'u' }
  // Lo que no esta en Latin-1 pero si en WinAnsi.
  const WIN = { '€': 128, '‚': 130, '„': 132, '…': 133, '•': 149, '–': 150, '—': 151, '‘': 145, '’': 146, '“': 147, '”': 148, '™': 153 }

  // Cada letra como un byte WinAnsi (lo raro, como un emoji, se vuelve "?").
  function bytes (s) {
    const r = []
    for (const ch of String(s == null ? '' : s)) {
      const c = ch.codePointAt(0)
      if (WIN[ch]) r.push(WIN[ch])
      else if (c === 0x2192) r.push(45, 62) // flecha -> "->"
      else if (c === 0x2212) r.push(45) // signo menos
      else if (c >= 32 && c <= 126) r.push(c)
      else if (c >= 160 && c <= 255) r.push(c)
      else if (c === 9 || c === 10) r.push(32)
      else r.push(63)
    }
    return r
  }

  function medir (s, tam, negrita) {
    const t = negrita ? W_B : W_N
    let w = 0
    for (const ch of String(s == null ? '' : s)) {
      const b = BASE[ch] || ch
      const c = b.codePointAt(0)
      w += c >= 32 && c <= 126 ? t[c - 32] : WIN[ch] === 151 ? 1000 : WIN[ch] === 149 ? 350 : 556
    }
    return w * tam / 1000
  }

  // Corta un texto en renglones que entren en "ancho".
  function partir (s, ancho, tam, negrita) {
    const renglones = []
    for (const parrafo of String(s == null ? '' : s).split('\n')) {
      let linea = ''
      for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
        const prueba = linea ? linea + ' ' + palabra : palabra
        if (medir(prueba, tam, negrita) <= ancho || !linea) linea = prueba
        else { renglones.push(linea); linea = palabra }
      }
      renglones.push(linea)
    }
    return renglones
  }

  const n = (x) => (Math.round(x * 100) / 100).toString()
  const col = (c) => c.map((x) => n(x)).join(' ')

  function cadena (s) {
    // Texto PDF entre parentesis, escapando ( ) \ y lo que no es ASCII en octal.
    let r = '('
    for (const b of bytes(s)) {
      if (b === 40 || b === 41 || b === 92) r += '\\' + String.fromCharCode(b)
      else if (b < 32 || b > 126) r += '\\' + b.toString(8).padStart(3, '0')
      else r += String.fromCharCode(b)
    }
    return r + ')'
  }

  function nuevo () {
    const hojas = [[]]
    let imagen = null // { ancho, alto, datos: Uint8Array (JPEG) }
    let actual = 0
    const op = (s) => hojas[actual].push(s)

    const d = {
      ANCHO,
      ALTO,
      medir,
      partir,
      get hoja () { return hojas.length },
      hojaNueva () { hojas.push([]); actual = hojas.length - 1 },
      irAHoja (i) { actual = Math.max(0, Math.min(hojas.length - 1, i)) },
      texto (s, x, y, o = {}) {
        const tam = o.tam || 10
        const w = medir(s, tam, o.negrita)
        const x0 = o.alinear === 'der' ? x - w : o.alinear === 'centro' ? x - w / 2 : x
        op('BT ' + col(o.color || [0.1, 0.1, 0.1]) + ' rg /' + (o.negrita ? 'F2' : 'F1') + ' ' + n(tam) + ' Tf ' + n(x0) + ' ' + n(ALTO - y) + ' Td ' + cadena(s) + ' Tj ET')
        if (o.tachado) op(col(o.color || [0.1, 0.1, 0.1]) + ' RG 0.6 w ' + n(x0) + ' ' + n(ALTO - y + tam * 0.3) + ' m ' + n(x0 + w) + ' ' + n(ALTO - y + tam * 0.3) + ' l S')
        return w
      },
      linea (x1, y1, x2, y2, color, grosor) {
        op(col(color || [0.8, 0.8, 0.8]) + ' RG ' + n(grosor || 0.6) + ' w ' + n(x1) + ' ' + n(ALTO - y1) + ' m ' + n(x2) + ' ' + n(ALTO - y2) + ' l S')
      },
      rect (x, y, w, h, relleno, borde) {
        let s = ''
        if (relleno) s += col(relleno) + ' rg '
        if (borde) s += col(borde) + ' RG 0.6 w '
        s += n(x) + ' ' + n(ALTO - y - h) + ' ' + n(w) + ' ' + n(h) + ' re ' + (relleno && borde ? 'B' : relleno ? 'f' : 'S')
        op(s)
      },
      // Una sola imagen por documento (el logo), dibujable en cualquier hoja.
      ponerImagen (jpeg, ancho, alto) { imagen = { datos: jpeg, ancho, alto } },
      imagen (x, y, w, h) {
        if (!imagen) return
        op('q ' + n(w) + ' 0 0 ' + n(h) + ' ' + n(x) + ' ' + n(ALTO - y - h) + ' cm /Im1 Do Q')
      },
      terminar () {
        const partes = []
        let largo = 0
        const offs = []
        const enc = (s) => { const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255; return b }
        const poner = (x) => { const b = typeof x === 'string' ? enc(x) : x; partes.push(b); largo += b.length }
        const obj = (num, cuerpo) => { offs[num] = largo; poner(num + ' 0 obj\n'); for (const c of [].concat(cuerpo)) poner(c); poner('\nendobj\n') }

        // 1 catalogo, 2 paginas, 3 y 4 letras, 5 imagen, despues cada hoja (pagina + contenido)
        const primera = 6
        const kids = hojas.map((_, i) => (primera + i * 2) + ' 0 R').join(' ')
        poner('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>')
        obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + hojas.length + ' >>')
        obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
        obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>')
        if (imagen) obj(5, ['<< /Type /XObject /Subtype /Image /Width ' + imagen.ancho + ' /Height ' + imagen.alto + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + imagen.datos.length + ' >>\nstream\n', imagen.datos, '\nendstream'])
        else obj(5, '<< >>')
        hojas.forEach((ops, i) => {
          const p = primera + i * 2
          const contenido = ops.join('\n')
          obj(p, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + n(ANCHO) + ' ' + n(ALTO) + '] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>' + (imagen ? ' /XObject << /Im1 5 0 R >>' : '') + ' >> /Contents ' + (p + 1) + ' 0 R >>')
          obj(p + 1, ['<< /Length ' + enc(contenido).length + ' >>\nstream\n', contenido, '\nendstream'])
        })
        const total = primera + hojas.length * 2
        const xref = largo
        let t = 'xref\n0 ' + total + '\n0000000000 65535 f \n'
        for (let i = 1; i < total; i++) t += String(offs[i]).padStart(10, '0') + ' 00000 n \n'
        poner(t + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF\n')
        return new Blob(partes, { type: 'application/pdf' })
      }
    }
    return d
  }

  // Pasa una imagen (por ejemplo el logo PNG) a JPEG sobre fondo blanco, para
  // poder meterla en el PDF. Devuelve { datos, ancho, alto } o null.
  function jpegDe (src, maximo) {
    return new Promise((resolver) => {
      const img = new Image()
      img.onload = () => {
        try {
          const k = Math.min(1, (maximo || 400) / Math.max(img.naturalWidth, img.naturalHeight))
          const w = Math.max(1, Math.round(img.naturalWidth * k))
          const h = Math.max(1, Math.round(img.naturalHeight * k))
          const cv = document.createElement('canvas')
          cv.width = w; cv.height = h
          const cx = cv.getContext('2d')
          cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h)
          cx.drawImage(img, 0, 0, w, h)
          const b64 = cv.toDataURL('image/jpeg', 0.9).split(',')[1]
          const bin = atob(b64)
          const datos = new Uint8Array(bin.length)
          for (let i = 0; i < bin.length; i++) datos[i] = bin.charCodeAt(i)
          resolver({ datos, ancho: w, alto: h })
        } catch (e) { resolver(null) }
      }
      img.onerror = () => resolver(null)
      img.src = src
    })
  }

  window.PDF = { nuevo, jpegDe, medir, partir }
})()
