import { load, save } from '@fp/ui';
import QRCode from 'qrcode';
import { useMemo, useState } from 'react';
import { joinUrl, useNav } from './nav.ts';

function Qr({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
    let d = '';
    for (let y = 0; y < modules.size; y++)
      for (let x = 0; x < modules.size; x++) if (modules.get(x, y)) d += `M${x} ${y}h1v1h-1z`;
    return { size: modules.size, path: d };
  }, [text]);
  return (
    <svg
      className="qr"
      viewBox={`-2 -2 ${size + 4} ${size + 4}`}
      role="img"
      aria-label={`Código QR de ${text}`}
    >
      <rect x={-2} y={-2} width={size + 4} height={size + 4} fill="#fff" rx={1.2} />
      <path d={path} fill="#0b303b" shapeRendering="crispEdges" />
    </svg>
  );
}

/** QR, dirección y código para que se conecten los móviles. */
export function JoinCard({ code }: { code: string }) {
  const info = useNav((s) => s.info);
  const [chosen, setChosen] = useState(() => load<string | null>('direccion', null));
  if (!info) return <section className="join-card">Buscando la dirección de este equipo…</section>;
  const addresses = info.addresses;
  const address =
    addresses.find((a) => a.address === chosen)?.address ?? addresses[0]?.address ?? location.hostname;
  const url = joinUrl(info, address, code);
  return (
    <section className="join-card">
      <h2>Escanea con el móvil</h2>
      <Qr text={url} />
      <p className="join-url">{url.replace('http://', '').replace(`/m/${code}`, '/m')}</p>
      <p className="join-code">
        <small>Código</small>
        <b>{code}</b>
      </p>
      {addresses.length > 1 && (
        <label className="address">
          ¿No abre? Prueba con otra red:
          <select
            value={address}
            onChange={(e) => {
              setChosen(e.target.value);
              save('direccion', e.target.value);
            }}
          >
            {addresses.map((a) => (
              <option key={a.address} value={a.address}>
                {a.address} · {a.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {addresses.length === 0 && (
        <p className="warn">Este equipo no está conectado a ninguna red. Conéctalo a la wifi de casa.</p>
      )}
      {info.wsl && (
        <p className="warn">
          El servidor está dentro de WSL y los móviles no llegarán hasta él. Ábrelo desde Windows con «Family
          Poly.bat».
        </p>
      )}
    </section>
  );
}
