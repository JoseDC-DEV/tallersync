let socket;
let currentState = null;
let currentRole = null;
let currentTrackedTicket = null;

// --- SISTEMA DE VISTAS ---
window.switchView = (viewId) => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(viewId).classList.add('active');
  if (viewId === 'view-client-reserve') {
    const dateInput = document.getElementById('c-date');
    if (!dateInput.value) dateInput.value = new Date().toISOString().split('T')[0];
    updateClientServices();
    checkAvailability();
  }
};

window.openLogin = () => document.getElementById('login-modal').classList.remove('hidden');
window.closeLogin = () => document.getElementById('login-modal').classList.add('hidden');

window.login = () => {
  const user = document.getElementById('login-user').value.trim().toLowerCase();
  const pass = document.getElementById('login-pass').value;
  const role = document.getElementById('login-role').value;

  if (pass !== '1234') return alert('Contraseña incorrecta. Usa: 1234');
  if (role === 'admin' && user !== 'admin') return alert('Usuario incorrecto para Administrador. Usa: admin');
  if (role === 'receptionist' && !user.includes('recep')) return alert('Usuario incorrecto para Recepción. Usa: recep');
  if (role === 'mechanic' && !user.includes('mecanico')) return alert('Usuario incorrecto para Mecánico. Usa: mecanico');

  currentRole = role;
  closeLogin();
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(`view-${role}`).classList.add('active');
  if (currentState) renderUI();
};

window.logout = () => {
  currentRole = null;
  currentTrackedTicket = null;
  switchView('view-landing');
};

// --- CONEXIÓN WEBSOCKET ---
function connectWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  socket = new WebSocket(`${protocol}//${window.location.host}`);
  
  socket.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.type === 'STATE_UPDATE') {
      currentState = data.state;
      if (currentRole) renderUI();
      if (document.getElementById('view-client-track').classList.contains('active') && currentTrackedTicket) {
        renderTrackedVehicle(currentTrackedTicket);
      }
      if (document.getElementById('view-client-reserve').classList.contains('active')) {
        checkAvailability();
      }
      if (window.pendingReservation && currentState.appointments[window.pendingReservation.id]) {
        confirmReservationSuccess(window.pendingReservation);
      }
    }
  };
  socket.onclose = () => setTimeout(connectWebSocket, 3000);
}

function sendCommand(type, payload) {
  if (!socket || socket.readyState !== WebSocket.OPEN) return;
  socket.send(JSON.stringify({ type: 'COMMAND', username: currentRole, command: { type, payload: { ...payload, timestamp: Date.now() } } }));
}

