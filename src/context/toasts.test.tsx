import { describe, expect, it } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { AppProvider, useApp } from './AppContext';
import { ToastContainer } from '../components/ToastContainer';

let add: ReturnType<typeof useApp>['addToast'];
function Grab() {
  add = useApp().addToast;
  return null;
}

describe('toasts', () => {
  it('collapses identical toasts and keeps at most three', async () => {
    render(<AppProvider><Grab /><ToastContainer /></AppProvider>);
    act(() => { add('error', 'Network error', 'Try again'); add('error', 'Network error', 'Try again'); });
    expect(screen.getAllByText('Network error')).toHaveLength(1);
    expect(screen.getByLabelText('2 times')).toHaveTextContent('×2');

    act(() => { add('info', 'A'); add('info', 'B'); add('info', 'C'); });
    await waitFor(() => expect(screen.queryByText('Network error')).not.toBeInTheDocument());
    expect(['A', 'B', 'C'].map((t) => screen.getByText(t))).toHaveLength(3);
  });

  it('links notification toasts to their donation', () => {
    render(<AppProvider><Grab /><ToastContainer /></AppProvider>);
    act(() => add('info', 'Accepted: Bread', 'by City Bread', { href: '/app/donations/DON-1' }));
    expect(screen.getByRole('link', { name: 'View donation' })).toHaveAttribute('href', '#/app/donations/DON-1');
  });
});
