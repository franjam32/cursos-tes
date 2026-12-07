
const CLIENT_ID  = '756258617711-pqe3js4qqshdsfmr7of7d3ga0r6r9kd9.apps.googleusercontent.com';
const API_INSTRUCTORES = 'https://script.google.com/macros/s/AKfycbx_RVz_TUJKRHVwObNqnxhCSNKeFcCollebLE8pMj7yhUcxHBFdhUnsYRza46kY33sP/exec';
const sesion = document.querySelector('meta[name="sesion-instructor"]')?.content;
function consultar(datos) {
  return new Promise((resolve,reject) => google.script.run.withSuccessHandler(resolve)
    .withFailureHandler(reject).consultarInstructor(sesion,datos));
}
let cursos=[], misCursos=[], filtroActivo='todos';
let usuarioActual='', emailActual='';
let gapiOk=false, gisOk=false, tokenClient=null, syncTimer=null;
let calMes=new Date().getMonth(), calAnyo=new Date().getFullYear();
let vistaCalendario=false, _calCurso=null;

// ── EMAIL INPUT ────────────────────────────────────────────────
function onEmailInput() {
  const val = document.getElementById('emailInput').value.trim();
  const valido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
  const btn = document.getElementById('btnEntrar');
  btn.classList.toggle('active', valido);
  document.getElementById('loginError').style.display = 'none';
}

function entrar() {
  const email = document.getElementById('emailInput').value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;

  emailActual = email;
  document.getElementById('loginNote').style.display = 'block';
  document.getElementById('loginNote').textContent = 'Verificando correo…';
  document.getElementById('btnEntrar').innerHTML = '<span class="spinner"></span>';
  document.getElementById('loginError').style.display = 'none';

  cargarGoogleAPI();
}

function cargarGoogleAPI() {
  const script = document.createElement('script');
  script.src = 'https://accounts.google.com/gsi/client';
  script.onload = () => google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID, scope:'openid email',include_granted_scopes:false,login_hint:emailActual,
    callback: async resp => {
      try {
        if (!resp.access_token) throw new Error('Revisa la cuenta de Google seleccionada.');
        const form = document.createElement('form');
        form.method='post';
        form.action=API_INSTRUCTORES+'#'+document.documentElement.dataset.tema;
        const campo = document.createElement('input');
        campo.type='hidden'; campo.name='identidad'; campo.value=resp.access_token;
        form.appendChild(campo); document.body.appendChild(form); form.submit();
      } catch (e) { mostrarErrorLogin(e.message); }
    }
  }).requestAccessToken({prompt:'select_account'});
  document.head.appendChild(script);
}
async function leerCursos() {
  const result = await consultar({accion:'listar'});
  usuarioActual = result.nombre;
  misCursos = result.cursos;
}
function mostrarErrorLogin(msg) {
  const err = document.getElementById('loginError');
  err.textContent = msg;
  err.style.display = 'block';
  document.getElementById('loginNote').style.display = 'none';
  document.getElementById('btnEntrar').innerHTML = '<span id="btnLabel">Acceder a mis cursos</span>';
  document.getElementById('btnEntrar').classList.add('active');
}

function mostrarApp() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  document.getElementById('syncUser').textContent = '👤 ' + usuarioActual;
  setSyncSyncing('Cargando cursos…');
  mostrarHintPWA();
  mostrarBannerNotificaciones();
  // Guardar sesión en localStorage para reconexión rápida
  localStorage.setItem('ins_email', emailActual);
  localStorage.setItem('ins_nombre', usuarioActual);
}

// ── CERRAR SESIÓN ─────────────────────────────────────────────
function cerrarSesion() {
  if (!confirm('¿Cerrar sesión?')) return;
  localStorage.removeItem('ins_email');
  localStorage.removeItem('ins_nombre');
  if (sesion) google.script.run.cerrarSesionInstructor(sesion);
  document.getElementById('app').style.display='none';
  document.getElementById('loginScreen').style.display='block';
  document.querySelector('.login-box').innerHTML='<a target="_top" href="https://franjam32.github.io/cursos-tes/cursos_instructor.html">Volver a entrar</a>';
  clearInterval(syncTimer);

}

// ── CARGAR CURSOS ─────────────────────────────────────────────
async function cargarCursos() {
  setSyncSyncing('Sincronizando…');
  try {
    await leerCursos();
    setSyncOk(`Actualizado · ${new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}`);
    render();
    programarNotificaciones();
  } catch(e) {
    console.error(e);
    setSyncError('Error al conectar con el Sheet');
  }
}

