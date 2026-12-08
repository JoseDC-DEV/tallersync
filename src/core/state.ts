// src/core/state.ts
import type { RoomState, Command, Appointment, DomainEvent } from './types.js';

function logEvent(state: RoomState, action: string, description: string, timestamp: number): DomainEvent[] {
  return [...state.history, { id: crypto.randomUUID(), action, description, timestamp }];
}

export function createInitialState(): RoomState {
  return {
    config: {
      workingDays: [1, 2, 3, 4, 5],
      openHour: 8,
      closeHour: 17,
      maxAppointmentsPerHour: 6, // Límite de capacidad (3 elevadores + 3 en cola)
      taxRate: 0.15,
      reservationFee: 5,
      enabledServices: ['consulta_general', 'cambio_aceite', 'frenos', 'llantas', 'alineacion', 'balanceo', 'suspension']
    },
    elevators: {
      'elev-1': { id: 'elev-1', name: 'Elevador 1', status: 'disponible' },
      'elev-2': { id: 'elev-2', name: 'Elevador 2', status: 'disponible' },
      'elev-3': { id: 'elev-3', name: 'Elevador 3', status: 'disponible' }
    },
    mechanics: {
      'mech-1': { id: 'mech-1', name: 'Mecánico 1' },
      'mech-2': { id: 'mech-2', name: 'Mecánico 2' }
    },
    receptionists: { 'recp-1': { id: 'recp-1', name: 'Recepcionista 1' } },
    appointments: {},
    history: [],
    version: 0
  };
}

