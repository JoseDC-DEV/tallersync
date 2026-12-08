# TallerSync PRO ⚙️

Sistema de gestión visual y colaboración en tiempo real para talleres automotrices (SaaS). Permite a los clientes agendar turnos, a los recepcionistas gestionar la llegada de vehículos y a los mecánicos administrar los elevadores y repuestos en tiempo real.

## 🏗️ Arquitectura y Tecnologías
Este proyecto fue construido bajo la arquitectura **FCIS (Functional Core, Imperative Shell)**:
*   **Functional Core (`src/core/`)**: Lógica de negocio 100% pura e inmutable (TypeScript).
*   **Reactive Pipeline (`src/reactive/`)**: Manejo de flujos de datos con **RxJS** (`Subject`, `BehaviorSubject`, `scan`).
*   **Imperative Shell (`src/server/` y `public/`)**: Servidor Express con **WebSockets** (`ws`) para tiempo real, y cliente Vanilla JS/HTML/CSS.

## 🚀 Instalación y Ejecución
1. Clonar el repositorio: `git clone https://github.com/JoseDC-DEV/tallersync.git`
2. Instalar dependencias: `npm install`
3. Ejecutar pruebas unitarias: `npm run test`
4. Iniciar el servidor local: `npm run dev`
5. Abrir en el navegador: `http://localhost:3000`

## 🔐 Credenciales de Prueba (Contraseña: 1234)
*   **Admin:** `admin`
*   **Recepcionista:** `recep`
*   **Mecánico:** `mecanico`

## 📝 Nota sobre el Control de Versiones (Commits)
*Debido a que el desarrollo se realizó íntegramente en un entorno local (Mac) aplicando pruebas constantes en el Núcleo Funcional (TDD), los cambios se consolidaron y subieron al repositorio en bloques lógicos una vez estabilizada la arquitectura. Los commits reflejan la evolución del proyecto: desde la inicialización y configuración de ESM, hasta la implementación del Core, reglas de negocio y la interfaz gráfica.*

## 🤖 Declaración de Uso de IA
Se utilizaron herramientas de IA (ChatGPT) como asistente de pair-programming para:
1. Aprender la sintaxis estricta de TypeScript (ESM) y RxJS.
2. Depurar errores de configuración (`tsconfig.json`).
La lógica de negocio del taller, la arquitectura FCIS, la implementación de reglas matemáticas de facturación y las pruebas unitarias fueron diseñadas y comprendidas al 100% por el desarrollador.