function normH(h) {
  if(!h) return '';
  const p=h.toString().split(':');
  return p.length>=2?p[0].padStart(2,'0')+':'+p[1].padStart(2,'0'):h;
}

async function sincronizar() { await cargarCursos(); if(vistaCalendario) renderCalendario(); }
function iniciarAutoSync() { if(syncTimer) clearInterval(syncTimer); syncTimer=setInterval(cargarCursos,60000); }
function setSyncOk(m)      { _sync('ok',m); }
function setSyncSyncing(m) { _sync('syncing',m); }
function setSyncError(m)   { _sync('error',m); }
function _sync(e,m) { document.getElementById('syncDot').className=`sync-dot ${e}`; document.getElementById('syncMsg').textContent=m; }

// ── HELPERS ───────────────────────────────────────────────────
function tipoKey(v) {
  const s=(v||'').toLowerCase();
  if(s.includes('ppaa')||s.includes('primeros')) return 'ppaa';
  if(s.includes('desa')) return 'desa';
  if(s.includes('svb')||s.includes('soporte')) return 'svb';
  if(s.includes('tpc')||s.includes('transporte')) return 'tpc';
  if(s.includes('amv')||s.includes('múltiples')||s.includes('multiples')) return 'amv';
  return 'otro';
}

function fechaISO(f) {
  if(!f) return '';
  if(f.includes('/')) { const p=f.split('/'); return `${p[2]}-${p[1].padStart(2,'0')}-${p[0].padStart(2,'0')}`; }
  return f;
}

function formatFecha(f) {
  if(!f) return '—';
  const iso=fechaISO(f);
  const d=new Date(iso+'T12:00');
  if(isNaN(d)) return f;
  return d.toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short'});
}

function calcH(ini,fin) {
  const [ih,im]=ini.split(':').map(Number),[fh,fm]=fin.split(':').map(Number);
  let m=(fh*60+fm)-(ih*60+im); if(m<0)m+=1440;
  return (m/60).toFixed(1);
}

// ── RENDER ────────────────────────────────────────────────────
function textoHtml(value) {
  const span=document.createElement('span');
  span.textContent=value;
  return span.innerHTML;
}
function render() {
  const hoy=new Date(); hoy.setHours(0,0,0,0);
  const proximos=misCursos.filter(c=>{
    const d=new Date(fechaISO(c.fecha)+'T12:00');
    return !c.realizado&&d>=hoy;
  }).sort((a,b)=>new Date(fechaISO(a.fecha))-new Date(fechaISO(b.fecha)));

  // Próximo curso
  const pw=document.getElementById('proximoWrap');
  const proximo=proximos[0];
  if(proximo&&filtroActivo==='todos') {
    const cursoPuro2 = new Date(fechaISO(proximo.fecha)+'T00:00:00'); cursoPuro2.setHours(0,0,0,0);
    const hoyPuro2 = new Date(); hoyPuro2.setHours(0,0,0,0);
    const dias = Math.floor((cursoPuro2 - hoyPuro2) / 864e5);
    const dl=dias===0?'HOY':dias===1?'MAÑANA':`EN ${dias} DÍAS`;
    const horas=proximo.inicio&&proximo.fin?calcH(proximo.inicio,proximo.fin):'';
    pw.innerHTML=`<div class="proximo-card">
      <div class="proximo-fecha">${dl} · ${textoHtml(formatFecha(proximo.fecha))}</div>
      <div class="proximo-lugar">${textoHtml(proximo.lugar||'Sin ubicación')}</div>
      <div class="proximo-meta">${textoHtml(proximo.curso||'')}${proximo.inicio&&proximo.fin?` · ${textoHtml(proximo.inicio)}–${textoHtml(proximo.fin)}`:''}${horas?` · ${horas}h`:''}${proximo.solicitante?` · ${textoHtml(proximo.solicitante)}`:''}</div>
      <div class="proximo-actions">
        <button class="btn-proximo" data-action="cal" data-idx="${misCursos.indexOf(proximo)}">📅 Añadir al calendario</button>
      </div>
    </div>`;
  } else pw.innerHTML='';

  // Summary
  const realizados=misCursos.filter(c=>c.realizado).length;
  const totalH=misCursos.filter(c=>c.realizado&&c.inicio&&c.fin).reduce((s,c)=>s+parseFloat(calcH(c.inicio,c.fin)),0);
  if(filtroActivo==='todos') {
    document.getElementById('summaryGrid').innerHTML=`
      <div class="summary-card"><div class="summary-label">Pendientes</div><div class="summary-value">${proximos.length}</div><div class="summary-sub">cursos asignados</div></div>
      <div class="summary-card"><div class="summary-label">Realizados</div><div class="summary-value" style="color:#a080e0">${realizados}</div><div class="summary-sub">${totalH.toFixed(0)}h impartidas</div></div>`;
  } else document.getElementById('summaryGrid').innerHTML='';

  document.getElementById('counterStrip').innerHTML=
    `<div class="counter-pill">📚 <strong>${misCursos.length}</strong> mis cursos</div>`+
    `<div class="counter-pill">🕐 <strong>${proximos.length}</strong> pendientes</div>`;

  // Lista
  let datos=[...misCursos];
  if(filtroActivo==='pendiente') datos=datos.filter(c=>!c.realizado);
  else if(filtroActivo==='realizado') datos=datos.filter(c=>c.realizado);
  datos.sort((a,b)=>new Date(fechaISO(a.fecha))-new Date(fechaISO(b.fecha)));

  const lista=document.getElementById('lista');
  if(!datos.length) {
    lista.innerHTML=`<div class="empty-state"><div class="empty-icon">📋</div><div class="empty-title">Sin cursos</div><div class="empty-sub">No tienes cursos ${filtroActivo==='pendiente'?'pendientes':'registrados'} en este momento.</div></div>`;
    return;
  }

  lista.innerHTML=datos.map(c=>{
    const tk=tipoKey(c.curso);
    const horas=c.inicio&&c.fin?calcH(c.inicio,c.fin):'';
    const idx=misCursos.indexOf(c);
    return `<div class="curso-card tipo-${tk} ${c.realizado?'realizado':''}" data-action="detalle" data-idx="${idx}">
      <div class="card-header">
        <div style="display:flex;gap:6px;align-items:center">
          <span class="tipo-badge tipo-${tk}">${textoHtml(c.curso||'—')}</span>
          ${c.realizado?'<span class="realizado-badge">✓ Realizado</span>':''}
        </div>
        <span class="card-fecha">${textoHtml(formatFecha(c.fecha))}</span>
      </div>
      <div class="card-lugar">${textoHtml(c.lugar||'Sin ubicación')}</div>
      <div class="card-meta">
        ${c.inicio&&c.fin?`<span class="meta-item">🕐 ${textoHtml(c.inicio)}–${textoHtml(c.fin)}</span>`:''}
        ${horas?`<span class="meta-item">⏱ ${horas}h</span>`:''}
        ${c.solicitante?`<span class="meta-item">🏢 ${textoHtml(c.solicitante)}</span>`:''}
      </div>
      ${renderChecklist(c, idx)}
      <div class="card-actions">
        <button class="btn-accion" data-action="cal" data-idx="${idx}">📅 Calendario</button>
      </div>
    </div>`;
  }).join('');
}

