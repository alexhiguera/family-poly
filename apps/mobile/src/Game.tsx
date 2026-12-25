import { colorHex, type RoomView } from '@fp/shared';
import { Avatar, Button, Icon, type IconName, Money, TimerRing, useWakeLock } from '@fp/ui';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { EstateTab } from './Estate.tsx';
import { LedgerTab } from './Ledger.tsx';
import { Menu } from './Menu.tsx';
import { MapTab } from './MiniMap.tsx';
import { Over } from './Over.tsx';
import { PlayTab } from './Play.tsx';
import { TradesTab } from './Trades.tsx';
import { useMyGame } from './useGame.ts';

export type Tab = 'jugar' | 'bienes' | 'mapa' | 'tratos' | 'cuentas';
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'jugar', label: 'Jugar', icon: 'dice' },
  { id: 'bienes', label: 'Bienes', icon: 'house' },
  { id: 'mapa', label: 'Mapa', icon: 'map' },
  { id: 'tratos', label: 'Tratos', icon: 'swap' },
  { id: 'cuentas', label: 'Cuentas', icon: 'list' },
];

export function Game({ room }: { room: RoomView }) {
  const { game, me, settled } = useMyGame();
  const [tab, setTab] = useState<Tab>('jugar');
  const [menu, setMenu] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  useWakeLock(!room.paused);

  const offers = game.trades.filter((t) => t.to === me.id).length;
  const { phase } = game;
  const mustAct = settled && !me.bankrupt && (phase.actor === me.id || phase.name === 'auction');
  const total = phase.name === 'auction' ? room.config.auctionSeconds : (room.config.turnSeconds ?? 60);

  // Cuando llega una decisión propia se vuelve a la pestaña donde se toma.
  const decision = mustAct && phase.name !== 'manage' ? game.phaseSeq : 0;
  const answered = useRef(0);
  useEffect(() => {
    // La misma decisión no vuelve a cambiar de pestaña: se puede construir antes de tirar.
    if (!decision || decision === answered.current) return;
    answered.current = decision;
    setTab('jugar');
  }, [decision]);
  /** Al construir se enseña el tablero, con el edificio recién puesto. */
  const [built, setBuilt] = useState<number | null>(null);
  const showBuilt = (tile: number) => {
    setBuilt(tile);
    setTab('mapa');
  };
  const choose = (next: Tab) => {
    setBuilt(null);
    setTab(next);
  };
  useEffect(() => {
    scroller.current?.scrollTo(0, 0);
  }, [tab]);

  if (game.result && settled) return <Over />;
  return (
    <div className="game" style={{ '--pc': colorHex(me.color) } as CSSProperties}>
      <header className={`bar ${mustAct ? 'my-turn' : ''}`}>
        <Avatar player={me} size={50} />
        <div className="who">
          <b>{me.name}</b>
          <Money value={me.cash} />
        </div>
        {settled && <TimerRing total={total} size={50} />}
        <Button tone="ghost" icon="settings" aria-label="Menú" onClick={() => setMenu(true)} />
      </header>
      <div className="content" ref={scroller}>
        {tab === 'jugar' && (
          <>
            {offers > 0 && (
              <button type="button" className="offer-alert" onClick={() => choose('tratos')}>
                <Icon name="swap" />{' '}
                {offers === 1 ? 'Te han propuesto un trato' : `Te han propuesto ${offers} tratos`}
                <Icon name="next" />
              </button>
            )}
            <PlayTab go={choose} />
          </>
        )}
        {tab === 'bienes' && <EstateTab onBuilt={showBuilt} />}
        {tab === 'mapa' && <MapTab built={built} onBuilt={showBuilt} />}
        {tab === 'tratos' && <TradesTab />}
        {tab === 'cuentas' && <LedgerTab />}
      </div>
      <nav className="tabs" aria-label="Secciones">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-current={tab === t.id ? 'page' : undefined}
            onClick={() => choose(t.id)}
          >
            <Icon name={t.icon} size={25} />
            <span>{t.label}</span>
            {t.id === 'tratos' && offers > 0 && <em>{offers}</em>}
            {t.id === 'jugar' && mustAct && tab !== 'jugar' && <em>!</em>}
          </button>
        ))}
      </nav>
      {menu && <Menu onClose={() => setMenu(false)} />}
    </div>
  );
}
