import express from 'express';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import type { RoomState } from '../core/types.js';
import { eventBus, stateStream$ } from '../reactive/pipeline.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

app.use(express.static(path.join(__dirname, '../../public')));

const wss = new WebSocketServer({ server });

wss.on('connection', (ws: WebSocket) => {
  ws.send(JSON.stringify({ type: 'WELCOME', message: 'Conectado a TallerSync' }));

  const subscription = stateStream$.subscribe((newState: RoomState) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'STATE_UPDATE', state: newState }));
    }
  });

  ws.on('message', (data: string) => {
    try {
      const parsedData = JSON.parse(data.toString());
      if (parsedData.type === 'COMMAND') {
        eventBus.next({
          type: 'COMMAND',
          command: parsedData.command,
          username: parsedData.username || 'Anonimo'
        });
      }
    } catch (error) {
      console.error('Error procesando mensaje WS:', error);
    }
  });

  ws.on('close', () => {
    subscription.unsubscribe();
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`🚀 TallerSync activo en http://localhost:${PORT}`);
});