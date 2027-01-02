import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { games } from './games';

/** Navigation between the games. */
export function GameNav({ current }: { current: { name: string } }) {
  const { t, i18n } = useTranslation('common');
  const navRef = useRef<HTMLElement>(null);
  const navLabel = i18n.language.startsWith('ja') ? 'ゲーム' : 'Games';

  // On a narrow screen the links do not fit, so bring the current one to the start.
  // This renders only when the game or the language changes.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector('[aria-current="page"]');
    if (nav && link) nav.scrollLeft += link.getBoundingClientRect().left - nav.getBoundingClientRect().left;
  });

  return (
    <nav ref={navRef} aria-label={navLabel} className="flex min-w-0 flex-1 overflow-x-auto whitespace-nowrap">
      {games.map((game) => (
        <a
          key={game.name}
          href={game.hash}
          aria-current={current.name === game.name ? 'page' : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded px-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent ${current.name === game.name ? 'bg-ds-accent text-ds-text-on-accent' : 'text-ds-text-primary hover:bg-ds-surface-elevated'}`}
        >
          {t(game.navKey)}
        </a>
      ))}
    </nav>
  );
}
