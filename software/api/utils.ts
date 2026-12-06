import { spawn } from 'child_process';
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { hostname } from 'os';
import { lookup } from 'dns';

const PATHSTEM_MICROCONTROLLER = './microcontroller/';

/**
 * Compiles the microcontroller software, and flashes the binary to the chip.
 */
export function updateMicrocontroller(): Promise<void> {
  return new Promise<void>((res, rej) => {
    execute(`${process.env.HOME}/.platformio/penv/bin/platformio run -d ${PATHSTEM_MICROCONTROLLER} -t upload`)
      .then(log1 => {
        if (log1) writeFileSync('logs/updateMicrocontroller.log', log1);
        res();
      })
      .catch(err => {
        if (!existsSync('logs/')) {
          mkdirSync('logs/', { recursive: true });
        }
        writeFileSync('logs/updateMicrocontroller.log', err);
        rej(
          new Error(
            'Failed to update the microcontroller software. See logs/updateMicrocontroller.log'
          )
        );
      });
  });
}

/**
 * General purpose command execution and logging. No `sudo` support.
 */
export function execute(command: string, successCodes: number[] = [0]): Promise<string> {
  return new Promise<string>((res, rej) => {
    const args = command.split(' ');
    const eprocess = spawn(args[0], args.slice(1));
    let log = '> ' + command + '\n';
    eprocess.stdout?.on('data', out => {
      log += out;
    });
    eprocess.stderr?.on('data', out => {
      log += out;
    });
    eprocess.on('error', error => {
      log += error.message;
      rej(log);
      eprocess.kill();
    });
    eprocess.on('close', code => {
      if (code) {
        log += '> Process exited with code ' + code;
        if (successCodes.includes(code)) {
          res(log);
        } else {
          rej(log);
        }
        return;
      }
      // If no options, no codes, OR non-failure:
      res(log);
    });
  });
}

const dateFormat = (d: Date) => (`${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}_${d.getHours()}-${d.getMinutes()}-${d.getSeconds()}`);

export const listCameraDevices = async (): Promise<{ name: string; device: string }[]> => {
  return new Promise((res) => {
    execute('v4l2-ctl --list-devices')
      .then(output => {
        const devices: { name: string; device: string }[] = [];
        let currentName = '';
        const lines = output.split('\n');
        for (let i = 0; i < lines.length; i++) {
          if (lines[i].includes(':')) {
            currentName = lines[i].split(':')[0];
          }
          if (lines[i].startsWith('\t')) {
            devices.push({ name: currentName, device: lines[i].trim() });
          }
          // if (lines[i].endsWith(':')) {
          //   if (i + 1 < lines.length && lines[i + 1].startsWith('\t')) {
          //     devices.push({ name: lines[i].slice(0, -1), device: lines[i + 1].trim() });
          //   }
          // }
        }
        res(devices);
      })
      .catch(err => {
        res([]);
        const datestring = dateFormat(new Date());
        if (!existsSync('./logs/')) {
          mkdirSync('./logs/', { recursive: true });
        }
        writeFileSync(`logs/listCameraDevices_${datestring}.log`, err);
      });
  });
};

type CameraCaptureOptions = {
  width?: number;
  height?: number;
};

const PATHSTEM_IMAGES = 'capture';
// const CAMERATIMEOUT = 3000;

// Returns a path to the JPEG image.
export function cameraCapture(device: string, options?: CameraCaptureOptions): Promise<string> {
  return new Promise<string>((res, rej) => {
    const datestring = dateFormat(new Date());
    const p = `./images/${PATHSTEM_IMAGES}-${datestring}`;
    if (!existsSync('./images/')) {
      mkdirSync('./images/', { recursive: true });
    }

    execute(`ffmpeg -hide_banner -loglevel warning -nostdin -y -f v4l2 -input_format mjpeg -video_size ${options?.width ?? 1920}x${options?.height ?? 1080} -framerate 30 -i ${device} -frames:v 1 -q:v 2 ${p}.jpg`)
      .then(() => {
        res(`${p}.jpg`);
      }).catch(err => {
        if (!existsSync('./logs/')) {
          mkdirSync('./logs/', { recursive: true });
        }
        writeFileSync(`logs/cameraCapture_${datestring}.log`, err);
        rej(new Error(err));
      });
  });
}

// Helper: IPv4 Address Lookup (Fallback to 'localhost')
export const ipv4Lookup = async (): Promise<string> => {
  const h = hostname();
  if(!h) return 'localhost';
  return await new Promise((res) => {
    lookup(h, { family: 4, all: true }, (err, addrs) => {
      res((err || !addrs || !(addrs.length)) ? 'localhost' : addrs.find((a) => (a.address !== '127.0.0.1')).address);
    });
  });
};