// --- LÓGICA DEL CLIENTE ---
window.checkAvailability = () => {
  if (!currentState) return;
  const date = document.getElementById('c-date').value;
  const msgContainer = document.getElementById('availability-message');
  const submitBtn = document.getElementById('btn-submit-reserve');

  const todayStr = new Date().toISOString().split('T')[0];
  const currentHour = new Date().getHours();

  // 1. Control de hora estricto: Si es hoy y pasaron las 3:00 PM (15:00), bloquear
  if (date === todayStr && currentHour >= 15) {
    msgContainer.style.background = 'rgba(239, 68, 68, 0.2)';
    msgContainer.style.color = 'var(--danger)';
    msgContainer.innerHTML = '🔴 Ya es muy tarde (pasadas las 3:00 PM).<br>El taller no alcanzará a atenderte hoy. Por favor, selecciona una fecha futura.';
    submitBtn.disabled = true;
    submitBtn.style.opacity = '0.5';
    return;
  }

  // 2. Contamos autos activos
  const activeAppts = Object.values(currentState.appointments).filter(
    a => a.date === date && ['reservado', 'en_espera', 'en_taller', 'esperando_repuesto'].includes(a.status)
  );

  const totalActive = activeAppts.length;
  const nextTurn = totalActive + 1;

  // 3. Mensajes dinámicos según capacidad
  if (totalActive >= 6) {
    msgContainer.style.background = 'rgba(239, 68, 68, 0.2)';
    msgContainer.style.color = 'var(--danger)';
    msgContainer.innerHTML = '🔴 Taller lleno para esta fecha.<br>Te sugerimos seleccionar otro día en el calendario.';
    submitBtn.disabled = true;
    submitBtn.style.opacity = '0.5';
  } 
  else if (totalActive >= 3 && totalActive < 6) {
    msgContainer.style.background = 'rgba(245, 158, 11, 0.2)';
    msgContainer.style.color = 'var(--warning)';
    msgContainer.innerHTML = `🟡 Hay ${totalActive} turnos reservados.<br>Al confirmar, entrarás en <strong>Espera con el Turno #${nextTurn}</strong>.<br>A partir del Turno 4, serás notificado por WhatsApp cuando un elevador se desocupe para que te acerques al taller.`;
    submitBtn.disabled = false;
    submitBtn.style.opacity = '1';
  } 
  else {
    msgContainer.style.background = 'rgba(16, 185, 129, 0.2)';
    msgContainer.style.color = 'var(--success)';
    msgContainer.innerHTML = `🟢 ¡Hay espacio disponible!<br>Al confirmar, obtendrás el <strong>Turno #${nextTurn}</strong>.`;
    submitBtn.disabled = false;
    submitBtn.style.opacity = '1';
  }
};

window.submitAppointment = () => {
  const date = document.getElementById('c-date').value;
  const submitBtn = document.getElementById('btn-submit-reserve');
  
  submitBtn.disabled = true;
  submitBtn.textContent = 'Procesando...';

  const payload = {
    id: crypto.randomUUID(),
    ticketCode: `${Math.floor(Math.random() * 900) + 100}`, 
    date,
    hour: 8,
    clientName: document.getElementById('c-name').value,
    clientPhone: document.getElementById('c-phone').value,
    plate: document.getElementById('c-plate').value.toUpperCase(),
    brand: 'Generico', 
    model: document.getElementById('c-model').value,
    vehicleType: 'sedan',
    services: [document.getElementById('c-service').value],
    depositPaid: 5
  };

  window.pendingReservation = payload;
  sendCommand('CREATE_APPOINTMENT', payload);

  setTimeout(() => {
    if (window.pendingReservation && !currentState.appointments[window.pendingReservation.id]) {
      alert('Error: Este vehículo ya tiene una cita para este día, o el taller se llenó.');
      window.pendingReservation = null;
      submitBtn.disabled = false;
      submitBtn.textContent = 'Confirmar y Pagar $5';
      checkAvailability();
    }
  }, 2000);
};

function confirmReservationSuccess(payload) {
  alert(`¡Reserva Exitosa!\n\nTu ticket es: ${payload.ticketCode}\n\nSe ha cobrado $5 como GARANTÍA DE RESERVA.\nEste valor será descontado automáticamente del total de tu factura al finalizar el trabajo.\n\nGuárdalo para consultar el estado de tu vehículo.`);
  window.pendingReservation = null;
  document.getElementById('btn-submit-reserve').textContent = 'Confirmar y Pagar $5';
  switchView('view-landing');
}

window.trackVehicle = () => {
  const code = document.getElementById('track-ticket').value.trim();
  currentTrackedTicket = code;
  renderTrackedVehicle(code);
};

