// src/core/types.ts

export interface Bay {
  id: string;
  name: string;
}

export type ServiceType = 'mantenimiento' | 'frenos' | 'suspension' | 'llantas' | 'alineacion' | 'balanceo' | 'electronica';

// 1. La tarjeta ahora es una Orden de Trabajo completa
export interface VehicleCard {
  id: string;           
  plate: string;        
  brand: string;        // Marca (Toyota, Chevrolet...)
  model: string;        
  year: number;         // Año del auto
  mileage: number;      // Kilometraje
  color: string;
  
  clientName: string;   // Nombre del dueño
  clientPhone: string;  // Teléfono para avisar
  
  reportedIssue: string; // Falla reportada por el cliente
  assignedMechanic: string; // Mecánico a cargo
  
  bayId: string;        
  services: ServiceType[]; 
  status: 'normal' | 'esperando_repuesto_local' | 'esperando_repuesto_externo'; 
  
  createdAt: number;    // Cuándo ingresó
  updatedAt: number;    
  version: number;      
}

export interface RoomState {
  roomCode: string;
  bays: Record<string, Bay>; 
  cards: Record<string, VehicleCard>; 
  version: number;                    
  history: DomainEvent[];             
}

// 2. Actualizamos los comandos para que al crear un carro pida esta info
export type Command = 
  | { type: 'CREATE_CARD'; payload: { 
      id: string; 
      plate: string; 
      brand: string;
      model: string; 
      year: number;
      mileage: number;
      color: string;
      clientName: string;
      clientPhone: string;
      reportedIssue: string;
      initialBayId: string; 
      timestamp: number; 
    } 
  }
  | { type: 'MOVE_CARD'; payload: { id: string; targetBayId: string; timestamp: number } }
  | { type: 'ADD_SERVICE'; payload: { id: string; service: ServiceType; timestamp: number } }
  | { type: 'ASSIGN_MECHANIC'; payload: { id: string; mechanic: string; timestamp: number } }
  | { type: 'UPDATE_PART_STATUS'; payload: { id: string; status: VehicleCard['status']; timestamp: number } }
  | { type: 'DELETE_CARD'; payload: { id: string; timestamp: number } };

export interface DomainEvent {
  action: string;
  cardId: string;
  user: string;
  timestamp: number;
}