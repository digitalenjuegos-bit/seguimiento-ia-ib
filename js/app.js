// ============================================
// APP - Seguimiento IA - Economía IB NM 2026
// Logos Academy
// ============================================
//
// Panel privado del docente para seguir el avance de la Evaluación Interna
// (IA) de Economía IB Nivel Medio: 3 comentarios económicos (C1 micro,
// C2 macro, C3 internacional), cada uno /14 (A=3,B=2,C=3,D=3,E=3), más
// portafolio (F /3, total /45).
//
// Persistencia: Firebase RTDB (nodo 'seguimiento_ia_ib'; cada año lectivo
// posterior a 2026 en su subnodo, p. ej. 'seguimiento_ia_ib/cohorte_2027') si está disponible;
// si no, localStorage (modo local). Acceso con la cuenta docente de Firebase
// Authentication (correo y contraseña); las reglas de la base solo dejan
// leer y escribir 'seguimiento_ia_ib' a esa cuenta.

(function () {
  'use strict';

  // ===== Constantes =====
  var CORREO_DOCENTE = 'docente.ada4@logosacademy.edu.ec';
  var LS_KEY = 'seguimiento_ia_ib_data';
  var LS_EDITLOG = 'seguimiento_ia_ib_editLog';
  var MAX_EDITLOG_LOCAL = 500;
  var LS_COHORTE = 'seguimiento_ia_ib_cohorte';

  // ===== Estado =====
  var db = null;
  var estudiantes = [];
  var estudianteActual = null; // índice en 'estudiantes'
  var storageMode = 'local';   // 'local' | 'cloud'
  var cohorteId = null;        // id de la cohorte (año lectivo) activa
  var mostrarRetirados = false;

  // ===== Cohortes (años lectivos) =====
  function listaCohortes() {
    if (window.COHORTES && window.COHORTES.length) return window.COHORTES;
    return [{ id: '2026', etiqueta: 'EI 2026', anio: '2026', fbSubpath: '', lsKey: LS_KEY, iniciales: window.ESTUDIANTES_INICIALES || [] }];
  }
  function cohorteActual() {
    var lista = listaCohortes();
    for (var i = 0; i < lista.length; i++) if (lista[i].id === cohorteId) return lista[i];
    return lista[0];
  }
  function fbPath() {
    var c = cohorteActual();
    return c.fbSubpath ? window.FB_PATH + '/' + c.fbSubpath : window.FB_PATH;
  }
  function lsKey() { return cohorteActual().lsKey || LS_KEY; }
  function iniciales() {
    return JSON.parse(JSON.stringify(cohorteActual().iniciales || [])).map(normalizarEstudiante);
  }
  function elegirCohorteInicial() {
    var guardada = null;
    try { guardada = localStorage.getItem(LS_COHORTE); } catch (e) {}
    var lista = listaCohortes();
    cohorteId = lista[0].id;
    for (var i = 0; i < lista.length; i++) if (lista[i].id === guardada) cohorteId = guardada;
  }
  function activos() {
    return estudiantes.filter(function (e) { return !e.retirado; });
  }

  // ===== Helpers DOM =====
  function $(id) { return document.getElementById(id); }

  // ===== Inicialización Firebase =====
  function initFirebase() {
    if (db) return true;
    if (window.FIREBASE_CONFIGURED && window.firebase && window.firebase.apps.length) {
      db = window.firebase.database();
      return true;
    }
    if (window.FIREBASE_CONFIGURED && window.firebase && !window.firebase.apps.length) {
      try {
        window.firebase.initializeApp(window.FIREBASE_CONFIG);
        db = window.firebase.database();
        return true;
      } catch (e) {
        console.warn('Firebase init falló:', e);
        db = null;
        return false;
      }
    }
    return false;
  }

  // ===== Persistencia: Firebase =====
  function fbWrite(path, data) {
    if (!db) return Promise.reject(new Error('Firebase no disponible'));
    return db.ref(path).update(data);
  }

  function fbRead(path) {
    if (!db) return Promise.reject(new Error('Firebase no disponible'));
    return db.ref(path).once('value').then(function (snap) { return snap.val(); });
  }

  function fbPush(path, data) {
    if (!db) return Promise.reject(new Error('Firebase no disponible'));
    return db.ref(path).push(data);
  }

  // ===== Persistencia: localStorage =====
  function lsRead() {
    try {
      var raw = localStorage.getItem(lsKey());
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function lsWrite(data) {
    try { localStorage.setItem(lsKey(), JSON.stringify(data)); return true; }
    catch (e) { return false; }
  }

// ===== Avance automático =====
// % de avance = comentarios con nota / 3 (C1, C2, C3)
function calcularAvance(est) {
  var n = 0;
  ['c1', 'c2', 'c3'].forEach(function (k) {
    var c = est[k];
    if (c && c.total !== null && c.total !== undefined && c.total !== '') n++;
  });
  return n / 3;
}

// ===== Suma de los 3 comentarios (máx 42) =====
function calcularSumaComentarios(est) {
  var suma = 0;
  var completos = 0;
  ['c1', 'c2', 'c3'].forEach(function (k) {
    var c = est[k];
    if (c && c.total !== null && c.total !== undefined && c.total !== '') {
      suma += c.total;
      completos++;
    }
  });
  return { suma: suma, completos: completos };
}

  // ===== Normalizar estructura de estudiante =====
  // Firebase RTDB elimina valores null y objetos vacíos al guardar.
  // Al leer, hay que reconstruir la estructura completa para que
  // la edición no falle por campos faltantes (notas, drive, etc.).
  function normalizarEstudiante(est) {
    ['c1', 'c2', 'c3'].forEach(function (k) {
      if (!est[k]) est[k] = {};
      var c = est[k];
      if (c.titulo === undefined) c.titulo = '';
      if (c.fuente === undefined) c.fuente = '';
      if (c.fPub === undefined) c.fPub = '';
      if (c.fElab === undefined) c.fElab = '';
      if (c.palabras === undefined) c.palabras = '';
      if (c.concepto === undefined) c.concepto = '';
      if (c.estatus === undefined) c.estatus = '';
      if (!c.notas) c.notas = {};
      ['A', 'B', 'C', 'D', 'E'].forEach(function (l) {
        if (c.notas[l] === undefined) c.notas[l] = null;
      });
      if (c.total === undefined) c.total = null;
      if (!c.alertas) c.alertas = [];
      if (c.retroalimentacion === undefined) c.retroalimentacion = '';
    });
    est.retirado = !!est.retirado;
    if (!est.portafolio) est.portafolio = { f: null, total45: null };
    if (est.portafolio.f === undefined) est.portafolio.f = null;
    if (est.portafolio.total45 === undefined) est.portafolio.total45 = null;
    est.avance = calcularAvance(est);
    if (!est.drive) est.drive = { c1: [], c2: [], c3: [] };
    ['c1', 'c2', 'c3'].forEach(function (k) {
      if (!est.drive[k]) est.drive[k] = [];
    });
    return est;
  }

  // ===== Cargar datos =====
  function cargarDatos() {
    // 1. Intentar Firebase
    if (db) {
      return fbRead(fbPath()).then(function (val) {
        if (val && val.estudiantes && Array.isArray(val.estudiantes)) {
          estudiantes = val.estudiantes.map(normalizarEstudiante);
          storageMode = 'cloud';
          return;
        }
        // No hay datos en la nube: sembrar con los iniciales
        estudiantes = iniciales();
        storageMode = 'cloud';
        return persistirTodo().catch(function () { /* si falla, queda local */ });
      }).catch(function () {
        // Firebase falló: modo local
        cargarLocal();
        return Promise.resolve();
      });
    }
    cargarLocal();
    return Promise.resolve();
  }

  function cargarLocal() {
    storageMode = 'local';
    var local = lsRead();
    if (local && local.estudiantes && Array.isArray(local.estudiantes)) {
      estudiantes = local.estudiantes.map(normalizarEstudiante);
    } else {
      estudiantes = iniciales();
      lsWrite({ estudiantes: estudiantes });
    }
  }

  // ===== Persistir todo =====
  function persistirTodo() {
    var data = { estudiantes: estudiantes };
    if (db) {
      return fbWrite(fbPath(), data);
    }
    return Promise.resolve(lsWrite(data));
  }

  // ===== Log de ediciones =====
  function logEdicion(estudianteNombre, campo, valor) {
    var entry = {
      ts: new Date().toISOString(),
      cohorte: cohorteActual().id,
      estudiante: estudianteNombre,
      campo: campo,
      valor: valor
    };
    if (db) {
      fbPush(fbPath() + '/_editLog', entry).catch(function () {});
    }
    // También en localStorage (acotado)
    try {
      var log = JSON.parse(localStorage.getItem(LS_EDITLOG) || '[]');
      log.push(entry);
      if (log.length > MAX_EDITLOG_LOCAL) log = log.slice(-MAX_EDITLOG_LOCAL);
      localStorage.setItem(LS_EDITLOG, JSON.stringify(log));
    } catch (e) {}
  }

  // ===== Login (Firebase Authentication) =====
  function auth() {
    return (window.firebase && window.firebase.auth) ? window.firebase.auth() : null;
  }

  function mostrarLogin(msg) {
    $('app').hidden = true;
    $('loginScreen').hidden = false;
    $('loginKey').value = '';
    if (msg) { $('loginError').textContent = msg; $('loginError').hidden = false; }
    else { $('loginError').hidden = true; }
    if ($('loginEmail') && !$('loginEmail').value) $('loginEmail').value = CORREO_DOCENTE;
    $('loginKey').focus();
  }

  function doLogin() {
    var a = auth();
    if (!a) { mostrarLogin('No se pudo conectar con Firebase. Revisa tu conexión a internet.'); return; }
    var email = ($('loginEmail') ? $('loginEmail').value : CORREO_DOCENTE).trim();
    var pass = $('loginKey').value;
    $('loginError').hidden = true;
    var btn = document.querySelector('.btn-login');
    if (btn) { btn.disabled = true; btn.textContent = 'Ingresando…'; }
    a.signInWithEmailAndPassword(email, pass).catch(function (e) {
      var code = (e && e.code) || '';
      var msg = 'No se pudo ingresar. Intenta de nuevo.';
      if (/wrong-password|invalid-credential|invalid-login|user-not-found|invalid-email/.test(code)) msg = 'Correo o contraseña incorrectos.';
      else if (/too-many-requests/.test(code)) msg = 'Demasiados intentos. Espera unos minutos.';
      else if (/network/.test(code)) msg = 'Sin conexión a internet.';
      mostrarLogin(msg);
    }).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = 'Ingresar'; }
    });
  }

  function doLogout() {
    var a = auth();
    if (a) a.signOut();
    mostrarLogin();
  }

  function showApp() {
    $('loginScreen').hidden = true;
    $('app').hidden = false;
    initFirebase();
    if (!cohorteId) elegirCohorteInicial();
    pintarSelectorCohorte();
    actualizarTitulos();
    cargarDatos().then(function () {
      verificarConexion();
      renderGeneral();
      mostrarVista('general');
    });
  }

  // ===== Selector de año lectivo =====
  function pintarSelectorCohorte() {
    var sel = $('selCohorte');
    if (!sel) return;
    sel.innerHTML = listaCohortes().map(function (c) {
      return '<option value="' + escAttr(c.id) + '"' + (c.id === cohorteActual().id ? ' selected' : '') + '>' + esc(c.etiqueta) + '</option>';
    }).join('');
  }

  function actualizarTitulos() {
    var c = cohorteActual();
    var t = 'Seguimiento IA — Economía IB NM · ' + c.etiqueta;
    if ($('appTitle')) $('appTitle').textContent = t;
    document.title = t + ' - Logos Academy';
  }

  function cambiarCohorte(id) {
    if (id === cohorteId) return;
    cohorteId = id;
    try { localStorage.setItem(LS_COHORTE, id); } catch (e) {}
    estudianteActual = null;
    actualizarTitulos();
    cargarDatos().then(function () {
      verificarConexion();
      renderGeneral();
      mostrarVista('general');
    });
  }

  // ===== Verificar conexión / badge =====
  function verificarConexion() {
    var badge = $('storageBadge');
    if (!db) {
      badge.textContent = 'Modo local (sin Firebase)';
      badge.className = 'storage-badge local';
      return;
    }
    fbRead(fbPath()).then(function () {
      badge.textContent = 'Conectado a la nube (Firebase)';
      badge.className = 'storage-badge cloud';
    }).catch(function () {
      badge.textContent = 'Sin conexión — modo local';
      badge.className = 'storage-badge error';
    });
  }

  // ===== Banda de color por nota =====
  function bandaNota(n) {
    if (n === null || n === undefined || n === '') return '';
    if (n >= 13) return 'verde';
    if (n >= 10) return 'amarillo';
    if (n >= 7) return 'naranja';
    if (n >= 4) return 'rojo';
    return 'rojo-oscuro';
  }

  function badgeNota(n) {
    var b = bandaNota(n);
    if (!b) return '<span class="nota-pendiente">—</span>';
    return '<span class="nota-cell">' + n + '<span class="badge badge-' + b + '"></span></span>';
  }

  // ===== Indicador de entrega (Drive) =====
  function entregasDrive(est) {
    var count = 0;
    ['c1', 'c2', 'c3'].forEach(function (k) {
      if (est.drive && est.drive[k] && est.drive[k].length > 0) count++;
    });
    return count;
  }

// ===== Render vista general =====
function renderGeneral() {
  var tbody = $('generalBody');
  tbody.innerHTML = '';

  var sumC1 = 0, sumC2 = 0, sumC3 = 0, sumEntregas = 0;
  var nRetirados = estudiantes.length - activos().length;

  estudiantes.forEach(function (est, idx) {
    if (est.retirado && !mostrarRetirados) return;
    var tr = document.createElement('tr');
    tr.setAttribute('data-idx', idx);
    if (est.retirado) tr.className = 'fila-retirada';
    tr.addEventListener('click', function () { abrirDetalle(idx); });

    var c1n = est.c1 && est.c1.total;
    var c2n = est.c2 && est.c2.total;
    var c3n = est.c3 && est.c3.total;
    var entregas = entregasDrive(est);
    if (!est.retirado) {
      if (c1n !== null && c1n !== undefined && c1n !== '') sumC1++;
      if (c2n !== null && c2n !== undefined && c2n !== '') sumC2++;
      if (c3n !== null && c3n !== undefined && c3n !== '') sumC3++;
      sumEntregas += entregas;
    }

    var alertas = [];
    ['c1', 'c2', 'c3'].forEach(function (k) {
      if (est[k] && est[k].alertas && est[k].alertas.length) {
        alertas = alertas.concat(est[k].alertas);
      }
    });

    var avance = (Math.round(calcularAvance(est) * 100) + '%');

    // Suma de los 3 comentarios
    var sumaComentarios = calcularSumaComentarios(est);
    var total42 = (sumaComentarios.completos === 3) ? sumaComentarios.suma : (sumaComentarios.completos > 0 ? sumaComentarios.suma + ' (parcial)' : '—');

    // Criterio F
    var fVal = (est.portafolio && est.portafolio.f !== null && est.portafolio.f !== undefined) ? est.portafolio.f : null;
    var fDisplay = (fVal !== null) ? '<span class="nota-cell">' + fVal + '<span class="badge badge-' + bandaNota(fVal * 14 / 3) + '"></span></span>' : '<span class="nota-pendiente">—</span>';

    tr.innerHTML =
      '<td class="nombre">' + esc(est.nombre) + (est.retirado ? ' <span class="tag-retirado">Retirado</span>' : '') + '</td>' +
      '<td>' + badgeNota(c1n) + '</td>' +
      '<td>' + badgeNota(c2n) + '</td>' +
      '<td>' + badgeNota(c3n) + '</td>' +
      '<td class="criterio-f-cell">' + fDisplay + '</td>' +
      '<td class="total-42-cell">' + total42 + '</td>' +
      '<td>' + (est.portafolio && est.portafolio.total45 ? est.portafolio.total45 : '<span class="nota-pendiente">—</span>') + '</td>' +
      '<td class="avance-cell">' + avance + '</td>' +
      '<td class="alertas-cell">' + (alertas.length ? alertas.join(' ') : '') + '</td>' +
      '<td><button type="button" class="btn-reporte" data-reporte-idx="' + idx + '">Reporte</button></td>';

    tbody.appendChild(tr);

    // Botón Reporte: no debe abrir el detalle (la fila ya tiene click)
    var reporteBtn = tr.querySelector('[data-reporte-idx]');
    if (reporteBtn) {
      reporteBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        abrirReporte(idx);
      });
    }
  });

  $('sumEstudiantes').textContent = activos().length;
  var info = $('retiradosInfo');
  if (info) info.textContent = nRetirados ? (nRetirados + ' retirado(s)') : '';
  var chk = $('chkRetirados');
  if (chk) chk.checked = mostrarRetirados;
  $('sumC1').textContent = sumC1;
  $('sumC2').textContent = sumC2;
  $('sumC3').textContent = sumC3;
  $('sumEntregas').textContent = sumEntregas;
}