function renderTrackedVehicle(code) {
  if (!currentState) return;
  const appt = Object.values(currentState.appointments).find(a => a.ticketCode === code);
  const resultDiv = document.getElementById('track-result');
  
  if (!appt) {
    resultDiv.classList.remove('hidden');
    resultDiv.innerHTML = '<p style="color: var(--danger); text-align: center;">Ticket no encontrado.</p>';
    return;
  }

  let statusLabel = "En Reparación";
  let extraMessage = "";
  let s1 = '', s2 = '', s3 = '', s4 = '';

  if (appt.status === 'reservado') { s1 = 'active'; }
  else if (appt.status === 'en_espera') { s1 = 'done'; s2 = 'active'; statusLabel = "Turno Reservado"; }
  else if (appt.status === 'en_taller') { s1 = 'done'; s2 = 'done'; s3 = 'active'; }
  else if (appt.status === 'esperando_repuesto') { s1 = 'done'; s2 = 'done'; s3 = 'active'; statusLabel = "Esperando Repuesto"; }
  else if (appt.status === 'finalizado') { s1 = 'done'; s2 = 'done'; s3 = 'done'; s4 = 'active'; statusLabel = "Listo para Entrega"; }
  else if (appt.status === 'cancelado') { s1 = 'done'; extraMessage = `❌ Cita Cancelada: ${appt.cancellationReason}`; }

  if (appt.isNotified && appt.status !== 'finalizado') {
    extraMessage = "🔔 ¡EL TALLER TE HA NOTIFICADO! Por favor, acércate a entregar tu vehículo.";
  } else if (appt.isNotified && appt.status === 'finalizado') {
    extraMessage = "🔔 ¡TU VEHÍCULO ESTÁ LISTO! Por favor, pasa a retirarlo.";
  } else if (appt.status === 'esperando_repuesto') {
    extraMessage = appt.partStatus === 'ordered_external' ? "⚠️ Repuesto pedido a otra ciudad. En tránsito." : "⚠️ Buscando repuesto en bodega local.";
  }

  resultDiv.classList.remove('hidden');
  resultDiv.className = 'card-form';
  resultDiv.innerHTML = `
    <h2 style="text-align: center; color: white; font-size: 3rem;">${appt.plate}</h2>
    <p style="text-align: center; margin-bottom: 1rem;">${appt.brand} ${appt.model} | Ticket: <strong>${appt.ticketCode}</strong></p>
    
    <div class="timeline">
      <div class="timeline-step ${s1}"><div class="timeline-dot"></div><p>Reservado</p></div>
      <div class="timeline-step ${s2}"><div class="timeline-dot"></div><p>En Espera</p></div>
      <div class="timeline-step ${s3}"><div class="timeline-dot"></div><p>${statusLabel}</p></div>
      <div class="timeline-step ${s4}"><div class="timeline-dot"></div><p>Listo</p></div>
    </div>
    ${extraMessage ? `<p style="color: var(--warning); text-align:center; margin-top:1rem; font-weight:bold;">${extraMessage}</p>` : ''}
  `;
}

// --- RENDERIZADO INTERNO ---
function renderUI() {
  if (currentRole === 'receptionist') renderReceptionist();
  if (currentRole === 'mechanic') renderMechanic();
  if (currentRole === 'admin') renderAdmin();
}

// --- VISTA RECEPCIONISTA ---
function renderReceptionist() {
  const appts = Object.values(currentState.appointments).filter(a => a.status === 'reservado');
  document.getElementById('recep-appointments').innerHTML = appts.map(a => `
    <div class="card">
      <h4>${a.plate} (Ticket: ${a.ticketCode})</h4>
      <p>Cliente: ${a.clientName}</p>
      <button class="btn-action btn-success" onclick="doAction('CHECK_IN_CLIENT', { appointmentId: '${a.id}' })">Check-In</button>
      <button class="btn-action btn-danger" onclick="cancelAppointment('${a.id}')">Cancelar (Inasistencia)</button>
    </div>
  `).join('') || '<p>No hay citas pendientes.</p>';

  const parts = Object.values(currentState.appointments).filter(a => a.status === 'esperando_repuesto');
  document.getElementById('recep-parts').innerHTML = parts.map(a => `
    <div class="card" style="border-left-color: var(--warning);">
      <h4>${a.plate} pide repuesto</h4>
      <p>Repuesto: <strong>${a.partRequested}</strong></p>
      <p style="font-size:0.8rem; color:#aaa;">Estado: ${a.partStatus === 'ordered_external' ? 'Pedido a otra ciudad' : 'En bodega local'}</p>
      ${a.partStatus !== 'ordered_external' ? `<button class="btn-action btn-warning" onclick="doAction('ORDER_PART_EXTERNAL', { appointmentId: '${a.id}' })">Pedir a Bodega Externa</button>` : ''}
      <button class="btn-action btn-success" onclick="deliverPart('${a.id}')">Entregar Repuesto</button>
    </div>
  `).join('') || '<p>Sin solicitudes de repuestos.</p>';

  document.getElementById('recep-elevators').innerHTML = Object.values(currentState.elevators).map(e => `
    <div class="card">
      <h4>${e.name}</h4>
      <p>Estado: <span style="color:${e.status === 'disponible' ? 'var(--success)' : 'var(--danger)'}">${e.status.toUpperCase()}</span></p>
      ${e.blockReason ? `<p>Motivo: ${e.blockReason}</p>` : ''}
      ${e.status === 'bloqueado' ? `<button class="btn-action btn-success" onclick="doAction('UNBLOCK_ELEVATOR', { elevatorId: '${e.id}' })">Desbloquear</button>` : ''}
    </div>
  `).join('');
}