function filtrar(tipo,el) {
  filtroActivo=tipo;
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
  if(tipo==='cal') {
    vistaCalendario=true;
    document.getElementById('listaView').style.display='none';
    document.getElementById('calView').style.display='block';
    renderCalendario(); return;
  }
  vistaCalendario=false;
  document.getElementById('listaView').style.display='block';
  document.getElementById('calView').style.display='none';
  document.getElementById('sectionTitle').textContent={todos:'Todos mis cursos',pendiente:'Pendientes',realizado:'Realizados'}[tipo]||tipo;
  render();
}

// ── DETALLE ───────────────────────────────────────────────────
function verDetalle(idx) {
  const c=misCursos[idx]; if(!c) return;
  const tk=tipoKey(c.curso);
  const horas=c.inicio&&c.fin?calcH(c.inicio,c.fin):'';
  document.getElementById('detalleModal').innerHTML=`
    <div class="modal-handle"></div>
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:13px;flex-wrap:wrap;gap:6px">
      <span class="tipo-badge tipo-${tk}">${textoHtml(c.curso||'—')}</span>
      ${c.realizado?'<span class="realizado-badge">✓ Realizado</span>':'<span style="font-size:11px;color:#00e5a0;font-weight:600">Pendiente</span>'}
      <span style="font-size:12px;color:var(--muted)">${textoHtml(formatFecha(c.fecha))}</span>
    </div>
    <div class="modal-title">${textoHtml(c.lugar||'Sin ubicación')}</div>
    ${horas?`<div class="horas-big">${horas}<span style="font-size:14px;color:var(--muted)"> h</span></div>`:''}
    <div class="detail-grid" style="margin-top:13px">
      ${c.inicio?`<div class="detail-item"><div class="detail-label">Inicio</div><div class="detail-value">${textoHtml(c.inicio)}</div></div>`:''}
      ${c.fin?`<div class="detail-item"><div class="detail-label">Fin</div><div class="detail-value">${textoHtml(c.fin)}</div></div>`:''}
      ${c.solicitante?`<div class="detail-item full"><div class="detail-label">Solicitante</div><div class="detail-value">${textoHtml(c.solicitante)}</div></div>`:''}
      ${c.obs?`<div class="detail-item full"><div class="detail-label">Observaciones</div><div class="detail-value">${textoHtml(c.obs)}</div></div>`:''}
    </div>
    <div class="modal-footer">
      <button class="btn-cancel" onclick="cerrarDetalle()">Cerrar</button>
      <button class="btn-save" onclick="cerrarDetalle();abrirCalModal(${idx})">📅 Calendario</button>
    </div>`;
  document.getElementById('detalleOverlay').classList.add('open');
  document.body.style.overflow='hidden';
}

