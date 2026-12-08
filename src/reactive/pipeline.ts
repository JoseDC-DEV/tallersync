import { Subject, BehaviorSubject, Observable } from 'rxjs';
import { filter, map, scan } from 'rxjs/operators';
import type { RoomState, Command } from '../core/types.js';
import { applyCommand, createInitialState } from '../core/state.js';

export interface IncomingEvent {
  type: 'COMMAND';
  command: Command;
  username: string;
}

export const eventBus = new Subject<IncomingEvent>();

// Como createInitialState() ya no recibe parámetros, lo llamamos directo
const initialState = createInitialState();
const stateSubject = new BehaviorSubject<RoomState>(initialState);

eventBus.pipe(
  filter((event) => event.type === 'COMMAND'),
  map((event) => event),
  scan((currentState: RoomState, event: IncomingEvent): RoomState => {
    // Como applyCommand ya no recibe el username, lo adaptamos
    const result = applyCommand(currentState, event.command);
    if (result.ok) return result.value;
    
    console.warn(`[Core Validation Rejected]: ${result.error}`);
    return currentState;
  }, initialState)
).subscribe((newState) => {
  stateSubject.next(newState);
});

export const stateStream$: Observable<RoomState> = stateSubject.asObservable();