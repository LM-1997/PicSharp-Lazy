import Sentry from '@sentry/node';
import { machineId } from 'node-machine-id';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';

const dsn = process.env.PICSHARP_SIDECAR_SENTRY_DSN;

Sentry.init({
  environment: process.env.NODE_ENV || 'production',
  dsn,
  enableLogs: true,
  tracesSampleRate: 0.05,
  profileSessionSampleRate: 0.01,
  profileLifecycle: 'trace',
  sendDefaultPii: true,
});

async function getMachineId() {
  if (process.platform !== 'win32') return machineId(true);

  // node-machine-id invokes cmd.exe without windowsHide on Windows.
  const reg = join(process.env.SystemRoot || process.env.windir || 'C:\\Windows', 'System32', 'reg.exe');
  const args = ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'];
  if (process.arch === 'ia32' && process.env.PROCESSOR_ARCHITEW6432) args.push('/reg:64');
  const { stdout } = await promisify(execFile)(
    reg,
    args,
    { windowsHide: true },
  );
  return stdout.match(/\bMachineGuid\s+REG_SZ\s+(\S+)/i)?.[1].toLowerCase();
}

async function identifyUser() {
  const id = process.env.PICSHARP_SIDECAR_USER_ID || (await getMachineId());
  if (id) Sentry.setUser({ id });
}

// Telemetry identification must never interrupt the image service.
if (dsn) void identifyUser().catch(() => {});