function cerrarDetalle() { document.getElementById('detalleOverlay').classList.remove('open'); document.body.style.overflow=''; }
function cerrarSiOverlay(e,id) { if(e.target===document.getElementById(id)){ document.getElementById(id).classList.remove('open'); document.body.style.overflow=''; } }

// ── CALENDARIO VISTA ──────────────────────────────────────────
function cambiarMes(d) { calMes+=d; if(calMes>11){calMes=0;calAnyo++;}if(calMes<0){calMes=11;calAnyo--;} renderCalendario(); }

function renderCalendario() {
  const label=new Date(calAnyo,calMes,1).toLocaleDateString('es-ES',{month:'long',year:'numeric'});
  document.getElementById('calMesLabel').textContent=label.charAt(0).toUpperCase()+label.slice(1);
  const hoy=new Date(), offset=(new Date(calAnyo,calMes,1).getDay()+6)%7, diasMes=new Date(calAnyo,calMes+1,0).getDate();
  const porDia={};
  misCursos.forEach(c=>{ const k=fechaISO(c.fecha); if(!k) return; const d=new Date(k+'T12:00'); if(d.getMonth()===calMes&&d.getFullYear()===calAnyo){ if(!porDia[k])porDia[k]=[]; porDia[k].push(c); } });
  const dias=['Lu','Ma','Mi','Ju','Vi','Sa','Do'];
  let html=`<div class="cal-grid-header">${dias.map(d=>`<div class="cal-day-name">${d}</div>`).join('')}</div><div class="cal-grid-wrap">`;
  for(let i=0;i<offset;i++) html+='<div class="cal-cell vacio"></div>';
  for(let d=1;d<=diasMes;d++) {
    const key=`${calAnyo}-${String(calMes+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const esHoy=hoy.getDate()===d&&hoy.getMonth()===calMes&&hoy.getFullYear()===calAnyo;
    const cs=porDia[key]||[];
    const dots=cs.map(c=>`<div class="cal-dot ${tipoKey(c.curso)}${c.realizado?' realizado':''}">${textoHtml((c.curso||'').substring(0,4))}</div>`).join('');
    html+=`<div class="cal-cell ${cs.length?'':''}${esHoy?' hoy':''}" onclick="mostrarDiaCal('${key}')"><div class="cal-num">${d}</div><div class="cal-dot-wrap">${dots}</div></div>`;
  }
  html+='</div>';
  document.getElementById('calGrid').innerHTML=html;
}

function mostrarDiaCal(key) {
  const cs=misCursos.filter(c=>fechaISO(c.fecha)===key); if(!cs.length) return;
  const fecha=new Date(key+'T12:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'});
  document.getElementById('detalleModal').innerHTML=`
    <div class="modal-handle"></div>
    <div class="modal-title" style="margin-bottom:10px">${fecha}</div>
    ${cs.map(c=>{
      const tk=tipoKey(c.curso); const horas=c.inicio&&c.fin?calcH(c.inicio,c.fin):''; const idx=misCursos.indexOf(c);
      return `<div style="background:var(--bg3);border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;margin-bottom:5px"><span class="tipo-badge tipo-${tk}">${textoHtml(c.curso||'—')}</span>${c.realizado?'<span class="realizado-badge">✓</span>':''}</div>
        <div style="font-size:14px;font-weight:600;color:var(--text);margin-bottom:4px">${textoHtml(c.lugar||'Sin ubicación')}</div>
        <div style="font-size:12px;color:var(--muted)">${c.inicio&&c.fin?`🕐 ${textoHtml(c.inicio)}–${textoHtml(c.fin)}${horas?` · ${horas}h`:''}`:''} ${c.solicitante?`· ${textoHtml(c.solicitante)}`:''}</div>
        <div style="margin-top:8px"><button class="btn-proximo" data-action="caldetalle" data-idx="${idx}">📅 Añadir al calendario</button></div>
      </div>`;
    }).join('')}
    <button class="btn-cancel" style="width:100%;margin-top:4px" onclick="cerrarDetalle()">Cerrar</button>`;
  document.getElementById('detalleOverlay').classList.add('open');
  document.body.style.overflow='hidden';
}

// ── CALENDARIO AÑADIR ─────────────────────────────────────────
function abrirCalModal(idx) {
  const c=misCursos[idx]; if(!c||!c.fecha) return;
  _calCurso=c;
  const horas=c.inicio&&c.fin?calcH(c.inicio,c.fin):'';
  document.getElementById('calInfo').innerHTML=`<strong style="color:var(--text)">${textoHtml(c.curso||'Curso')}: ${textoHtml(c.lugar||'')}</strong><br>${textoHtml(formatFecha(c.fecha))}${c.inicio&&c.fin?` · ${textoHtml(c.inicio)}–${textoHtml(c.fin)}`:''}${horas?` · ${horas}h`:''}`;
  document.getElementById('calOverlay').classList.add('open');
  document.body.style.overflow='hidden';
}

function cerrarCalModal() { document.getElementById('calOverlay').classList.remove('open'); document.body.style.overflow=''; }

function calDates(c) {
  let ymd;
  if(c.fecha.includes('/')) { const p=c.fecha.split('/'); ymd=`${p[2]}${p[1].padStart(2,'0')}${p[0].padStart(2,'0')}`; }
  else ymd=c.fecha.replace(/-/g,'');
  if(c.inicio&&c.fin) return {i:`${ymd}T${c.inicio.replace(':','')}00`,f:`${ymd}T${c.fin.replace(':','')}00`};
  return {i:ymd,f:ymd};
}

function abrirGoogleCalendar() {
  const c=_calCurso; if(!c) return;
  const {i,f}=calDates(c);
  const t=encodeURIComponent(`${c.curso||'Formación'}: ${c.lugar||''}`);
  const d=encodeURIComponent([c.solicitante&&`Solicitante: ${c.solicitante}`,c.obs&&`Notas: ${c.obs}`].filter(Boolean).join('\n'));
  window.open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${t}&dates=${i}/${f}&details=${d}&location=${encodeURIComponent(c.lugar||'')}`, '_blank');
  cerrarCalModal(); mostrarToast('📆 Abriendo Google Calendar…');
}