window.cancelAppointment = (appointmentId) => {
  const reason = prompt('Motivo de la cancelación:', 'Inasistencia');
  if (reason) doAction('CANCEL_APPOINTMENT', { appointmentId, reason });
};

window.deliverPart = (appointmentId) => {
  const cost = prompt('Ingrese el costo del repuesto ($):', '20');
  if (cost) doAction('DELIVER_PART', { appointmentId, cost: parseFloat(cost) });
};

// --- VISTA MECÁNICO ---
function renderMechanic() {
  const appts = Object.values(currentState.appointments);
  const boardContainer = document.getElementById('mechanic-board');
  
  let boardHTML = `
    <div class="column">
      <h3>Turnos Reservados (En Espera)</h3>
      <div class="cards-container">
        ${appts.filter(a => a.status === 'en_espera').map(a => `
          <div class="card">
            <h4>${a.plate} (Ticket: ${a.ticketCode})</h4>
            ${!a.isNotified ? `<button class="btn-action btn-warning" onclick="notifyClient('${a.id}')">Notificar Cliente</button>` : '<p style="color:var(--success); font-size:0.8rem;">Cliente Notificado</p>'}
            <button class="btn-action" onclick="assignElevator('${a.id}')">Subir a Elevador</button>
          </div>
        `).join('') || '<p>No hay autos esperando.</p>'}
      </div>
    </div>
  `;

  Object.values(currentState.elevators).forEach(elev => {
    let content = '';
    if (elev.status === 'bloqueado') {
      const appt = appts.find(a => a.assignedElevatorId === elev.id && a.status !== 'finalizado');
      content = `
        <div class="card" style="border-left-color: var(--danger); background: rgba(239, 68, 68, 0.1);">
          <p style="color: var(--danger); font-weight: bold; margin-bottom: 0.5rem;">🚫 BLOQUEADO</p>
          <p>Motivo: ${elev.blockReason}</p>
          ${appt ? `<p style="margin-top:0.5rem; font-size:1rem; color:white;">Vehículo: ${appt.plate}</p>` : ''}
          <button class="btn-action btn-success" onclick="doAction('UNBLOCK_ELEVATOR', { elevatorId: '${elev.id}' })">Desbloquear</button>
        </div>
      `;
    } else {
      const appt = appts.find(a => a.assignedElevatorId === elev.id && a.status !== 'finalizado');
      if (!appt) { 
        content = '<p style="color: var(--success)">Disponible</p>'; 
      } else {
        content = `
          <div class="card" style="border-left-color: ${appt.status === 'esperando_repuesto' ? 'var(--warning)' : 'var(--danger)'}">
            <h4>${appt.plate}</h4>
            <p>${appt.status === 'esperando_repuesto' ? 'Esperando: ' + appt.partRequested : 'En reparación'}</p>
            ${appt.status === 'en_taller' ? `
              <button class="btn-action btn-warning" onclick="requestPart('${appt.id}')">Solicitar Repuesto</button>
              <button class="btn-action" onclick="blockElevator('${elev.id}')">Bloquear Elevador</button>
              <button class="btn-action btn-success" onclick="finishWork('${appt.id}')">Finalizar Reparación</button>
            ` : ''}
          </div>
        `;
      }
    }
    boardHTML += `<div class="column"><h3>${elev.name}</h3><div class="cards-container">${content}</div></div>`;
  });

  boardContainer.innerHTML = boardHTML;
}

