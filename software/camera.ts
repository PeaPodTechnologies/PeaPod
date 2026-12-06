import { select } from '@inquirer/prompts';
import { listCameraDevices, cameraCapture } from './api/utils';
import ui from './api/ui';

function restoreTerminal() {
  try {
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(false);
    }
    process.stdin.pause();
  } catch {}
}

function exitCleanly(code = 0) {
  restoreTerminal();
  process.exit(code);
}

process.on('SIGINT', () => {
  console.log('\nCaught Ctrl-C');
  exitCleanly(0);
});

process.on('SIGTERM', () => {
  console.log('\nCaught SIGTERM');
  exitCleanly(0);
});

let done = false;
while (!done) {

  const cameras = await listCameraDevices();

  const camera = await select({
    message: 'Select Camera Device:',
    choices: cameras.map((c, i) => ({ name: `${i}: ${c.device} (${c.name})`, value: c.device })).concat([{ name: 'Exit', value: 'exit' }]),
  });

  restoreTerminal();
  
  if (camera === 'exit') {
    done = true;
    continue;
  }

  ui.start('Capturing image...');

  cameraCapture(camera).then(path => {
    ui.succeed(`Image captured: ${path}`);
  }).catch((err) => {
    ui.err(`Failed to capture image: ${err}`);
  });

}

exitCleanly(0);