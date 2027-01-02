import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { BlackJackVariant } from './go/frontend/src/pages/BlackJackPage';

const games: readonly { variant: BlackJackVariant; key: string; href: string }[] = [
  { variant: 'blackjack', key: 'nav.blackjack', href: '#/' },
  { variant: 'spanish21', key: 'nav.spanish21', href: '#/spanish21' },
  { variant: 'doubleexposure', key: 'nav.doubleexposure', href: '#/doubleexposure' },
];

/** Navigation between the three Blackjack variants. */
export function GameNav({ variant }: { variant: BlackJackVariant }) {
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
          key={game.variant}
          href={game.href}
          aria-current={variant === game.variant ? 'page' : undefined}
          className={`inline-flex min-h-[44px] shrink-0 items-center rounded px-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent ${variant === game.variant ? 'bg-ds-accent text-ds-text-on-accent' : 'text-ds-text-primary hover:bg-ds-surface-elevated'}`}
        >
          {t(game.key)}
        </a>
      ))}
    </nav>
  );
}
