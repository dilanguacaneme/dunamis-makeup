import { useEffect, useState } from 'react';

/**
 * Retrasa la propagación de un valor reactivo hasta que transcurra `delayMs`
 * sin cambios, evitando recomputaciones costosas en búsquedas en tiempo real.
 */
export function useDebouncedValue<T>(value: T, delayMs = 220): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    if (delayMs <= 0) {
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delayMs);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);

  return delayMs <= 0 ? value : debouncedValue;
}
