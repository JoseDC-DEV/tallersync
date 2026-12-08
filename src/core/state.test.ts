import test from 'node:test';
import assert from 'node:assert';
import { createInitialState, applyCommand } from './state.js';
import type { Command } from './types.js';

const createBaseAppointment = (id: string, hour: number): Command => ({
  type: 'CREATE_APPOINTMENT',
  payload: {
    id,
    ticketCode: `TKT-${id}`,
    date: '2026-12-10',
    hour,
    clientName: 'Juan',
    clientPhone: '099999',
    plate: 'ABC-123',
    brand: 'Toyota',
    model: 'Corolla',
    vehicleType: 'sedan',
    services: ['cambio_aceite'],
    depositPaid: 5,
    timestamp: 1000
  }
});

test('Debe guardar el historial al crear una cita', () => {
  let state = createInitialState();
  const res = applyCommand(state, createBaseAppointment('a1', 8));
  if (!res.ok) throw new Error();
  
  assert.strictEqual(res.value.history.length, 1);
  assert.strictEqual(res.value.history[0].action, 'RESERVA_CREADA');
});

test('Flujo de repuestos: solicitar, pedir externo y entregar', () => {
  let state = createInitialState();
  
  // 1. Cita y Check-in
  let res = applyCommand(state, createBaseAppointment('c1', 9));
  if (!res.ok) throw new Error();
  res = applyCommand(res.value, { type: 'CHECK_IN_CLIENT', payload: { appointmentId: 'c1', timestamp: 1 } });
  if (!res.ok) throw new Error();
  res = applyCommand(res.value, { type: 'ASSIGN_ELEVATOR', payload: { appointmentId: 'c1', elevatorId: 'elev-1', mechanicId: 'mech-1', timestamp: 1 } });
  if (!res.ok) throw new Error();
  state = res.value;

  // 2. Mecánico solicita repuesto
  const reqPart = applyCommand(state, { type: 'REQUEST_PART', payload: { appointmentId: 'c1', partName: 'Pastillas', timestamp: 2 } });
  if (!reqPart.ok) throw new Error();
  assert.strictEqual(reqPart.value.appointments['c1'].partStatus, 'requested');
  
  // 3. Recepcionista pide a otra ciudad
  const orderExt = applyCommand(reqPart.value, { type: 'ORDER_PART_EXTERNAL', payload: { appointmentId: 'c1', timestamp: 3 } });
  if (!orderExt.ok) throw new Error();
  assert.strictEqual(orderExt.value.appointments['c1'].partStatus, 'ordered_external');

  // 4. Recepcionista entrega el repuesto
  const deliver = applyCommand(orderExt.value, { type: 'DELIVER_PART', payload: { appointmentId: 'c1', cost: 30, timestamp: 4 } });
  if (!deliver.ok) throw new Error();
  assert.strictEqual(deliver.value.appointments['c1'].status, 'en_taller');
  assert.strictEqual(deliver.value.appointments['c1'].partsCost, 30);
  assert.strictEqual(deliver.value.history.length, 6); // 5 eventos en total
});