import { createContext, useContext, useEffect, useState } from 'react';

export const AdminCtx = createContext(null);
export const useAdmin = () => useContext(AdminCtx);

/** Subscribe to a realtime channel while mounted. */
export function useLive(channel, fn, deps = []) {
  const { rt } = useAdmin();
  useEffect(() => rt ? rt.on(channel, fn) : undefined, [rt, channel, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** "Edited by NAME just now" when another staff member changes the record being viewed. */
export function useEditedBy(channel, id) {
  const { user } = useAdmin();
  const [by, setBy] = useState(null);
  useEffect(() => setBy(null), [channel, id]);
  useLive(channel, d => {
    if (!id || String(d.id) !== String(id) || !d.by || d.by.id === user.id) return;
    setBy({ name: d.by.name, at: Date.now(), row: d.row, version: d.version });
  }, [id, user.id]);
  return [by, () => setBy(null)];
}