function descargarICS() {
  const c=_calCurso; if(!c) return;
  const now=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const {i,f}=calDates(c); const allDay=!c.inicio||!c.fin;
  const desc=[c.solicitante&&`Solicitante: ${c.solicitante}`,c.obs&&`Notas: ${c.obs}`].filter(Boolean).join('\\n');
  const ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TES//ES','BEGIN:VEVENT',
    `UID:curso-${c.id}@tes`,`DTSTAMP:${now}`,
    allDay?`DTSTART;VALUE=DATE:${i}`:`DTSTART:${i}`,
    allDay?`DTEND;VALUE=DATE:${f}`:`DTEND:${f}`,
    `SUMMARY:${c.curso||'Formación'}: ${c.lugar||''}`,`DESCRIPTION:${desc}`,`LOCATION:${c.lugar||''}`,
    'END:VEVENT','END:VCALENDAR'].join('\r\n');
  const blob=new Blob([ics],{type:'text/calendar;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url; a.download=`curso_${(c.curso||'').replace(/\s/g,'_')}_${c.fecha.replace(/\//g,'-')}.ics`;
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  cerrarCalModal(); mostrarToast('📁 Archivo .ics descargado');
}

// ── SERVICE WORKER + NOTIFICACIONES ──────────────────────────
let swReg = null;

async function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    swReg = await navigator.serviceWorker.register('/cursos-tes/sw.js', { scope:'/cursos-tes/' });
    console.log('SW registrado:', swReg.scope);
  } catch(e) { console.warn('SW no registrado:', e); }
}

function mostrarBannerNotificaciones() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'default') {
    document.getElementById('notifBanner').style.display = 'block';
  }
}

async function pedirPermisoNotificaciones() {
  if (!('Notification' in window)) { mostrarToast('⚠️ Navegador no compatible','#f0c060'); return; }
  const p = await Notification.requestPermission();
  document.getElementById('notifBanner').style.display = 'none';
  if (p === 'granted') {
    mostrarToast('🔔 Notificaciones activadas');
    // Notif inmediata de confirmación via SW si disponible
    if (swReg) {
      swReg.showNotification('Mis Cursos TES ✓', {
        body: `Hola ${usuarioActual}, recibirás avisos de tus cursos.`,
        icon: 'https://cdn.jsdelivr.net/npm/twemoji@14/2/72x72/1f4cb.png',
        tag: 'bienvenida',
      });
    } else {
      new Notification('Mis Cursos TES ✓', { body:`Hola ${usuarioActual}, recibirás avisos de tus cursos.` });
    }
    programarNotificaciones();
  } else {
    mostrarToast('❌ Notificaciones denegadas','#ff6060');
  }
}

