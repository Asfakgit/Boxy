import { useEffect, useRef } from 'react';
import { pushBackHandler } from '../utils/nativeBridge';

/**
 * While `active` is true, the Android hardware back button calls `handler`
 * (e.g. to close a modal or drawer) instead of navigating back.
 * No-op on the web.
 */
export const useBackHandler = (active, handler) => {
  const handlerRef = useRef(handler);

  useEffect(() => {
    handlerRef.current = handler;
  });

  useEffect(() => {
    if (!active) return undefined;
    return pushBackHandler(() => handlerRef.current?.());
  }, [active]);
};
