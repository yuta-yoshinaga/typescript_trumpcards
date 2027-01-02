import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocalStorageToggle } from './go/frontend/src/hooks/useLocalStorageToggle';
import type { HintResult } from './go/frontend/src/types/hint';
import { getCasinowarHint } from './go/frontend/src/utils/hints/casinowarHint';

// Go's hook imports the hints of every game, so this one replaces it with those of the games here.
const factories: Record<string, (state: never) => HintResult | null> = {
  casinowar: getCasinowarHint as (state: never) => HintResult | null,
};

/** Returns the persisted setting and hint for the selected game. */
export function useGameHint(gameName: string, state: unknown) {
  const [hintEnabled, setHintEnabled] = useLocalStorageToggle(`hint_enabled_${gameName}`, false);
  // As in Go: a hint may hold translated words, so make it again when the language changes.
  const { language } = useTranslation().i18n;
  const hint = useMemo(() => {
    void language;
    if (!hintEnabled || !state || !Object.hasOwn(factories, gameName)) return null;
    return factories[gameName](state as never);
  }, [gameName, hintEnabled, state, language]);
  return { hint, hintEnabled, setHintEnabled };
}