function programarNotificaciones() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const storKey = `notifs_${emailActual}`;
  const enviadas = JSON.parse(localStorage.getItem(storKey) || '{}');
  const ahora = Date.now();

  // Fecha de hoy sin horas — comparación limpia por día
  const hoyPuro = new Date();
  hoyPuro.setHours(0, 0, 0, 0);

  misCursos.filter(c => !c.realizado).forEach(c => {
    const iso = fechaISO(c.fecha); if (!iso) return;

    // Fecha del curso sin horas — evita desfases de zona horaria
    const cursoPuro = new Date(iso + 'T00:00:00');
    cursoPuro.setHours(0, 0, 0, 0);

    // Diferencia exacta en días enteros
    const diff = cursoPuro.getTime() - hoyPuro.getTime();
    const diasFaltan = Math.floor(diff / 864e5);

    const k1   = `${iso}_1d`;
    const k3   = `${iso}_3d`;
    const kAsig = `${iso}_asig`;

    // Notif día anterior (diasFaltan === 1 = mañana)
    if (diasFaltan === 1 && !enviadas[k1]) {
      enviarNotif({
        title: `⏰ Mañana — ${c.curso || 'Formación'}`,
        body:  `${c.lugar || 'Sin lugar'} · ${c.inicio || ''}${c.fin ? '–'+c.fin : ''}`,
        tag: k1, delay: 500,
      });
      enviadas[k1] = ahora;
    }

    // Notif 3 días antes (diasFaltan === 3)
    if (diasFaltan === 3 && !enviadas[k3]) {
      enviarNotif({
        title: `📅 En 3 días — ${c.curso || 'Formación'}`,
        body:  `${formatFecha(c.fecha)} · ${c.lugar || 'Sin lugar'}`,
        tag: k3, delay: 1200,
      });
      enviadas[k3] = ahora;
    }

    // Notif al asignar (primera vez que se ve el curso)
    if (diasFaltan > 0 && !enviadas[kAsig]) {
      enviarNotif({
        title: `📋 Nuevo curso asignado — ${c.curso || 'Formación'}`,
        body:  `${formatFecha(c.fecha)} · ${c.lugar || 'Sin lugar'}`,
        tag: kAsig, delay: 2000,
      });
      enviadas[kAsig] = ahora;
    }
  });

  localStorage.setItem(storKey, JSON.stringify(enviadas));
}

function enviarNotif({ title, body, tag, delay }) {
  if (swReg) {
    // Via Service Worker — funciona aunque la app esté en segundo plano
    navigator.serviceWorker.ready.then(reg => {
      reg.active?.postMessage({ type:'SCHEDULE_NOTIF', title, body, tag, delay });
    });
  } else {
    // Fallback directo (solo funciona con app abierta)
    setTimeout(() => {
      if (Notification.permission === 'granted') {
        new Notification(title, { body, tag,
          icon: 'https://cdn.jsdelivr.net/npm/twemoji@14/2/72x72/1f4cb.png' });
      }
    }, delay || 0);
  }
}

function verificarNotificacionesPendientes() {
  setTimeout(programarNotificaciones, 3000);
}

// ── PWA HINT ──────────────────────────────────────────────────
function mostrarHintPWA() {
  const hint=document.getElementById('installHint');
  const isIOS=/iphone|ipad|ipod/i.test(navigator.userAgent);
  const isAndroid=/android/i.test(navigator.userAgent);
  const isStandalone=window.matchMedia('(display-mode: standalone)').matches||window.navigator.standalone;
  if(!isStandalone) {
    if(isIOS) { hint.style.display='block'; hint.innerHTML='📱 <strong>Añadir a pantalla de inicio:</strong> pulsa <strong>Compartir ↑</strong> → "Añadir a inicio" para usarla como app nativa.'; }
    else if(isAndroid) { hint.style.display='block'; hint.innerHTML='📱 <strong>Instalar como app:</strong> pulsa el menú ⋮ del navegador → "Añadir a pantalla de inicio".'; }
  }
}