// ===== Vista detalle =====
function abrirDetalle(idx) {
  estudianteActual = idx;
  var est = estudiantes[idx];

  $('detailName').textContent = est.nombre + (est.retirado ? ' (retirado)' : '');
  var btnR = $('btnRetiro');
  if (btnR) {
    btnR.textContent = est.retirado ? 'Restaurar al programa' : 'Marcar como retirado';
    btnR.className = est.retirado ? 'btn-secundario' : 'btn-retiro';
  }
  var avance = (Math.round(calcularAvance(est) * 100) + '%');
  var entregas = entregasDrive(est);
  
  // Suma de los 3 comentarios
  var sumaComentarios = calcularSumaComentarios(est);
  var total42Str = (sumaComentarios.completos === 3) ? sumaComentarios.suma + ' /42' : (sumaComentarios.completos > 0 ? sumaComentarios.suma + ' /42 (parcial: ' + sumaComentarios.completos + '/3)' : '—');
  
  $('detailAvance').textContent = 'Avance: ' + avance + ' · ' + entregas + '/3 comentarios con entrega final · Total 3 comentarios: ' + total42Str;

  // Alertas
  var alertas = [];
  ['c1', 'c2', 'c3'].forEach(function (k) {
    if (est[k] && est[k].alertas && est[k].alertas.length) {
      alertas = alertas.concat(est[k].alertas);
    }
  });
  var alertasCard = $('detailAlertasCard');
  if (alertas.length) {
    alertasCard.hidden = false;
    $('detailAlertas').innerHTML = alertas.map(function (a) {
      return '<div class="alerta-item">' + esc(a) + '</div>';
    }).join('');
  } else {
    alertasCard.hidden = true;
  }

  // Comentarios
  renderComentarios(est);

  // Portafolio
  $('pfF').value = (est.portafolio && est.portafolio.f !== null && est.portafolio.f !== undefined) ? est.portafolio.f : '';
  // Auto-calcular total /45 = suma de 3 comentarios + criterio F
  var fVal = (est.portafolio && est.portafolio.f !== null && est.portafolio.f !== undefined) ? est.portafolio.f : 0;
  var total45 = sumaComentarios.suma + fVal;
  $('pfTotal45').value = total45;
  $('pfAvance').value = Math.round(calcularAvance(est) * 10000) / 10000;

  // Drive
  renderDrive(est);

  $('saveStatus').textContent = '';
  mostrarVista('detail');
}

  function renderComentarios(est) {
    var container = $('comentariosContainer');
    container.innerHTML = '';

    var defs = [
      { key: 'c1', label: 'Comentario 1 — Microeconomía', cls: 'c1' },
      { key: 'c2', label: 'Comentario 2 — Macroeconomía', cls: 'c2' },
      { key: 'c3', label: 'Comentario 3 — Economía Internacional', cls: 'c3' }
    ];

    defs.forEach(function (def) {
      var c = est[def.key] || {};
      var notas = c.notas || {};
      var total = (c.total !== null && c.total !== undefined && c.total !== '') ? c.total : '—';
      var palabras = c.palabras;
      var palabrasWarn = (palabras !== null && palabras !== undefined && palabras !== '' && Number(palabras) > 800);
      var palabrasVal = (palabras !== null && palabras !== undefined) ? palabras : '';
      var palabrasLabel = palabrasWarn ? 'Palabras <span class="warn">⚠</span>' : 'Palabras';

      var card = document.createElement('section');
      card.className = 'card comentario-card ' + def.cls;
      card.innerHTML =
        '<div class="comentario-head">' +
          '<span class="comentario-tag">' + def.label + '</span>' +
          '<span class="comentario-total">Total: <span data-total="' + def.key + '">' + total + '</span> /14</span>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="form-field full"><label>Título del artículo</label>' +
            '<input type="text" data-c="' + def.key + '" data-field="titulo" value="' + escAttr(c.titulo || '') + '"></div>' +
          '<div class="form-field"><label>Fuente</label>' +
            '<input type="text" data-c="' + def.key + '" data-field="fuente" value="' + escAttr(c.fuente || '') + '"></div>' +
          '<div class="form-field"><label>F. publicación</label>' +
            '<input type="date" data-c="' + def.key + '" data-field="fPub" value="' + escAttr(c.fPub || '') + '"></div>' +
          '<div class="form-field"><label>F. elaboración</label>' +
            '<input type="date" data-c="' + def.key + '" data-field="fElab" value="' + escAttr(c.fElab || '') + '"></div>' +
          '<div class="form-field"><label>' + palabrasLabel + '</label>' +
            '<input type="number" data-c="' + def.key + '" data-field="palabras" value="' + escAttr(palabrasVal) + '"></div>' +
          '<div class="form-field"><label>Concepto clave</label>' +
            '<input type="text" data-c="' + def.key + '" data-field="concepto" value="' + escAttr(c.concepto || '') + '"></div>' +
          '<div class="form-field"><label>Estatus</label>' +
            '<input type="text" data-c="' + def.key + '" data-field="estatus" value="' + escAttr(c.estatus || '') + '" placeholder="R1, R2, Final…"></div>' +
        '</div>' +
        '<div class="notas-grid">' +
          '<div class="nota-input"><label>A /3</label><input type="number" min="0" max="3" data-c="' + def.key + '" data-nota="A" value="' + escAttr(notas.A !== null && notas.A !== undefined ? notas.A : '') + '"></div>' +
          '<div class="nota-input"><label>B /2</label><input type="number" min="0" max="2" data-c="' + def.key + '" data-nota="B" value="' + escAttr(notas.B !== null && notas.B !== undefined ? notas.B : '') + '"></div>' +
          '<div class="nota-input"><label>C /3</label><input type="number" min="0" max="3" data-c="' + def.key + '" data-nota="C" value="' + escAttr(notas.C !== null && notas.C !== undefined ? notas.C : '') + '"></div>' +
          '<div class="nota-input"><label>D /3</label><input type="number" min="0" max="3" data-c="' + def.key + '" data-nota="D" value="' + escAttr(notas.D !== null && notas.D !== undefined ? notas.D : '') + '"></div>' +
          '<div class="nota-input"><label>E /3</label><input type="number" min="0" max="3" data-c="' + def.key + '" data-nota="E" value="' + escAttr(notas.E !== null && notas.E !== undefined ? notas.E : '') + '"></div>' +
        '</div>' +
        '<div class="form-field full"><label>Comentario del profesor</label>' +
        '<textarea data-c="' + def.key + '" data-field="retroalimentacion" rows="3" placeholder="Retroalimentación para el estudiante…">' + esc(c.retroalimentacion || '') + '</textarea></div>';

      container.appendChild(card);
    });

    // Resumen: suma de los 3 comentarios
    var sumaComentarios = calcularSumaComentarios(est);
    var resumenCard = document.createElement('section');
    resumenCard.className = 'card resumen-comentarios';
    var total42Str = (sumaComentarios.completos === 3) ? sumaComentarios.suma + ' /42' : (sumaComentarios.completos > 0 ? sumaComentarios.suma + ' /42 (parcial: ' + sumaComentarios.completos + '/3)' : '—');
    resumenCard.innerHTML =
      '<h3 class="section-title">Resumen de los 3 comentarios</h3>' +
      '<div class="resumen-grid">' +
        '<div class="resumen-item">' +
          '<span class="resumen-label">Total 3 comentarios</span>' +
          '<span class="resumen-valor total-42">' + total42Str + '</span>' +
        '</div>' +
        '<div class="resumen-item">' +
          '<span class="resumen-label">Comentarios con nota</span>' +
          '<span class="resumen-valor">' + sumaComentarios.completos + ' /3</span>' +
        '</div>' +
      '</div>';
    container.appendChild(resumenCard);
  }

  function renderDrive(est) {
    var container = $('driveContainer');
    container.innerHTML = '';

    var defs = [
      { key: 'c1', label: 'C1 — Microeconomía' },
      { key: 'c2', label: 'C2 — Macroeconomía' },
      { key: 'c3', label: 'C3 — Economía Internacional' }
    ];

    var grid = document.createElement('div');
    grid.className = 'drive-grid';

    defs.forEach(function (def) {
      var files = (est.drive && est.drive[def.key]) ? est.drive[def.key] : [];
      var col = document.createElement('div');
      col.className = 'drive-col';
      col.innerHTML = '<h4>' + def.label + ' <span class="th-sub">(' + files.length + ')</span></h4>';

      var filesDiv = document.createElement('div');
      filesDiv.className = 'drive-files';
      filesDiv.setAttribute('data-drive', def.key);

      if (files.length === 0) {
        filesDiv.innerHTML = '<div class="drive-empty">Sin archivos en Entrega final</div>';
      } else {
        files.forEach(function (f, i) {
          var item = document.createElement('div');
          item.className = 'drive-file';
          item.innerHTML =
            '<span class="file-name">' + esc(f.nombre) + '</span>' +
            '<span class="file-tipo ' + (f.tipo === 'PDF' ? 'pdf' : '') + '">' + esc(f.tipo || '') + '</span>' +
            '<button type="button" class="file-del" data-drive="' + def.key + '" data-idx="' + i + '" title="Eliminar archivo" aria-label="Eliminar archivo">&times;</button>';
          filesDiv.appendChild(item);
        });
      }
      col.appendChild(filesDiv);

      // Añadir archivo
      var add = document.createElement('div');
      add.className = 'drive-add';
      add.innerHTML =
        '<input type="text" placeholder="Nombre del archivo" data-add-name="' + def.key + '">' +
        '<select data-add-tipo="' + def.key + '"><option value="PDF">PDF</option><option value="Doc">Doc</option></select>' +
        '<button type="button" data-add-btn="' + def.key + '">Añadir</button>';
      col.appendChild(add);

      grid.appendChild(col);
    });

    container.appendChild(grid);
  }

  // ===== Reporte de retroalimentación (formato IB "Comentarios del profesor") =====
  // Genera el HTML del reporte oficial para un estudiante: tabla por criterio
  // (DIAGRAMA /3, TERMINOLOGÍA /2, APLICACIÓN Y ANÁLISIS /3, CONCEPTO CLAVE /3,
  // EVALUACIÓN /3) con columnas PUNTOS IB (máximo) y CRITERIOS (nota del
  // estudiante), fila TOTAL /14, comentario del profesor debajo, y pie con
  // CRITERIO F /3 (portafolio.f) y TOTAL /45.
  function htmlReporte(est) {
    var defs = [
      { key: 'c1', label: 'Comentario 1 — Microeconomía' },
      { key: 'c2', label: 'Comentario 2 — Macroeconomía' },
      { key: 'c3', label: 'Comentario 3 — Economía Internacional' }
    ];
    var criterios = [
      { letra: 'A', nombre: 'DIAGRAMA', max: 3 },
      { letra: 'B', nombre: 'TERMINOLOGÍA', max: 2 },
      { letra: 'C', nombre: 'APLICACIÓN Y ANÁLISIS', max: 3 },
      { letra: 'D', nombre: 'CONCEPTO CLAVE', max: 3 },
      { letra: 'E', nombre: 'EVALUACIÓN', max: 3 }
    ];

    var html = '<div class="rep-encabezado">' +
      '<h2>COMENTARIOS DEL PROFESOR</h2>' +
      '<p class="rep-nombre">' + esc(est.nombre) + '</p>' +
      '</div>';

    defs.forEach(function (def) {
      var c = est[def.key] || {};
      var notas = c.notas || {};

      html += '<div class="rep-bloque">' +
        '<h3 class="rep-titulo">' + esc(def.label) + '</h3>' +
        '<table class="rep-tabla">' +
        '<thead><tr><th>Criterio</th><th>PUNTOS IB</th><th>CRITERIOS ' + def.key.toUpperCase() + '</th></tr></thead>' +
        '<tbody>';

      criterios.forEach(function (cr) {
        var val = notas[cr.letra];
        var valStr = (val !== null && val !== undefined && val !== '') ? val : '—';
        html += '<tr>' +
          '<td class="rep-criterio">' + esc(cr.letra + '. ' + cr.nombre) + '</td>' +
          '<td class="rep-puntos">' + cr.max + '</td>' +
          '<td class="rep-nota">' + valStr + '</td>' +
          '</tr>';
      });

      // Total /14 = suma de notas A-E
      var total = (c.total !== null && c.total !== undefined && c.total !== '') ? c.total : '—';
      html += '<tr class="rep-total">' +
        '<td class="rep-criterio">TOTAL</td>' +
        '<td class="rep-puntos">14</td>' +
        '<td class="rep-nota">' + total + '</td>' +
        '</tr>';

      html += '</tbody></table>';

      // Comentario del profesor
      if (c.retroalimentacion) {
        html += '<div class="rep-comentario">' + esc(c.retroalimentacion) + '</div>';
      }

      html += '</div>';
    });

    // Pie: CRITERIO F /3 y TOTAL /45
    var f = (est.portafolio && est.portafolio.f !== null && est.portafolio.f !== undefined) ? est.portafolio.f : '—';
    var t45 = est.portafolio && est.portafolio.total45;
    if (t45 === null || t45 === undefined || t45 === '') {
      // Recalcular: suma de los 3 comentarios + criterio F
      var suma = 0;
      ['c1', 'c2', 'c3'].forEach(function (k) {
        var c = est[k];
        if (c && c.total !== null && c.total !== undefined && c.total !== '') suma += c.total;
      });
      if (f !== '—') suma += f;
      t45 = suma;
    }

    html += '<div class="rep-pie">' +
      '<table class="rep-tabla">' +
      '<tbody>' +
      '<tr>' +
      '<td class="rep-criterio">CRITERIO F <span class="rep-sub">(Portafolio económico: entrega formalmente los tres comentarios económicos)</span></td>' +
      '<td class="rep-puntos">3</td>' +
      '<td class="rep-nota">' + f + '</td>' +
      '</tr>' +
      '<tr class="rep-total">' +
      '<td class="rep-criterio">TOTAL</td>' +
      '<td class="rep-puntos">45</td>' +
      '<td class="rep-nota">' + t45 + '</td>' +
      '</tr>' +
      '</tbody></table>' +
      '</div>';

    return html;
  }

  // ===== Abrir vista de reporte =====
  function abrirReporte(idx) {
    estudianteActual = idx;
    var est = estudiantes[idx];
    $('reporteName').textContent = est.nombre;
    $('reporteContainer').innerHTML = htmlReporte(est);
    mostrarVista('reporte');
  }

  // ===== Imprimir reporte individual =====
  function imprimirReporte() {
    if (estudianteActual === null) return;
    var est = estudiantes[estudianteActual];
    $('printArea').innerHTML = '<div class="rep-pagina">' + htmlReporte(est) + '</div>';
    window.print();
  }

  // ===== Imprimir reportes de todos los estudiantes =====
  function imprimirTodos() {
    $('printArea').innerHTML = activos().map(function (est) {
      return '<div class="rep-pagina">' + htmlReporte(est) + '</div>';
    }).join('');
    window.print();
  }

