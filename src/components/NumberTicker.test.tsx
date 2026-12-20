import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { NumberTicker } from './NumberTicker';

describe('NumberTicker', () => {
  it('exposes only the final value to assistive technology', () => {
    render(<NumberTicker value={1234} suffix=" meals" />);
    expect(screen.getByText('1,234 meals')).toHaveClass('sr-only');
    expect(screen.getByTestId('ticker-visual')).toHaveAttribute('aria-hidden', 'true');
  });

  it('counts up to the real value once visible', async () => {
    render(<NumberTicker value={42} duration={0.05} />);
    await waitFor(() => expect(screen.getByTestId('ticker-visual')).toHaveTextContent(/^42$/));
  });

  it('glides to a new value when the data updates', async () => {
    const { rerender } = render(<NumberTicker value={10} decimals={1} suffix="%" duration={0.05} />);
    await waitFor(() => expect(screen.getByTestId('ticker-visual')).toHaveTextContent('10%'));
    rerender(<NumberTicker value={12.5} decimals={1} suffix="%" duration={0.05} />);
    await waitFor(() => expect(screen.getByTestId('ticker-visual')).toHaveTextContent('12.5%'));
    expect(screen.getByText('12.5%', { selector: '.sr-only' })).toBeInTheDocument();
  });
});
