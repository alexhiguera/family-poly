import { readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';

const VIRTUAL =
  /vethernet|wsl|docker|virtualbox|vmware|hyper-v|loopback|br-|veth|tailscale|zerotier|tun|tap|utun/i;

/** Direcciones IPv4 a las que pueden conectarse los móviles, con las más probables primero. */
export function lanAddresses(): { address: string; name: string }[] {
  const score = (a: string, name: string) =>
    (VIRTUAL.test(name) ? 10 : 0) + (a.startsWith('192.168.') ? 0 : a.startsWith('10.') ? 1 : 2);
  return Object.entries(networkInterfaces())
    .flatMap(([name, list]) =>
      (list ?? [])
        .filter((i) => i.family === 'IPv4' && !i.internal && !i.address.startsWith('169.254.'))
        .map((i) => ({ name, address: i.address })),
    )
    .sort((x, y) => score(x.address, x.name) - score(y.address, y.name));
}

export function isWsl(): boolean {
  try {
    return /microsoft/i.test(readFileSync('/proc/version', 'utf8'));
  } catch {
    return false;
  }
}

/** ¿La conexión viene de este mismo equipo? */
export function isLocalAddress(remote: string | undefined): boolean {
  if (!remote) return false;
  const address = remote.replace(/^::ffff:/, '');
  if (address === '::1' || address.startsWith('127.')) return true;
  return Object.values(networkInterfaces()).some((list) => list?.some((i) => i.address === address));
}