window.notifyClient = (appointmentId) => doAction('NOTIFY_CLIENT', { appointmentId });

window.assignElevator = (appointmentId) => {
  const free = Object.values(currentState.elevators).find(e => e.status === 'disponible');
  if (!free) return alert('No hay elevadores disponibles.');
  doAction('ASSIGN_ELEVATOR', { appointmentId, elevatorId: free.id, mechanicId: 'mech-1' });
};

window.requestPart = (appointmentId) => {
  const part = prompt('Nombre del repuesto solicitado:');
  if (part) doAction('REQUEST_PART', { appointmentId, partName: part });
};

window.blockElevator = (elevatorId) => {
  const reason = prompt('Motivo del bloqueo del elevador:');
  if (reason) doAction('BLOCK_ELEVATOR', { elevatorId, reason });
};

window.finishWork = (appointmentId) => {
  const labor = prompt('Costo de Mano de Obra ($):', '50');
  if (labor !== null) doAction('FINISH_WORK', { appointmentId, laborCost: parseFloat(labor) });
};

// --- VISTA ADMIN ---
function renderAdmin() {
  const appts = Object.values(currentState.appointments);
  
  const adminControls = document.getElementById('admin-controls');
  if(adminControls) {
      adminControls.innerHTML = `
        <button class="btn-primary" onclick="addResource('RECEPTIONIST')" style="margin-right: 10px;">+ Recepcionista</button>
        <button class="btn-primary" onclick="addResource('MECHANIC')" style="margin-right: 10px;">+ Mecánico</button>
        <button class="btn-primary" onclick="addResource('ELEVATOR')">+ Elevador</button>
      `;
  }
  
  const finished = appts.filter(a => a.status === 'finalizado');
  const cancelled = appts.filter(a => a.status === 'cancelado');

  // NUEVO CÁLCULO CONTABLE: Cobros de trabajos finalizados + Garantías de los que no llegaron
  const finishedIncome = finished.reduce((sum, a) => sum + a.laborCost + a.partsCost + a.taxIva, 0);
  const cancelledIncome = cancelled.reduce((sum, a) => sum + a.depositPaid, 0);
  const totalIncome = finishedIncome + cancelledIncome;

  document.getElementById('admin-income').textContent = `$${totalIncome.toFixed(2)}`;
  
  const inShop = appts.filter(a => ['en_espera', 'en_taller', 'esperando_repuesto'].includes(a.status));
  document.getElementById('admin-cars').textContent = inShop.length;

  document.getElementById('admin-cancel').textContent = cancelled.length;

  const history = [...currentState.history].reverse();
  document.getElementById('admin-live-board').innerHTML = history.map(event => {
    const date = new Date(event.timestamp).toLocaleTimeString();
    return `
      <div class="card" style="padding: 0.8rem; border-left-color: var(--primary);">
        <p style="font-size: 0.75rem; color: var(--text-muted);">${date} - <strong>${event.action}</strong></p>
        <p style="color: white; font-size: 0.9rem;">${event.description}</p>
      </div>
    `;
  }).join('') || '<p>No hay eventos registrados.</p>';

  document.getElementById('admin-history').innerHTML = finished.map(a => `
    <div class="card" style="border-left-color: var(--success);">
      <h4>${a.plate} - ${a.clientName}</h4>
      <p>Total Neto: <strong>$${a.totalAmount.toFixed(2)}</strong></p>
      <button class="btn-action" onclick="showInvoice('${a.id}')">Ver Factura</button>
    </div>
  `).join('') || '<p>Sin trabajos finalizados.</p>';

  const allServices = ['consulta_general', 'cambio_aceite', 'frenos', 'llantas', 'alineacion', 'balanceo', 'suspension', 'electronica'];
  document.getElementById('admin-services').innerHTML = allServices.map(s => {
    const isEnabled = currentState.config.enabledServices.includes(s);
    return `
      <div class="card" style="display:flex; justify-content:space-between; align-items:center;">
        <span>${s.replace('_', ' ').toUpperCase()}</span>
        <button class="btn-action ${isEnabled ? 'btn-success' : 'btn-danger'}" style="width:auto; margin:0;" onclick="doAction('TOGGLE_SERVICE', { service: '${s}' })">${isEnabled ? 'ON' : 'OFF'}</button>
      </div>
    `;
  }).join('');
}

