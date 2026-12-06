// src/core/state.ts
import type { RoomState, Command, VehicleCard, Bay } from './types.js';

/**
 * Crea el estado inicial de una nueva sala de taller.
 * Configura las bahías físicas y prepara el historial vacío.
 * 
 * @param roomCode - El código único de la sala (ej. "TALLER-01").
 * @param initialBays - Array con las bahías configuradas para este taller.
 * @returns El estado inicial inmutable de la sala.
 */
export function createInitialState(roomCode: string, initialBays: Bay[]): RoomState {
  const baysRecord: Record<string, Bay> = {};
  
  // Convertimos el array en un diccionario (Record) para búsquedas O(1)
  for (const bay of initialBays) {
    baysRecord[bay.id] = bay;
  }

  return {
    roomCode,
    bays: baysRecord,
    cards: {},
    version: 0,
    history: []
  };
}

/**
 * Función pura principal del dominio. Recibe el estado actual y un comando,
 * valida la operación y devuelve un NUEVO estado (inmutabilidad) o un error explícito.
 * 
 * @param state - El estado actual de la sala.
 * @param command - La acción solicitada por el usuario.
 * @param username - El usuario que ejecuta la acción (para el historial).
 * @returns Un objeto discriminado indicando éxito (con el nuevo estado) o fracaso (con el error).
 */
export function applyCommand(
  state: RoomState, 
  command: Command, 
  username: string
): { ok: true; value: RoomState } | { ok: false; error: string } {
  
  const newVersion = state.version + 1;

  switch (command.type) {
    case 'CREATE_CARD': {
      const p = command.payload;
      
      // Validaciones de dominio
      if (state.cards[p.id]) {
        return { ok: false, error: 'El vehículo ya está registrado en el sistema' };
      }
      if (!state.bays[p.initialBayId]) {
        return { ok: false, error: 'La bahía inicial especificada no existe' };
      }

      const newCard: VehicleCard = { 
        id: p.id, 
        plate: p.plate.toUpperCase(), // Normalizamos la placa a mayúsculas
        brand: p.brand,
        model: p.model,
        vehicleType: p.vehicleType,
        year: p.year,
        mileage: p.mileage,
        color: p.color,
        clientName: p.clientName,
        clientPhone: p.clientPhone,
        reportedIssue: p.reportedIssue,
        assignedMechanic: 'Sin asignar',
        bayId: p.initialBayId, 
        services: [],
        status: 'normal',
        createdAt: p.timestamp,
        updatedAt: p.timestamp, 
        version: newVersion 
      };

      return {
        ok: true,
        value: {
          ...state,
          version: newVersion,
          cards: { ...state.cards, [p.id]: newCard },
          history: [...state.history, { action: 'CREATE', cardId: p.id, user: username, timestamp: p.timestamp }]
        }
      };
    }

    case 'MOVE_CARD': {
      const { id, targetBayId, timestamp } = command.payload;
      const card = state.cards[id];
      
      // Validaciones de existencia
      if (!card) return { ok: false, error: 'Vehículo no encontrado' };
      if (!state.bays[targetBayId]) return { ok: false, error: 'La bahía de destino no existe' };

      const updatedCard = { ...card, bayId: targetBayId, updatedAt: timestamp, version: newVersion };
      
      return {
        ok: true,
        value: {
          ...state,
          version: newVersion,
          cards: { ...state.cards, [id]: updatedCard },
          history: [...state.history, { action: 'MOVE', cardId: id, user: username, timestamp }]
        }
      };
    }

    case 'ADD_SERVICE': {
      const { id, service, timestamp } = command.payload;
      const card = state.cards[id];
      
      if (!card) return { ok: false, error: 'Vehículo no encontrado' };

      // -----------------------------------------------------------------
      // REGLA DE NEGOCIO (Core Domain Logic):
      // Si un cliente compra "llantas", el sistema le asigna automáticamente
      // "alineacion" y "balanceo" sin costo extra, según las políticas del taller.
      // -----------------------------------------------------------------
      let newServices = [...card.services];
      
      if (!newServices.includes(service)) {
        newServices.push(service);
      }

      if (service === 'llantas') {
        if (!newServices.includes('alineacion')) newServices.push('alineacion');
        if (!newServices.includes('balanceo')) newServices.push('balanceo');
      }

      const updatedCard = { ...card, services: newServices, updatedAt: timestamp, version: newVersion };
      
      return {
        ok: true,
        value: {
          ...state,
          version: newVersion,
          cards: { ...state.cards, [id]: updatedCard },
          history: [...state.history, { action: 'ADD_SERVICE', cardId: id, user: username, timestamp }]
        }
      };
    }

    case 'UPDATE_PART_STATUS': {
      const { id, status, timestamp } = command.payload;
      const card = state.cards[id];
      
      if (!card) return { ok: false, error: 'Vehículo no encontrado' };

      const updatedCard = { ...card, status, updatedAt: timestamp, version: newVersion };
      
      return {
        ok: true,
        value: {
          ...state,
          version: newVersion,
          cards: { ...state.cards, [id]: updatedCard },
          history: [...state.history, { action: 'UPDATE_STATUS', cardId: id, user: username, timestamp }]
        }
      };
    }

    case 'ASSIGN_MECHANIC': {
      const { id, mechanic, timestamp } = command.payload;
      const card = state.cards[id];
      
      if (!card) return { ok: false, error: 'Vehículo no encontrado' };

      const updatedCard = { ...card, assignedMechanic: mechanic, updatedAt: timestamp, version: newVersion };
      
      return {
        ok: true,
        value: {
          ...state,
          version: newVersion,
          cards: { ...state.cards, [id]: updatedCard },
          history: [...state.history, { action: 'ASSIGN', cardId: id, user: username, timestamp }]
        }
      };
    }

    case 'DELETE_CARD': {
      const { id, timestamp } = command.payload;
      if (!state.cards[id]) return { ok: false, error: 'Vehículo no encontrado' };

      const newCards = { ...state.cards };
      delete newCards[id];

      return {
        ok: true,
        value: {
          ...state,
          version: newVersion,
          cards: newCards,
          history: [...state.history, { action: 'DELETE', cardId: id, user: username, timestamp }]
        }
      };
    }
    
    default:
      // TypeScript nos ayuda aquí: si agregamos un comando nuevo y olvidamos programarlo, 
      // esta línea marcará un error de compilación.
      return { ok: false, error: 'Comando no soportado por el dominio' };
  }
}