// ── EXPORTAR ──────────────────────────────────────────────────
function exportarMisCursos() {
  if(!misCursos.length) { mostrarToast('⚠️ Sin cursos','#f0c060'); return; }
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.json_to_sheet(misCursos.map(c=>({'FECHA':c.fecha,'CURSO':c.curso,'INICIO':c.inicio,'FIN':c.fin,'LUGAR':c.lugar,'SOLICITANTE':c.solicitante,'OBSERVACIONES':c.obs,'REALIZADO':c.realizado?'SÍ':'NO'})));
  ws['!cols']=[{wch:12},{wch:22},{wch:8},{wch:8},{wch:28},{wch:20},{wch:35},{wch:10}];
  XLSX.utils.book_append_sheet(wb,ws,'Mis Cursos');
  XLSX.writeFile(wb,`miscursos_${usuarioActual}_${new Date().toISOString().split('T')[0]}.xlsx`);
  mostrarToast('📤 Excel exportado');
}

// ── TOAST ─────────────────────────────────────────────────────
function mostrarToast(msg,color='#00b880') {
  const t=document.getElementById('toast');
  t.textContent=msg; t.style.background=color;
  t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),2600);
}
// ══════════════════════════════════════════════════════════════
// CHECKLIST
// ══════════════════════════════════════════════════════════════
function renderChecklist(c, idx) {
  const pasos = [
    { key:'docRecogida',  label:'Recoger documentación y material',  icon:'📥' },
    { key:'captura', label:'Enviar captura asistentes', icon:'📷' },
    { key:'factEmitida',  label:'Emitir factura',         icon:'🧾' },
    { key:'docEntregada', label:'Entregar documentación y material', icon:'📤' },
  ];
  const completados = pasos.filter(p => c[p.key]).length;
  const todoOk = completados === pasos.length;
  const items = pasos.map(p => `
    <div class="check-item ${c[p.key]?'done':''}" data-action="check" data-idx="${idx}" data-campo="${p.key}">
      <div class="check-circle">${c[p.key]?'✓':''}</div>
      <div class="check-label">${p.icon} ${p.label}</div>
    </div>`).join('');
  const barras = pasos.map(p => `<div class="progress-step ${c[p.key]?'done':''}"></div>`).join('');
  return `<div class="checklist-wrap">
    ${items}
    <div class="checklist-progress">${barras}</div>
    ${todoOk ? '<div class="checklist-completo">✅ COMPLETO — marcando como realizado…</div>' : ''}
  </div>`;
}

async function toggleCheck(e, idx, campo) {
  e.stopPropagation();
  const c = misCursos[idx]; if (!c) return;

  // Toggle local inmediato
  c[campo] = !c[campo];
  const todoCompleto = c.docRecogida && c.captura && c.docEntregada && c.factEmitida;
  if (todoCompleto) c.realizado = true;

  // Render INMEDIATO — sin esperar al Sheet
  render();
  if (todoCompleto) mostrarToast('✅ ¡Curso completado!');

  // Guardar en Sheet en segundo plano
  try {
    setSyncSyncing('Guardando…');
    await consultar({accion:'marcar',id:c.id,campo,valor:c[campo]});
    setSyncOk(`Actualizado · ${new Date().toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'})}`);
  } catch(err) {
    // Revertir si falla
    c[campo] = !c[campo];
    if (todoCompleto) c.realizado = false;
    render();
    setSyncError('Error al guardar');
    mostrarToast('❌ Error','#ff6060');
  }
}

if (sesion) {
  leerCursos().then(() => {
    mostrarApp(); render(); iniciarAutoSync(); verificarNotificacionesPendientes();
    setSyncOk('Actualizado');
  }).catch(() => mostrarErrorLogin('Sesión caducada o cuenta sin acceso. Vuelve a abrir el enlace de instructores.'));
}
// EVENT DELEGATION — iOS Safari compatible
document.addEventListener('click', function(e) {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  e.stopPropagation();
  const action = el.dataset.action;
  const idx    = parseInt(el.dataset.idx);

  if      (action === 'detalle')    verDetalle(idx);
  else if (action === 'cal')        abrirCalModal(idx);
  else if (action === 'caldetalle') { cerrarDetalle(); abrirCalModal(idx); }
  else if (action === 'check')       { const campo = el.dataset.campo; toggleCheck(e, idx, campo); }
});