window.showInvoice = (appointmentId) => {
  const appt = currentState.appointments[appointmentId];
  if (!appt) return;
  const subtotal = appt.partsCost + appt.laborCost;
  const totalRecaudado = subtotal + appt.taxIva; 
  
  document.getElementById('invoice-content').innerHTML = `
    <div style="background: #1e2235; padding: 1rem; border-radius: 8px;">
      <p><strong>Vehículo:</strong> ${appt.plate} (${appt.brand} ${appt.model})</p>
      <hr style="border-color: #3f3f4e; margin: 0.5rem 0;">
      <p style="display:flex; justify-content:space-between;"><span>Mano de Obra:</span> <span>$${appt.laborCost.toFixed(2)}</span></p>
      <p style="display:flex; justify-content:space-between;"><span>Repuestos:</span> <span>$${appt.partsCost.toFixed(2)}</span></p>
      <p style="display:flex; justify-content:space-between;"><span>Subtotal:</span> <span>$${subtotal.toFixed(2)}</span></p>
      <p style="display:flex; justify-content:space-between;"><span>IVA (15%):</span> <span>$${appt.taxIva.toFixed(2)}</span></p>
      <hr style="border-color: #3f3f4e; margin: 0.5rem 0;">
      
      <p style="display:flex; justify-content:space-between; color: var(--text-muted);"><span>(-) Pagado en Reserva:</span> <span>$${appt.depositPaid.toFixed(2)}</span></p>
      <p style="display:flex; justify-content:space-between; color: var(--primary); font-weight: bold;"><span>Saldo Pagado al Retirar:</span> <span>$${appt.totalAmount.toFixed(2)}</span></p>
      
      <hr style="border-color: #3f3f4e; margin: 0.5rem 0;">
      <p style="display:flex; justify-content:space-between; font-size: 1.1rem; font-weight: bold; color: var(--success);">
        <span>Total Ingresado al Taller:</span> 
        <span>$${totalRecaudado.toFixed(2)}</span>
      </p>
    </div>
  `;
  document.getElementById('invoice-modal').classList.remove('hidden');
};

function doAction(type, payload) {
  sendCommand(type, payload);
}

window.addResource = (type) => {
  const name = prompt(`Nombre del nuevo ${type.toLowerCase()}:`);
  if (!name) return;
  if (type === 'MECHANIC') doAction('ADD_MECHANIC', { name });
  if (type === 'ELEVATOR') doAction('ADD_ELEVATOR', { name });
  if (type === 'RECEPTIONIST') doAction('ADD_RECEPTIONIST', { name });
};

function updateClientServices() {
  const select = document.getElementById('c-service');
  if (!select || !currentState) return;
  select.innerHTML = '';
  currentState.config.enabledServices.forEach(service => {
    const opt = document.createElement('option');
    opt.value = service;
    opt.textContent = service.replace('_', ' ').toUpperCase();
    select.appendChild(opt);
  });
}

connectWebSocket();