// ===== Guardar detalle =====
function guardarDetalle() {
  if (estudianteActual === null) return;
  var est = estudiantes[estudianteActual];

  // Comentarios
  ['c1', 'c2', 'c3'].forEach(function (k) {
    var c = est[k] || (est[k] = { titulo: '', fuente: '', fPub: '', fElab: '', palabras: '', concepto: '', estatus: '', notas: { A: null, B: null, C: null, D: null, E: null }, total: null, alertas: [] });
    if (!c.notas) c.notas = { A: null, B: null, C: null, D: null, E: null };
    var inputs = document.querySelectorAll('[data-c="' + k + '"]');
    inputs.forEach(function (inp) {
      var field = inp.getAttribute('data-field');
      if (field) {
        c[field] = inp.value;
      }
    });
    // Notas
    ['A', 'B', 'C', 'D', 'E'].forEach(function (letra) {
      var inp = document.querySelector('[data-c="' + k + '"][data-nota="' + letra + '"]');
      if (inp) {
        var v = inp.value;
        c.notas[letra] = (v === '' || v === null || v === undefined) ? null : Number(v);
      }
    });
    // Total = suma de notas
    var suma = 0, hay = false;
    ['A', 'B', 'C', 'D', 'E'].forEach(function (letra) {
      if (c.notas[letra] !== null && c.notas[letra] !== undefined) { suma += c.notas[letra]; hay = true; }
    });
    c.total = hay ? suma : null;
    // Actualizar total en el DOM
    var totalEl = document.querySelector('[data-total="' + k + '"]');
    if (totalEl) totalEl.textContent = (c.total !== null) ? c.total : '—';
  });

  // Portafolio
  est.portafolio = est.portafolio || { f: null, total45: null };
  var fVal = $('pfF').value;
  est.portafolio.f = (fVal === '') ? null : Number(fVal);
  // Auto-calcular total /45 = suma de 3 comentarios + criterio F
  var sumaComentarios = calcularSumaComentarios(est);
  var total45 = sumaComentarios.suma + (est.portafolio.f || 0);
  est.portafolio.total45 = total45;
  $('pfTotal45').value = total45;

  // Avance (automático: comentarios con nota / 3)
  est.avance = calcularAvance(est);

  // Drive (leer del DOM)
  ['c1', 'c2', 'c3'].forEach(function (k) {
    est.drive = est.drive || { c1: [], c2: [], c3: [] };
    var filesDiv = document.querySelector('[data-drive="' + k + '"]');
    var files = [];
    if (filesDiv) {
      var items = filesDiv.querySelectorAll('.drive-file');
      items.forEach(function (it) {
        var name = it.querySelector('.file-name').textContent;
        var tipo = it.querySelector('.file-tipo').textContent;
        files.push({ nombre: name, tipo: tipo });
      });
    }
    est.drive[k] = files;
  });

  // Persistir
  persistirTodo().then(function () {
    logEdicion(est.nombre, 'detalle', 'guardado');
    var st = $('saveStatus');
    st.textContent = storageMode === 'cloud' ? 'Guardado en la nube ✓' : 'Guardado localmente ✓';
    st.className = 'save-status';
    setTimeout(function () { st.textContent = ''; }, 2500);
    renderGeneral();
  }).catch(function () {
    var st = $('saveStatus');
    st.textContent = 'Error al guardar';
    st.className = 'save-status error';
  });
}

  // ===== Añadir / eliminar archivo Drive =====
  function addDriveFile(key) {
    var nameInput = document.querySelector('[data-add-name="' + key + '"]');
    var tipoSelect = document.querySelector('[data-add-tipo="' + key + '"]');
    var name = nameInput.value.trim();
    if (!name) return;
    var tipo = tipoSelect.value;

    var filesDiv = document.querySelector('[data-drive="' + key + '"]');
    var empty = filesDiv.querySelector('.drive-empty');
    if (empty) empty.remove();

    var item = document.createElement('div');
    item.className = 'drive-file';
    item.innerHTML =
      '<span class="file-name">' + esc(name) + '</span>' +
      '<span class="file-tipo ' + (tipo === 'PDF' ? 'pdf' : '') + '">' + esc(tipo) + '</span>' +
      '<button type="button" class="file-del" data-drive="' + key + '" data-idx="' + filesDiv.children.length + '" title="Eliminar archivo" aria-label="Eliminar archivo">&times;</button>';
    filesDiv.appendChild(item);
    nameInput.value = '';
  }

  function removeDriveFile(key, idx) {
    var filesDiv = document.querySelector('[data-drive="' + key + '"]');
    var items = filesDiv.querySelectorAll('.drive-file');
    if (items[idx]) items[idx].remove();
    if (filesDiv.querySelectorAll('.drive-file').length === 0) {
      filesDiv.innerHTML = '<div class="drive-empty">Sin archivos en Entrega final</div>';
    }
  }

  // ===== Backup JSON =====
  function descargarBackup() {
    var backup = {
      _meta: {
        app: 'seguimiento_ia_ib',
        cohorte: cohorteActual().id,
        exportDate: new Date().toISOString(),
        storageMode: storageMode
      },
      estudiantes: estudiantes
    };
    var blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    var today = new Date().toISOString().split('T')[0];
    a.href = url;
    a.download = 'seguimiento_ia_ib_' + cohorteActual().id + '_backup_' + today + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // ===== Importación de evaluaciones (JSON) =====
  var importModo = 'individual'; // 'individual' | 'masivo'

  // Normaliza un nombre para comparación: minúsculas, sin tildes, espacios colapsados.
  // Ej.: "renata guedez" NO coincide con "RENATA GUEDES" (guedez != guedes).
  function normalizarNombre(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function buscarEstudiante(nombre) {
    var n = normalizarNombre(nombre);
    for (var i = 0; i < estudiantes.length; i++) {
      if (normalizarNombre(estudiantes[i].nombre) === n) return i;
    }
    return -1;
  }

  // Normaliza el campo "comentario": acepta 1, "1", "C1", "c1", "Comentario 1", "comentario1".
  // Devuelve 'c1' | 'c2' | 'c3' | null.
  function normalizarComentario(valor) {
    if (valor === undefined || valor === null) return null;
    var s = String(valor).trim().toUpperCase();
    var m = s.match(/^(?:C|COMENTARIO)\s*([123])$/);
    if (m) return 'c' + m[1];
    if (/^[123]$/.test(s)) return 'c' + s;
    return null;
  }

  // Validación estricta de un objeto de evaluación JSON.
  // Devuelve { ok, errores[], idx, cKey, suma, hayNota }.
  function validarEvaluacion(obj) {
    var errores = [];
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      return { ok: false, errores: ['El JSON no es un objeto válido.'] };
    }

    // Estudiante: si el JSON lo trae, debe coincidir con la lista (comparación normalizada).
    // Si no lo trae y estamos en vista detalle, se usa el estudiante abierto.
    var idx = -1;
    if (obj.estudiante !== undefined && obj.estudiante !== null && String(obj.estudiante).trim() !== '') {
      idx = buscarEstudiante(obj.estudiante);
      if (idx === -1) errores.push('Estudiante no encontrado en ' + cohorteActual().etiqueta + ': "' + obj.estudiante + '".');
      else if (estudiantes[idx].retirado) errores.push('El estudiante "' + estudiantes[idx].nombre + '" está marcado como retirado. Restáuralo antes de importar.');
    } else if (importModo === 'individual' && estudianteActual !== null) {
      idx = estudianteActual;
    } else {
      errores.push('Falta el campo "estudiante" o no coincide con la lista.');
    }

    // Comentario: 1, 2 o 3 (acepta también "C1", "c1", "Comentario 1")
    var cKey = normalizarComentario(obj.comentario);
    if (!cKey) errores.push('El campo "comentario" debe ser 1, 2 o 3 (o "C1", "C2", "C3").');

    // Notas: A 0-3, B 0-2, C 0-3, D 0-3, E 0-3
    var limites = { A: 3, B: 2, C: 3, D: 3, E: 3 };
    var suma = 0, hayNota = false;
    var notas = obj.notas;
    if (!notas || typeof notas !== 'object') {
      errores.push('Falta el campo "notas" (objeto con A, B, C, D, E).');
    } else {
      ['A', 'B', 'C', 'D', 'E'].forEach(function (l) {
        var v = notas[l];
        if (v === undefined || v === null || v === '') return;
        v = Number(v);
        if (isNaN(v) || v < 0 || v > limites[l]) {
          errores.push('Nota ' + l + ' inválida: debe ser 0-' + limites[l] + '.');
        } else {
          suma += v; hayNota = true;
        }
      });
      if (!hayNota) errores.push('El campo "notas" no tiene valores válidos.');
    }

    // Palabras: número >= 0
    if (obj.palabras !== undefined && obj.palabras !== null && obj.palabras !== '') {
      var p = Number(obj.palabras);
      if (isNaN(p) || p < 0) errores.push('El campo "palabras" debe ser un número mayor o igual a 0.');
    }

    // Alertas: arreglo de textos
    if (obj.alertas !== undefined && obj.alertas !== null) {
      if (!Array.isArray(obj.alertas)) {
        errores.push('El campo "alertas" debe ser un arreglo de textos.');
      } else {
        obj.alertas.forEach(function (a) {
          if (typeof a !== 'string') errores.push('Cada alerta debe ser un texto.');
        });
      }
    }

    return { ok: errores.length === 0, errores: errores, idx: idx, cKey: cKey, suma: suma, hayNota: hayNota };
  }

  // Importa una o varias evaluaciones desde un string JSON.
  // Acepta un objeto único o un arreglo de objetos.
  function importarEvaluacion(jsonStr) {
    var results = $('importResults');
    results.innerHTML = '';

    // Normalizar: quitar BOM, trim, y detectar múltiples objetos sin array wrapper
    var norm = jsonStr.replace(/^\uFEFF/, '').trim();
    // Si no empieza con [ ni {, no hay nada parseable
    if (!norm.startsWith('[') && !norm.startsWith('{')) {
      results.innerHTML = '<div class="import-err">No se detectó JSON válido. Pegá el array de objetos o un objeto individual.</div>';
      return;
    }
    // Si empieza con { pero no con [, intentar envolver múltiples objetos
    if (norm.startsWith('{') && !norm.startsWith('[')) {
      // Reunir todos los bloques {...} separados por comas opcionales
      var unified = '', depth = 0, inStr = false, escaped = false;
      for (var i = 0; i < norm.length; i++) {
        var ch = norm[i];
        if (escaped) { escaped = false; unified += ch; continue; }
        if (ch === '\\') { escaped = true; unified += ch; continue; }
        if (ch === '"') { inStr = !inStr; unified += ch; continue; }
        if (inStr) { unified += ch; continue; }
        if (ch === '{' || ch === '[') depth++;
        if (ch === '}' || ch === ']') depth--;
        unified += ch;
        // Si depth volvió a 0 después de }, posible separador
        if (depth === 0 && ch === '}' && i < norm.length - 1) {
          var rest = norm.substring(i + 1).trim();
          if (rest.length > 0 && rest[0] !== ',') {
            // Falta coma separadora, insertar una
            unified += ',';
          }
        }
      }
      // Quitar coma trailing antes de ]
      unified = unified.replace(/,\s*\]/, ']');
      // Si no quedó envuelto en [], envolver
      if (!unified.startsWith('[')) unified = '[' + unified + ']';
      norm = unified;
    }

    var parsed;
    try {
      parsed = JSON.parse(norm);
    } catch (e) {
      results.innerHTML = '<div class="import-err">JSON inválido: ' + esc(e.message) + '. Asegurate de pegar un JSON válido (array de objetos o un objeto individual).</div>';
      return;
    }

    var items = Array.isArray(parsed) ? parsed : [parsed];
    var okCount = 0, errCount = 0;
    var importados = [];

    items.forEach(function (obj) {
      // Registro de portafolio: {"estudiante": "...", "criterioF": 0-3}, sin campo "comentario".
      if (obj && typeof obj === 'object' && !Array.isArray(obj) &&
          obj.criterioF !== undefined && obj.comentario === undefined) {
        var refF = obj.estudiante ? String(obj.estudiante) : '(sin estudiante)';
        var idxF = obj.estudiante ? buscarEstudiante(obj.estudiante) : -1;
        var fNum = Number(obj.criterioF);
        var erroresF = [];
        if (idxF === -1) erroresF.push('Estudiante no encontrado en ' + cohorteActual().etiqueta + ': "' + refF + '".');
        else if (estudiantes[idxF].retirado) erroresF.push('El estudiante está marcado como retirado.');
        if (!Number.isInteger(fNum) || fNum < 0 || fNum > 3) erroresF.push('"criterioF" debe ser un entero de 0 a 3.');
        if (erroresF.length) {
          errCount++;
          results.innerHTML += '<div class="import-err">' + esc(refF) + ': ' + esc(erroresF.join('; ')) + '</div>';
          return;
        }
        var estF = estudiantes[idxF];
        estF.portafolio = estF.portafolio || { f: null, total45: null };
        estF.portafolio.f = fNum;
        estF.portafolio.total45 = calcularSumaComentarios(estF).suma + fNum;
        if (Array.isArray(obj.alertas)) estF.portafolio.alertas = obj.alertas.slice();
        okCount++;
        importados.push({ est: estF, cKey: 'portafolio', total: fNum });
        results.innerHTML += '<div class="import-ok">✓ ' + esc(estF.nombre) + ' — Criterio F importado (' + fNum + '/3; total ' + estF.portafolio.total45 + '/45).</div>';
        return;
      }

      var v = validarEvaluacion(obj);
      var nombreRef = (obj && typeof obj === 'object' && obj.estudiante) ? obj.estudiante : '(estudiante actual)';
      if (!v.ok) {
        errCount++;
        results.innerHTML += '<div class="import-err">' + esc(nombreRef) + ': ' + esc(v.errores.join('; ')) + '</div>';
        return;
      }

      // Aplicar al estudiante
      var est = estudiantes[v.idx];
      var c = est[v.cKey] || (est[v.cKey] = {});
      if (obj.titulo !== undefined) c.titulo = String(obj.titulo);
      if (obj.fuente !== undefined) c.fuente = String(obj.fuente);
      if (obj.fechaPublicacion !== undefined) c.fPub = String(obj.fechaPublicacion);
      if (obj.fechaElaboracion !== undefined) c.fElab = String(obj.fechaElaboracion);
      if (obj.palabras !== undefined && obj.palabras !== null && obj.palabras !== '') c.palabras = Number(obj.palabras);
      if (obj.conceptoClave !== undefined) c.concepto = String(obj.conceptoClave);
      if (obj.estatus !== undefined) c.estatus = String(obj.estatus);
      if (obj.retroalimentacion !== undefined) c.retroalimentacion = String(obj.retroalimentacion);
      if (!c.notas) c.notas = {};
      ['A', 'B', 'C', 'D', 'E'].forEach(function (l) {
        if (obj.notas && obj.notas[l] !== undefined && obj.notas[l] !== null && obj.notas[l] !== '') {
          c.notas[l] = Number(obj.notas[l]);
        }
      });
      // Total siempre recalculado = suma A-E (regla de la rúbrica)
      c.total = v.suma;
      est.avance = calcularAvance(est);
      if (Array.isArray(obj.alertas)) c.alertas = obj.alertas.slice();

      okCount++;
      importados.push({ est: est, cKey: v.cKey, total: c.total });
      results.innerHTML += '<div class="import-ok">✓ ' + esc(est.nombre) + ' — ' + esc(v.cKey.toUpperCase()) + ' importado (total ' + c.total + '/14).</div>';
    });

    if (okCount > 0) {
      persistirTodo().then(function () {
        importados.forEach(function (imp) {
          logEdicion(imp.est.nombre, 'importacion_' + imp.cKey, 'total ' + imp.total);
        });
        renderGeneral();
        if (estudianteActual !== null) abrirDetalle(estudianteActual);
        var st = $('saveStatus');
        if (st) {
          st.textContent = okCount + ' evaluación(es) importada(s) ✓';
          st.className = 'save-status';
          setTimeout(function () { st.textContent = ''; }, 3000);
        }
        if (errCount === 0) cerrarModalImportar();
      }).catch(function () {
        results.innerHTML += '<div class="import-err">Error al guardar en la nube. Revisa la conexión.</div>';
      });
    }
  }

  // ===== Modal de importación =====
  function abrirModalImportar(modo) {
    importModo = modo;
    $('importModalTitle').textContent = (modo === 'masivo')
      ? 'Importación masiva de evaluaciones'
      : 'Importar evaluación';
    var ta = $('importTextarea');
    ta.value = '';
    $('importResults').innerHTML = '';
    ta.placeholder = (modo === 'individual' && estudianteActual !== null)
      ? '{"comentario":1,"titulo":"...","notas":{"A":3,"B":2,"C":2,"D":2,"E":2}}'
      : '[{"estudiante":"' + ((activos()[0] || {}).nombre || 'NOMBRE COMPLETO') + '","comentario":1,"titulo":"...","notas":{"A":3,"B":2,"C":2,"D":2,"E":2}}]';
    $('importModal').hidden = false;
    ta.focus();
  }

  function cerrarModalImportar() {
    $('importModal').hidden = true;
  }

  // ===== Retiro, restauración y alta de estudiantes =====
  // Retirar NO borra datos: el estudiante se oculta de la lista, de los
  // conteos, de la impresión masiva y de la importación, y se puede restaurar.
  function alternarRetiro() {
    if (estudianteActual === null) return;
    var est = estudiantes[estudianteActual];
    var msg = est.retirado
      ? '¿Restaurar a ' + est.nombre + ' al programa? Volverá a la lista con todas sus notas.'
      : '¿Marcar a ' + est.nombre + ' como retirado del programa? Sus notas se conservan y puedes restaurarlo cuando quieras.';
    if (!window.confirm(msg)) return;
    est.retirado = !est.retirado;
    est.fechaRetiro = est.retirado ? new Date().toISOString().split('T')[0] : null;
    persistirTodo().then(function () {
      logEdicion(est.nombre, 'retirado', est.retirado);
      renderGeneral();
      if (est.retirado) {
        mostrarVista('general');
      } else {
        abrirDetalle(estudianteActual);
      }
    }).catch(function () {
      est.retirado = !est.retirado;
      window.alert('No se pudo guardar el cambio. Revisa la conexión.');
    });
  }

  function agregarEstudiante() {
    var nombre = window.prompt('Nombre completo del estudiante (apellidos y nombres), para ' + cohorteActual().etiqueta + ':');
    if (nombre === null) return;
    nombre = nombre.replace(/\s+/g, ' ').trim().toUpperCase();
    if (!nombre) return;
    var existe = buscarEstudiante(nombre);
    if (existe !== -1) {
      if (estudiantes[existe].retirado) {
        window.alert(nombre + ' ya está en la lista como retirado. Activa "Mostrar retirados", ábrelo y pulsa "Restaurar al programa".');
      } else {
        window.alert(nombre + ' ya está en la lista.');
      }
      return;
    }
    estudiantes.push(normalizarEstudiante({ nombre: nombre, retirado: false }));
    estudiantes.sort(function (a, b) { return normalizarNombre(a.nombre).localeCompare(normalizarNombre(b.nombre)); });
    persistirTodo().then(function () {
      logEdicion(nombre, 'alta', cohorteActual().id);
      renderGeneral();
    }).catch(function () {
      window.alert('No se pudo guardar el estudiante. Revisa la conexión.');
    });
  }

  // ===== Navegación de vistas =====
  function mostrarVista(vista) {
    $('viewGeneral').classList.toggle('active', vista === 'general');
    $('viewDetail').classList.toggle('active', vista === 'detail');
    $('viewReporte').classList.toggle('active', vista === 'reporte');
    document.body.classList.toggle('vista-reporte', vista === 'reporte');
    window.scrollTo(0, 0);
  }

  // ===== Escapado =====
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escAttr(s) {
    return esc(s).replace(/"/g, '&quot;');
  }

// ===== Eventos =====
function bindEvents() {
  $('loginForm').addEventListener('submit', function (e) { e.preventDefault(); doLogin(); });
  $('btnLogout').addEventListener('click', doLogout);
  $('btnBack').addEventListener('click', function () { mostrarVista('general'); });
  $('btnSaveDetail').addEventListener('click', guardarDetalle);
  $('btnBackup').addEventListener('click', descargarBackup);
  if ($('selCohorte')) $('selCohorte').addEventListener('change', function () { cambiarCohorte(this.value); });
  if ($('chkRetirados')) $('chkRetirados').addEventListener('change', function () { mostrarRetirados = this.checked; renderGeneral(); });
  if ($('btnAgregarEst')) $('btnAgregarEst').addEventListener('click', agregarEstudiante);
  if ($('btnRetiro')) $('btnRetiro').addEventListener('click', alternarRetiro);

  // Auto-calcular total /45 al cambiar criterio F
  $('pfF').addEventListener('input', function () {
    if (estudianteActual === null) return;
    var est = estudiantes[estudianteActual];
    var fVal = this.value;
    var f = (fVal === '') ? 0 : Number(fVal);
    var sumaComentarios = calcularSumaComentarios(est);
    var total45 = sumaComentarios.suma + f;
    $('pfTotal45').value = total45;
  });

  // Reporte de retroalimentación
  $('btnPrintReporte').addEventListener('click', imprimirReporte);
  $('btnBackReporte').addEventListener('click', function () { mostrarVista('general'); });
  $('btnPrintTodos').addEventListener('click', imprimirTodos);

  // Importación de evaluaciones
  $('btnImportarMasiva').addEventListener('click', function () { abrirModalImportar('masivo'); });
  $('btnImportar').addEventListener('click', function () { abrirModalImportar('individual'); });
  $('importModalClose').addEventListener('click', cerrarModalImportar);
  $('importModalCancel').addEventListener('click', cerrarModalImportar);
  $('importModalConfirm').addEventListener('click', function () {
    importarEvaluacion($('importTextarea').value);
  });
  // Cerrar con Escape
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('importModal').hidden) cerrarModalImportar();
  });
  // Cerrar al hacer clic fuera del modal
  $('importModal').addEventListener('click', function (e) {
    if (e.target === $('importModal')) cerrarModalImportar();
  });

  // Delegación para añadir/eliminar archivos del Drive
  $('driveContainer').addEventListener('click', function (e) {
    var del = e.target.closest('.file-del');
    if (del) {
      removeDriveFile(del.getAttribute('data-drive'), Number(del.getAttribute('data-idx')));
      return;
    }
    var addBtn = e.target.closest('[data-add-btn]');
    if (addBtn) {
      addDriveFile(addBtn.getAttribute('data-add-btn'));
    }
  });
}

  // ===== Service Worker =====
  function registerSW() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(function (err) {
        console.warn('SW registration falló:', err);
      });
    }
  }

  // ===== Init =====
  function init() {
    bindEvents();
    registerSW();

    initFirebase();
    var a = auth();
    if (!a) { mostrarLogin('No se pudo cargar Firebase. Revisa tu conexión y recarga la página.'); return; }
    a.onAuthStateChanged(function (user) {
      if (user) { if ($('app').hidden) showApp(); }
      else { mostrarLogin(); }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