function iniciarTemaInstructor() {
  const estilo=document.createElement('style');
  estilo.textContent=`:root[data-tema="claro"] {
  color-scheme:light; --bg:#f4efe4; --bg2:#ffffff; --bg3:#edf0f5; --border:#748195;
  --text:#122239; --muted:#35465c; --accent:#173d70; --success:#165039; --accent2:#503376;
}
[data-tema="claro"] .header {background:#17304e;border-color:#0d2038}
[data-tema="claro"] :is(.header .logo,.header .logo span) {color:white}
[data-tema="claro"] :is(.tab,.header .btn-icono,.header .tema-instructor) {background:#fff;color:#17304e;border-color:#a6b0bd}
[data-tema="claro"] .tab.active {background:#ffd264;color:#17263a;border-color:#ffd264}
[data-tema="claro"] .sync-bar {background:#e5e9f0;color:var(--text);border-color:var(--border)}
[data-tema="claro"] :is(.btn-entrar,.btn-save,.notif-banner-btn,.toast) {background:#173d70;color:white}
[data-tema="claro"] .curso-card {background:white;color:var(--text);border-color:var(--border)}
[data-tema="claro"] :is(.curso-card.realizado,.cal-dot.realizado,.proximo-card::before) {opacity:1}
[data-tema="claro"] :is(.sync-user,.logo span,.login-logo span,.summary-value,.btn-accion,.cal-cell.hoy .cal-num) {color:#173d70}
[data-tema="claro"] :is(.btn-accion,.btn-proximo) {border-color:#62758e;background:#edf2fa;color:#173d70}
[data-tema="claro"] :is(.proximo-card,.notif-banner) {background:#fff1c8;border-color:#8e6820}
[data-tema="claro"] :is(.proximo-fecha,.proximo-card::before,.notif-banner-text) {color:#603900}
[data-tema="claro"] .check-item {background:white;border-color:#748195}
[data-tema="claro"] .check-circle {border-color:#536175}
[data-tema="claro"] .check-item.done {background:#dfefe3;border-color:#497157}
[data-tema="claro"] :is(.check-item.done .check-label,.checklist-completo,.realizado-badge) {color:#165039}
[data-tema="claro"] :is(.check-item.done .check-circle,.progress-step.done,.sync-dot.ok) {background:#165039;border-color:#165039;color:white}
[data-tema="claro"] :is(.tipo-badge.tipo-ppaa,.cal-dot.ppaa) {color:#125338;background:#def0e4}
[data-tema="claro"] :is(.tipo-badge.tipo-desa,.cal-dot.desa) {color:#163d76;background:#deebff}
[data-tema="claro"] :is(.tipo-badge.tipo-svb,.cal-dot.svb) {color:#663800;background:#ffebbb}
[data-tema="claro"] :is(.tipo-badge.tipo-tpc,.cal-dot.tpc,.login-error) {color:#822327;background:#fbe2df}
[data-tema="claro"] :is(.cal-dot.otro,.tipo-badge.tipo-otro) {color:#35465c;background:#e5e9f0}
[data-tema="claro"] :is(.tipo-badge.tipo-amv,.cal-dot.amv,.horas-big,.install-hint,.summary-value[style]) {color:#503376!important}
[data-tema="claro"] .cal-cell.hoy {border:2px solid #173d70}
[data-tema="claro"] .header [title="Cerrar sesión"] {color:#822327!important}
[data-tema="claro"] .email-input:focus {border-color:#173d70;box-shadow:0 0 0 2px #173d70}
[data-tema="claro"] :focus-visible {outline:3px solid #9a5c00;outline-offset:2px}
.tema-instructor {border:1px solid var(--border);border-radius:8px;color:var(--text);background:var(--bg2);padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}
.login-screen .tema-instructor {position:absolute;top:calc(16px + env(safe-area-inset-top,0px));right:16px}`;
  document.head.appendChild(estilo);
  const botones=[];
  function aplicar(tema) {
    document.documentElement.dataset.tema=tema;
    for (const boton of botones) {
      boton.textContent=tema==='claro'?'☾ Oscuro':'☀ Claro';
      boton.setAttribute('aria-label',tema==='claro'?'Cambiar a vista oscura':'Cambiar a vista clara');
    }
    try { localStorage.setItem('tema_instructor',tema); } catch {}
  }
  for (const destino of [document.querySelector('.login-screen'),document.querySelector('.header-top > div:last-child')]) {
    const boton=document.createElement('button');
    boton.type='button'; boton.className='tema-instructor';
    boton.onclick=()=>aplicar(document.documentElement.dataset.tema==='claro'?'oscuro':'claro');
    destino.prepend(boton); botones.push(boton);
  }
  let tema='claro';
  try { if(localStorage.getItem('tema_instructor')==='oscuro') tema='oscuro'; } catch {}
  aplicar(tema);
  if(sesion) google.script.url.getLocation(loc=>{
    if(['claro','oscuro'].includes(loc.hash)) aplicar(loc.hash);
  });
}
iniciarTemaInstructor();
