const LIBRO = '1ss-INGy2LgBaREteyrPQB35AiAzgTpecrRKUfE8oxp0';
const CLIENTE = '756258617711-pqe3js4qqshdsfmr7of7d3ga0r6r9kd9.apps.googleusercontent.com';
const COLUMNAS = {docRecogida:12,captura:17,factEmitida:14,docEntregada:13};
const normalizar = v => String(v || '').trim().toLowerCase();
const marcado = v => ['true','verdadero','✓'].includes(normalizar(v));

function cuenta_(token) {
  if (typeof token !== 'string' || !token || token.length > 4096) throw Error();
  const response = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token='+encodeURIComponent(token),{muteHttpExceptions:true});
  if (response.getResponseCode() !== 200) throw Error();
  const info = JSON.parse(response.getContentText());
  if (info.aud !== CLIENTE || !marcado(info.email_verified ?? info.verified_email) || !info.email || !(Number(info.expires_in)>0)) throw Error();
  return normalizar(info.email);
}

function operar_(email,p) {
  const libro = SpreadsheetApp.openById(LIBRO);
  const perfiles = libro.getSheetByName('INSTRUCTORES').getDataRange().getDisplayValues().slice(1);
  const coincidencias = perfiles.filter(r => normalizar(r[0]) === email);
  if (coincidencias.length !== 1 || !normalizar(coincidencias[0][1])) throw Error();
  const nombre = coincidencias[0][1].trim();
  const hoja = libro.getSheetByName('CURSOS');
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const filas = hoja.getDataRange().getDisplayValues();
    if (filas[0][16] !== 'CAPTURA_ASISTENTES') throw Error();
    const cursos = [];
    for (let i=1;i<filas.length;i++) {
      const r = filas[i];
      if (!r[1] || marcado(r[15]) || !normalizar(r[6]).split(/\s+y\s+|[,;/&+]/).some(parte=>parte.trim()===normalizar(nombre))) continue;
      if (p.accion==='listar' && !r[10]) {
        r[10]=Utilities.getUuid();
        hoja.getRange(i+1,11).setValue(r[10]);
      }
      const c = {id:r[10],fecha:r[1],inicio:r[2],fin:r[3],curso:r[4],lugar:r[5],instructor:r[6],solicitante:r[7],obs:r[8],autor:r[9],realizado:marcado(r[0])};
      for (const [campo,col] of Object.entries(COLUMNAS)) c[campo]=marcado(r[col-1]);
      if (p.accion==='marcar' && p.id && c.id===p.id) {
        if (!Object.prototype.hasOwnProperty.call(COLUMNAS,p.campo) || typeof p.valor!=='boolean' || filas.filter(f=>f[10]===p.id).length!==1) throw Error();
        hoja.getRange(i+1,COLUMNAS[p.campo]).setValue(p.valor);
        c[p.campo]=p.valor;
        if (Object.keys(COLUMNAS).every(campo=>c[campo])) hoja.getRange(i+1,1).setValue(true);
        return {ok:true};
      }
      cursos.push(c);
    }
    if (p.accion!=='listar') throw Error();
    return {ok:true,nombre,cursos};
  } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}

function consultarInstructor(sesion,datos) {
  if (!/^[a-f0-9-]{36}$/.test(sesion)) throw Error('Sesión caducada');
  const email = CacheService.getUserCache().get('portal:'+sesion);
  if (!email) throw Error('Vuelve a iniciar sesión.');
  return operar_(email,datos);
}

function cerrarSesionInstructor(sesion) {
  CacheService.getUserCache().remove('portal:'+sesion);
}

function doGet() {
  return HtmlService.createHtmlOutput('<p>Abre el <a target="_top" href="https://franjam32.github.io/cursos-tes/cursos_instructor.html">portal de instructores</a> para acceder con tu cuenta de Google.</p>');
}

function doPost(e) {
  try {
    const email = cuenta_(e.parameter.identidad);
    const sesion = Utilities.getUuid();
    const html = HtmlService.createHtmlOutputFromFile('Portal').getContent();
    CacheService.getUserCache().put('portal:'+sesion,email,3000);
    return HtmlService.createHtmlOutput(html.replace('<head>', '<head><meta name="sesion-instructor" content="'+sesion+'">'))
      .addMetaTag('viewport','width=device-width, initial-scale=1').setTitle('Mis cursos · TES');
  } catch {
    return doGet();
  }
}
