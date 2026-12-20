import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QuickFill } from './QuickFill';
import { api, type ParsedDonation } from '../services/api';

const parsed: ParsedDonation = {
  source: 'rules', method: 'rules',
  fields: { quantity: { value: 40, evidence: '40 trays' }, category: { value: 'Cooked Meals', evidence: 'biryani' } },
  missing: ['pickup_location', 'storage_information'],
  warnings: ['Say how this food has been kept.']
};

describe('QuickFill', () => {
  it('sends the sentence, applies fields and shows where each came from', async () => {
    const spy = vi.spyOn(api, 'parseDonation').mockResolvedValue(parsed);
    const onApply = vi.fn();
    render(<QuickFill onApply={onApply} />);
    const button = screen.getByRole('button', { name: /fill the form/i });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/describe it in one sentence/i), '40 trays of biryani');
    await userEvent.click(button);
    expect(spy).toHaveBeenCalledWith('40 trays of biryani');
    expect(onApply).toHaveBeenCalledWith(parsed);
    expect(await screen.findByText(/from “40 trays”/)).toBeInTheDocument();
    expect(screen.getByText(/Still needed: Pickup address, Storage details/)).toBeInTheDocument();
    expect(screen.getByText(/Pattern matching, not AI/)).toBeInTheDocument();
  });
});
