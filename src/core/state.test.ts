// src/core/state.test.ts
import test from 'node:test';
import assert from 'node:assert';
import { createInitialState, applyCommand } from './state.js';
import type { Bay, Command } from './types.js';

/**
 * Configuración base para las pruebas.
 * Simula un taller con tres bahías específicas.
 */
const testBays: Bay[] = [
  { id: 'recepcion', name: 'Recepción' },
  { id: 'elevador1', name: 'Elevador 1' },
  { id: 'llantas', name: 'Área de Llantas' }
];

/**
 * PRUEBA 1: Validar la creación correcta de un vehículo.
 * Asegura que los datos se guarden, la versión incremente y la placa se normalice.
 */
test('Debe registrar un vehículo correctamente en el sistema', () => {
  // Arrange (Preparar): Creamos el estado inicial vacío
  const state = createInitialState('TALLER-01', testBays);
  
  const command: Command = {
    type: 'CREATE_CARD',
    payload: {
      id: 'auto-1',
      plate: 'abc-123', // Placa en minúsculas a propósito
      brand: 'Toyota',
      model: 'Corolla',
      vehicleType: 'sedan',
      year: 2020,
      mileage: 50000,
      color: 'Blanco',
      clientName: 'Juan Perez',
      clientPhone: '0999999999',
      reportedIssue: 'Ruido en frenos',
      initialBayId: 'recepcion',
      timestamp: 1000
    }
  };

  // Act (Actuar): Aplicamos el comando
  const result = applyCommand(state, command, 'Jose');
  
  // Assert (Afirmar): Verificamos que todo sea correcto
  assert.strictEqual(result.ok, true);
  if (result.ok) {
    // Verificamos la regla de normalización (la placa debe ser mayúscula)
    assert.strictEqual(result.value.cards['auto-1']!.plate, 'ABC-123');
    // Verificamos que la versión del estado incrementó
    assert.strictEqual(result.value.version, 1);
    // Verificamos que el historial se haya creado
    assert.strictEqual(result.value.history.length, 1);
  }
});

/**
 * PRUEBA 2: Validar la regla de negocio del taller.
 * Si un cliente compra "llantas", el sistema DEBE asignar "alineacion" y "balanceo" automáticamente.
 */
test('REGLA DE NEGOCIO: Agregar servicio de llantas debe incluir alineación y balanceo', () => {
  const state = createInitialState('TALLER-01', testBays);
  
  // Creamos el carro primero
  const createCmd: Command = {
    type: 'CREATE_CARD',
    payload: { 
      id: 'auto-2', plate: 'XYZ-789', brand: 'Honda', model: 'Civic', 
      vehicleType: 'suv', year: 2018, mileage: 80000, color: 'Rojo', clientName: 'Ana', 
      clientPhone: '123', reportedIssue: 'Ninguna', initialBayId: 'llantas', timestamp: 2000 
    }
  };
  const stateWithCar = applyCommand(state, createCmd, 'Jose');
  
  if (stateWithCar.ok) {
    // Ahora aplicamos el comando de agregar el servicio de llantas
    const serviceCmd: Command = {
      type: 'ADD_SERVICE',
      payload: { id: 'auto-2', service: 'llantas', timestamp: 3000 }
    };
    
    const result = applyCommand(stateWithCar.value, serviceCmd, 'Jose');
    assert.strictEqual(result.ok, true);
    
    if (result.ok) {
      const services = result.value.cards['auto-2']!.services;
      // Verificamos que la regla de negocio se haya ejecutado
      assert.strictEqual(services.includes('llantas'), true, 'Debe tener llantas');
      assert.strictEqual(services.includes('alineacion'), true, 'Debe incluir alineación gratis');
      assert.strictEqual(services.includes('balanceo'), true, 'Debe incluir balanceo gratis');
    }
  }
});