import { describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';

const listeners = new Set<(e: unknown) => void>();
vi.mock('../services/realtime', () => ({
  onRealtimeEvent: (fn: (e: unknown) => void) => { listeners.add(fn); return () => listeners.delete(fn); },
  onRealtimeReconnect: () => () => {},
  useRealtimeStatus: () => 'live'
}));

import { useResource } from './useResource';

function Probe({ fetcher, id }: { fetcher: () => Promise<number>; id: string }) {
  const r = useResource(fetcher, [], { live: (e) => (e as { donation_id?: string }).donation_id === id });
  return <p>value:{r.data ?? '-'}</p>;
}

describe('useResource live refresh', () => {
  it('re-fetches only for matching live events', async () => {
    let n = 0;
    const fetcher = vi.fn(async () => ++n);
    render(<Probe fetcher={fetcher} id="DON-1" />);
    await screen.findByText('value:1');

    act(() => listeners.forEach((fn) => fn({ type: 'donation.changed', donation_id: 'DON-OTHER' })));
    await new Promise((r) => setTimeout(r, 500));
    expect(fetcher).toHaveBeenCalledTimes(1);

    act(() => listeners.forEach((fn) => fn({ type: 'donation.changed', donation_id: 'DON-1' })));
    await waitFor(() => expect(screen.getByText('value:2')).toBeInTheDocument(), { timeout: 2000 });
  });
});
