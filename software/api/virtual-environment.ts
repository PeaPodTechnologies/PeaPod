export type Actuator = 'pump' | 'solenoid' | 'returnPump' | 'fan' | 'light';
export type Fault = 'blockedFlow' | 'pumpFailure' | 'sensorOffline' | 'stuckFloat';
export type Sensor = 'temperature' | 'humidity' | 'reservoir' | 'tray' | 'ph' | 'ec';
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const initial = () => ({ temperature: 24, humidity: 60, reservoir: 20, tray: 0, ph: 6, ec: 1.5 });
export class VirtualEnvironment {
  sensors = initial();
  actuators: Record<Actuator, boolean> = { pump: false, solenoid: false, returnPump: false, fan: false, light: false };
  faults: Record<Fault, boolean> = { blockedFlow: false, pumpFailure: false, sensorOffline: false, stuckFloat: false };
  seconds = 0;
  speed = 1;
  paused = false;
  get flow() { return this.actuators.pump && this.actuators.solenoid && !this.faults.blockedFlow && !this.faults.pumpFailure && this.sensors.reservoir > 0 && this.sensors.tray < 5 ? 1.2 : 0; }
  get floatLow() { return !this.faults.stuckFloat && this.sensors.reservoir <= 2; }
  get trayHigh() { return this.sensors.tray >= 4; }
  step(dt = 1) {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 1) throw new Error('Step must be >0 and <=1 second');
    const s = this.sensors;
    const delivered = Math.min(this.flow * dt / 60, s.reservoir, 5 - s.tray);
    s.reservoir -= delivered; s.tray += delivered;
    const returned = this.actuators.returnPump ? Math.min(1.8 * dt / 60, s.tray, 25 - s.reservoir) : 0;
    s.tray -= returned; s.reservoir += returned;
    const evaporation = Math.min(s.tray, (this.actuators.fan ? 0.0001 : 0.00002) * dt);
    s.tray -= evaporation;
    const targetTemp = 23 + (this.actuators.light ? 5 : 0) - (this.actuators.fan ? 2 : 0);
    const targetHumidity = clamp(50 + (delivered > 0 ? 30 : 0) + s.tray * 3 - (this.actuators.fan ? 12 : 0), 20, 100);
    s.temperature += (targetTemp - s.temperature) * dt / 180;
    s.humidity += (targetHumidity - s.humidity) * dt / 90;
    this.seconds += dt;
  }
  setSensor(key: Sensor, value: number) {
    const limits: Record<Sensor, [number,number]> = { temperature: [-10,60], humidity:[0,100], reservoir:[0,25], tray:[0,5], ph:[0,14], ec:[0,10] };
    if (!Object.hasOwn(limits,key) || !Number.isFinite(value)) throw new Error('Invalid sensor/value');
    const [min,max] = limits[key]; if (value < min || value > max) throw new Error('Sensor out of range');
    this.sensors[key] = value;
  }
  reset() { Object.assign(this, new VirtualEnvironment()); }
  snapshot() { return { sensors: {...this.sensors}, actuators: {...this.actuators}, faults: {...this.faults}, seconds: this.seconds, speed: this.speed, paused: this.paused, flow: this.flow, floatLow: this.floatLow, trayHigh: this.trayHigh }; }
}
