export type UserRole = 'client' | 'receptionist' | 'mechanic' | 'admin';

export type ServiceType = 
  | 'cambio_aceite' | 'frenos' | 'suspension' | 'llantas' 
  | 'alineacion' | 'balanceo' | 'electronica' | 'consulta_general';

export type VehicleType = 'sedan' | 'suv' | 'pickup';

export interface Elevator {
  id: string;
  name: string;
  status: 'disponible' | 'ocupado' | 'bloqueado';
  blockReason?: string;
}

export interface Mechanic {
  id: string;
  name: string;
}

export type AppointmentStatus = 
  | 'reservado' | 'en_espera' | 'en_taller' | 'esperando_repuesto' | 'finalizado' | 'cancelado';

export type PartStatus = 'none' | 'requested' | 'ordered_external' | 'delivered';

export interface Appointment {
  id: string;
  ticketCode: string;  
  date: string;
  hour: number; // Ya no se usa visualmente, pero se queda para compatibilidad
  ticketNumber: number;
  
  clientName: string;
  clientPhone: string;
  plate: string;
  brand: string;
  model: string;
  vehicleType: VehicleType;
  
  services: ServiceType[];
  status: AppointmentStatus;
  depositPaid: number;
  
  assignedMechanicId?: string;
  assignedElevatorId?: string;
  
  partRequested?: string; 
  partStatus: PartStatus; 
  partsCost: number;
  laborCost: number;
  taxIva: number;
  totalAmount: number;
  
  isNotified: boolean;
  
  cancellationReason?: string;
  timestamp: number;
}

export interface SystemConfig {
  workingDays: number[];
  openHour: number;
  closeHour: number;
  maxAppointmentsPerHour: number;
  taxRate: number;
  reservationFee: number;
  enabledServices: ServiceType[]; 
}

export interface DomainEvent {
  id: string;
  action: string;
  description: string;
  timestamp: number;
}

export interface RoomState {
  config: SystemConfig;
  elevators: Record<string, Elevator>;
  mechanics: Record<string, Mechanic>;
  receptionists: Record<string, { id: string; name: string }>; 
  appointments: Record<string, Appointment>;
  history: DomainEvent[]; 
  version: number;
}

export type Command = 
  | { type: 'CREATE_APPOINTMENT'; payload: Omit<Appointment, 'status' | 'ticketNumber' | 'partStatus' | 'partsCost' | 'laborCost' | 'taxIva' | 'totalAmount' | 'isNotified' | 'timestamp'> & { timestamp: number } }
  | { type: 'CHECK_IN_CLIENT'; payload: { appointmentId: string; timestamp: number } }
  | { type: 'CANCEL_APPOINTMENT'; payload: { appointmentId: string; reason: string; timestamp: number } }
  | { type: 'ASSIGN_ELEVATOR'; payload: { appointmentId: string; elevatorId: string; mechanicId: string; timestamp: number } }
  | { type: 'BLOCK_ELEVATOR'; payload: { elevatorId: string; reason: string; timestamp: number } }
  | { type: 'UNBLOCK_ELEVATOR'; payload: { elevatorId: string; timestamp: number } }
  | { type: 'REQUEST_PART'; payload: { appointmentId: string; partName: string; timestamp: number } } 
  | { type: 'ORDER_PART_EXTERNAL'; payload: { appointmentId: string; timestamp: number } } 
  | { type: 'DELIVER_PART'; payload: { appointmentId: string; cost: number; timestamp: number } } 
  | { type: 'FINISH_WORK'; payload: { appointmentId: string; laborCost: number; timestamp: number } }
  | { type: 'NOTIFY_CLIENT'; payload: { appointmentId: string; timestamp: number } }
  | { type: 'ADD_MECHANIC'; payload: { name: string; timestamp: number } }
  | { type: 'ADD_ELEVATOR'; payload: { name: string; timestamp: number } }
  | { type: 'ADD_RECEPTIONIST'; payload: { name: string; timestamp: number } }
  | { type: 'TOGGLE_SERVICE'; payload: { service: ServiceType; timestamp: number } };