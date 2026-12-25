import { TOKENS } from '@fp/shared';
import { Icon, type IconName, TokenImage } from '@fp/ui';

const STEPS: { icon: IconName; title: string; text: string }[] = [
  {
    icon: 'phone',
    title: 'Coge tu mando',
    text: 'Escanea el QR del televisor con el móvil, escribe tu nombre y elige ficha. Hace falta estar en la misma wifi.',
  },
  {
    icon: 'dice',
    title: 'Tira y muévete',
    text: 'En tu turno, tira los dados desde el móvil. Con dobles vuelves a tirar; con tres dobles seguidos, al Calabozo.',
  },
  {
    icon: 'house',
    title: 'Compra la ciudad',
    text: 'Si caes en un sitio libre, puedes comprarlo. Si lo dejas pasar, sale a subasta y puja quien quiera, tú también.',
  },
  {
    icon: 'coin',
    title: 'Cobra alquileres',
    text: 'Quien cae en lo tuyo te paga. Con el grupo de color completo, el alquiler del solar se dobla.',
  },
  {
    icon: 'hotel',
    title: 'Construye',
    text: 'Con el grupo completo levanta casas, de forma pareja, y después un hotel. Ahí se decide la partida.',
  },
  {
    icon: 'swap',
    title: 'Haz tratos',
    text: 'Propón cambios desde el móvil: calles, dinero y cartas para salir del Calabozo. Regatear está permitido.',
  },
  {
    icon: 'lock',
    title: 'El Calabozo',
    text: 'Sales pagando 50 €, con una carta o sacando dobles. A la tercera tirada fallida pagas y sales.',
  },
  {
    icon: 'alert',
    title: 'Sin dinero',
    text: 'Vende edificios, hipoteca o negocia. Si ni así llegas, bancarrota: todo pasa a quien debías.',
  },
  {
    icon: 'trophy',
    title: 'Gana',
    text: 'En la partida larga, quien quede en pie. En la rápida, el mayor patrimonio al acabar el tiempo.',
  },
];

export function HowTo() {
  return (
    <>
      <ol className="steps">
        {STEPS.map((s) => (
          <li key={s.title}>
            <Icon name={s.icon} size="2.2rem" />
            <h2>{s.title}</h2>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
      <p className="muted">
        Cada vuelta a la Salida paga 200 €. Podéis pausar cuando queráis: la partida se guarda en cada jugada.
      </p>
      <div className="parade" aria-hidden>
        {TOKENS.map((t) => (
          <TokenImage key={t.id} token={t.id} size="3.4rem" />
        ))}
      </div>
    </>
  );
}

export function Credits() {
  return (
    <div className="credits">
      <section>
        <h2>Family Poly</h2>
        <p>
          Un juego de mesa hecho para una familia de Bilbao. Diseño, reglas escritas, modelos 3D,
          ilustraciones, música y efectos son propios y se generan en este mismo equipo.
        </p>
        <p>
          La oficina de cristal junto a la ría es la de <b>R3ZON</b>.
        </p>
      </section>
      <section>
        <h2>Hecho con</h2>
        <ul>
          <li>Bob, para modelar fichas, edificios y puentes</li>
          <li>Three.js, React Three Fiber y postprocessing</li>
          <li>React, Zustand, Vite y TypeScript</li>
          <li>Fastify, Socket.IO y SQLite</li>
          <li>Tipografías Fredoka y Nunito (licencia OFL)</li>
        </ul>
      </section>
      <section>
        <h2>Aviso</h2>
        <p>
          Proyecto familiar sin ánimo de lucro ni relación con Hasbro. Los lugares de Bilbao, Nueva York y
          Londres aparecen como homenaje, en versión de juguete.
        </p>
      </section>
    </div>
  );
}
