const assert = require('node:assert/strict');
const {VirtualEnvironment} = require(process.argv[2]);
const e = new VirtualEnvironment();
assert.equal(e.flow,0); e.actuators.pump=true; e.actuators.solenoid=true; assert.equal(e.flow,1.2);
const before=e.sensors.reservoir; for(let i=0;i<60;i++)e.step(); assert.ok(Math.abs(e.sensors.reservoir-(before-1.2))<1e-8); assert.ok(e.sensors.tray>1);
e.faults.blockedFlow=true; assert.equal(e.flow,0); e.faults.blockedFlow=false; e.faults.pumpFailure=true; assert.equal(e.flow,0);
e.setSensor('reservoir',1);assert.equal(e.floatLow,true);e.faults.stuckFloat=true;assert.equal(e.floatLow,false);
e.actuators.returnPump=true;const tray=e.sensors.tray; e.step();assert.ok(e.sensors.tray<tray);
assert.throws(()=>e.setSensor('ph',15)); e.reset();assert.equal(e.seconds,0);assert.equal(e.actuators.pump,false);assert.equal(e.sensors.reservoir,20); console.log('Environment smoke tests passed');