export function applyCommand(
  state: RoomState, 
  command: Command
): { ok: true; value: RoomState } | { ok: false; error: string } {
  
  const newVersion = state.version + 1;

  switch (command.type) {
    case 'CREATE_APPOINTMENT': {
      const p = command.payload;
      
      const plateExists = Object.values(state.appointments).some(
        a => a.plate === p.plate && a.date === p.date && a.status !== 'cancelado'
      );
      if (plateExists) return { ok: false, error: 'Este vehículo ya tiene una cita para este día.' };

      // Cuenta todos los autos activos para ese día (en cola, en taller, esperando repuesto)
      const activeAppts = Object.values(state.appointments).filter(
        a => a.date === p.date && ['reservado', 'en_espera', 'en_taller', 'esperando_repuesto'].includes(a.status)
      );
      
      if (activeAppts.length >= state.config.maxAppointmentsPerHour) {
        return { ok: false, error: 'El taller está lleno para este día.' };
      }

      const newAppointment: Appointment = {
        ...p,
        ticketNumber: activeAppts.length + 1, // Turno asignado por orden de llegada
        status: 'reservado',
        partStatus: 'none',
        partsCost: 0, laborCost: 0, taxIva: 0, totalAmount: 0,
        isNotified: false
      };

      return {
        ok: true,
        value: {
          ...state,
          version: newVersion,
          appointments: { ...state.appointments, [p.id]: newAppointment },
          history: logEvent(state, 'RESERVA_CREADA', `Cliente ${p.clientName} agendó vehículo ${p.plate}`, p.timestamp)
        }
      };
    }

    case 'CHECK_IN_CLIENT': {
      const { appointmentId, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      if (!appt || appt.status !== 'reservado') return { ok: false, error: 'Cita no válida.' };
      return { ok: true, value: { ...state, version: newVersion, appointments: { ...state.appointments, [appointmentId]: { ...appt, status: 'en_espera' } }, history: logEvent(state, 'CHECK_IN', `Recepción aceptó el auto ${appt.plate}`, timestamp) } };
    }

    case 'NOTIFY_CLIENT': {
      const { appointmentId, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      return { ok: true, value: { ...state, version: newVersion, appointments: { ...state.appointments, [appointmentId]: { ...appt, isNotified: true } }, history: logEvent(state, 'CLIENTE_NOTIFICADO', `Se avisó a ${appt.clientName} que se acerque`, timestamp) } };
    }

    case 'ASSIGN_ELEVATOR': {
      const { appointmentId, elevatorId, mechanicId, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      const elev = state.elevators[elevatorId];
      if (!appt || appt.status !== 'en_espera' || !elev || elev.status !== 'disponible') return { ok: false, error: 'No válido.' };
      return { ok: true, value: { ...state, version: newVersion, appointments: { ...state.appointments, [appointmentId]: { ...appt, status: 'en_taller', assignedElevatorId: elevatorId, assignedMechanicId: mechanicId } }, elevators: { ...state.elevators, [elevatorId]: { ...elev, status: 'ocupado' } }, history: logEvent(state, 'ASIGNACION', `Mecánico subió ${appt.plate} a ${elev.name}`, timestamp) } };
    }

    case 'BLOCK_ELEVATOR': {
      const { elevatorId, reason, timestamp } = command.payload;
      const elev = state.elevators[elevatorId];
      return { ok: true, value: { ...state, version: newVersion, elevators: { ...state.elevators, [elevatorId]: { ...elev, status: 'bloqueado', blockReason: reason } }, history: logEvent(state, 'ELEVADOR_BLOQUEADO', `${elev.name} bloqueado. Motivo: ${reason}`, timestamp) } };
    }

    case 'UNBLOCK_ELEVATOR': {
      const { elevatorId, timestamp } = command.payload;
      return { ok: true, value: { ...state, version: newVersion, elevators: { ...state.elevators, [elevatorId]: { ...state.elevators[elevatorId], status: 'disponible', blockReason: undefined } }, history: logEvent(state, 'ELEVADOR_LIBERADO', `${state.elevators[elevatorId].name} desbloqueado`, timestamp) } };
    }

    case 'REQUEST_PART': {
      const { appointmentId, partName, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      return { ok: true, value: { ...state, version: newVersion, appointments: { ...state.appointments, [appointmentId]: { ...appt, status: 'esperando_repuesto', partStatus: 'requested', partRequested: partName } }, history: logEvent(state, 'REPUESTO_SOLICITADO', `Mecánico solicitó: ${partName} para ${appt.plate}`, timestamp) } };
    }

    case 'ORDER_PART_EXTERNAL': {
      const { appointmentId, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      return { ok: true, value: { ...state, version: newVersion, appointments: { ...state.appointments, [appointmentId]: { ...appt, partStatus: 'ordered_external' } }, history: logEvent(state, 'PEDIDO_EXTERNO', `Recepción pidió a otra ciudad: ${appt.partRequested}`, timestamp) } };
    }

    case 'DELIVER_PART': {
      const { appointmentId, cost, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      return { ok: true, value: { ...state, version: newVersion, appointments: { ...state.appointments, [appointmentId]: { ...appt, status: 'en_taller', partStatus: 'delivered', partRequested: undefined, partsCost: appt.partsCost + cost } }, history: logEvent(state, 'REPUESTO_ENTREGADO', `Repuesto instalado en ${appt.plate}. Costo: $${cost}`, timestamp) } };
    }

    case 'FINISH_WORK': {
      const { appointmentId, laborCost, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      
      // Cálculo: (Mano de obra + Repuestos) + IVA - Reserva
      const subtotal = appt.partsCost + laborCost;
      const taxIva = subtotal * state.config.taxRate;
      const totalAmount = (subtotal + taxIva) - appt.depositPaid;

      return { 
        ok: true, 
        value: { 
          ...state, 
          version: newVersion, 
          appointments: { ...state.appointments, [appointmentId]: { ...appt, status: 'finalizado', laborCost, taxIva, totalAmount } }, 
          elevators: { ...state.elevators, [appt.assignedElevatorId!]: { ...state.elevators[appt.assignedElevatorId!], status: 'disponible' } }, 
          history: logEvent(state, 'TRABAJO_FINALIZADO', `Auto ${appt.plate} listo. Total Neto: $${totalAmount.toFixed(2)}`, timestamp) 
        } 
      };
    }

    case 'CANCEL_APPOINTMENT': {
      const { appointmentId, reason, timestamp } = command.payload;
      const appt = state.appointments[appointmentId];
      let newElevators = state.elevators;
      if (appt.assignedElevatorId) {
        newElevators = { ...state.elevators, [appt.assignedElevatorId]: { ...state.elevators[appt.assignedElevatorId], status: 'disponible' } };
      }
      return { ok: true, value: { ...state, version: newVersion, appointments: { ...state.appointments, [appointmentId]: { ...appt, status: 'cancelado', cancellationReason: reason } }, elevators: newElevators, history: logEvent(state, 'CITA_CANCELADA', `Cita de ${appt.plate} cancelada. Motivo: ${reason}`, timestamp) } };
    }

    case 'ADD_MECHANIC': {
      const { name, timestamp } = command.payload;
      const newId = `mech-${crypto.randomUUID().substring(0, 4)}`;
      return { ok: true, value: { ...state, version: newVersion, mechanics: { ...state.mechanics, [newId]: { id: newId, name } }, history: logEvent(state, 'MECANICO_AGREGADO', `Admin agregó a: ${name}`, timestamp) } };
    }

    case 'ADD_ELEVATOR': {
      const { name, timestamp } = command.payload;
      const newId = `elev-${crypto.randomUUID().substring(0, 4)}`;
      return { ok: true, value: { ...state, version: newVersion, elevators: { ...state.elevators, [newId]: { id: newId, name, status: 'disponible' } }, history: logEvent(state, 'ELEVADOR_AGREGADO', `Admin agregó: ${name}`, timestamp) } };
    }

    case 'ADD_RECEPTIONIST': {
      const { name, timestamp } = command.payload;
      const newId = `recp-${crypto.randomUUID().substring(0, 4)}`;
      return { ok: true, value: { ...state, version: newVersion, receptionists: { ...state.receptionists, [newId]: { id: newId, name } }, history: logEvent(state, 'PERSONAL_AGREGADO', `Admin agregó a: ${name}`, timestamp) } };
    }

    case 'TOGGLE_SERVICE': {
      const { service, timestamp } = command.payload;
      const current = state.config.enabledServices;
      const newServices = current.includes(service) ? current.filter(s => s !== service) : [...current, service];
      return { ok: true, value: { ...state, version: newVersion, config: { ...state.config, enabledServices: newServices }, history: logEvent(state, 'SERVICIO_CAMBIADO', `Admin cambió disponibilidad de: ${service}`, timestamp) } };
    }

    default:
      return { ok: false, error: 'Comando no implementado.' };
  }
}