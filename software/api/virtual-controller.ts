import { createServer, type Server } from 'node:http';
import type { Controller } from './controller';
import type { DebugJsonMessage } from './types';
import {
  VirtualEnvironment,
  type Sensor,
  type Actuator,
  type Fault,
} from './virtual-environment';
import { panel } from './virtual-panel';

export class VirtualController implements Controller {
  readonly environment = new VirtualEnvironment();
  private timer?: ReturnType<typeof setInterval>;
  private server?: Server;
  private output?: (messages: DebugJsonMessage[]) => void;
  private serial?: (line: string) => void;
  constructor(private readonly port = 3101) {}
  private emit(
    type: DebugJsonMessage['type'],
    data: DebugJsonMessage['data'],
    msg?: string
  ) {
    const message: DebugJsonMessage = {
      type,
      t: 'virtual',
      timestamp: this.environment.seconds * 1000,
      data,
      ...(msg ? { msg } : {}),
    };
    this.output?.([message]);
    this.serial?.(JSON.stringify(message));
  }
  private publish() {
    const e = this.environment;
    const data = {
      ...e.actuators,
      flow: e.flow,
      floatLow: e.floatLow,
      trayHigh: e.trayHigh,
      ...(!e.faults.sensorOffline ? e.sensors : {}),
    };
    this.emit('telemetry', data);
    if (e.faults.sensorOffline)
      this.emit('warn', undefined, 'Virtual environmental sensors offline');
  }
  async start(
    onMessages: (messages: DebugJsonMessage[]) => void,
    onSerial?: (s: string) => void
  ) {
    if (this.server) throw new Error('Virtual controller already started');
    this.output = onMessages;
    this.serial = onSerial;
    this.server = createServer(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      const reply = (code: number, value: unknown) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(value));
      };
      try {
        if (
          req.headers.host !== `127.0.0.1:${this.port}` &&
          req.headers.host !== `localhost:${this.port}`
        ) {
          reply(403, { error: 'Local host only' });
          return;
        }
        if (req.method === 'GET' && req.url === '/') {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(panel);
          return;
        }
        if (req.method === 'GET' && req.url === '/state') {
          reply(200, this.environment.snapshot());
          return;
        }
        if (req.method !== 'POST' || req.url !== '/control') {
          reply(404, { error: 'Not found' });
          return;
        }
        if (
          req.headers.origin !== `http://${req.headers.host}` ||
          req.headers['content-type'] !== 'application/json'
        ) {
          reply(403, { error: 'Same-origin JSON requests only' });
          return;
        }
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) {
            reply(413, { error: 'Too large' });
            return;
          }
        }
        const { kind, key, value } = JSON.parse(body);
        const e = this.environment;
        if (kind === 'sensor') e.setSensor(key as Sensor, value);
        else if (
          kind === 'actuator' &&
          Object.hasOwn(e.actuators, key) &&
          typeof value === 'boolean'
        )
          e.actuators[key as Actuator] = value;
        else if (
          kind === 'fault' &&
          Object.hasOwn(e.faults, key) &&
          typeof value === 'boolean'
        )
          e.faults[key as Fault] = value;
        else if (kind === 'speed' && [1, 10, 60].includes(value))
          e.speed = value;
        else if (kind === 'pause' && typeof value === 'boolean')
          e.paused = value;
        else if (kind === 'step' && e.paused) e.step();
        else if (kind === 'reset') e.reset();
        else throw new Error('Invalid control');
        this.publish();
        reply(200, e.snapshot());
      } catch (error) {
        reply(400, {
          error: error instanceof Error ? error.message : 'Invalid request',
        });
      }
    });
    try {
      await new Promise<void>((resolve, reject) => {
        this.server!.once('error', reject);
        this.server!.listen(this.port, '0.0.0.0', resolve);
      });
    } catch (err) {
      this.server = undefined;
      this.output = undefined;
      this.serial = undefined;
      throw err;
    }
    this.timer = setInterval(() => {
      if (!this.environment.paused) {
        for (let i = 0; i < this.environment.speed; i++)
          this.environment.step();
        this.publish();
      }
    }, 1000);
    this.publish();
  }
  write(instructions: DebugJsonMessage) {
    const data = instructions.data;
    if (!data || typeof data !== 'object' || Array.isArray(data))
      throw new Error('Expected instruction object');
    if (instructions.type === 'command' && data.rebuild) {
      this.emit('tree', [
        Object.fromEntries(
          Object.keys(this.environment.actuators).map((key, i) => [key, [i]])
        ),
      ]);
      return;
    }
    if (instructions.type !== 'command' && instructions.type !== 'config')
      throw new Error('Unsupported virtual instruction type');
    // MVP named commands only. Never guess hardware FQAs or firmware opcodes.
    const keys = Object.keys(data);
    if (
      !keys.length ||
      keys.some(
        (k) =>
          k !== 'list' &&
          (!Object.hasOwn(this.environment.actuators, k) ||
            typeof data[k] !== 'boolean')
      )
    )
      throw new Error('Unsupported virtual instruction: ' + keys.join(', '));
    for (const key of keys)
      if (key !== 'list')
        this.environment.actuators[key as Actuator] = data[key] as boolean;
    if (data.list) this.emit('config', { ...this.environment.actuators });
    // Publish on the next tick, not synchronously into the linker's write callback.
  }
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const server = this.server;
    this.server = undefined;
    this.output = undefined;
    this.serial = undefined;
    if (server)
      await new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      );
  }
}
