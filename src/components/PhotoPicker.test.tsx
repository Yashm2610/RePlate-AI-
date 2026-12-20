import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PhotoPicker } from './PhotoPicker';
import { api } from '../services/api';

describe('PhotoPicker', () => {
  it('refuses unsupported files before uploading', async () => {
    const spy = vi.spyOn(api, 'uploadImage');
    const { container } = render(<PhotoPicker value={null} onChange={() => {}} />);
    const input = container.querySelector('input[type=file]') as HTMLInputElement;
    await userEvent.upload(input, new File(['x'], 'a.gif', { type: 'image/gif' }), { applyAccept: false });
    expect(screen.getByRole('alert')).toHaveTextContent('JPEG, PNG or WebP');
    expect(spy).not.toHaveBeenCalled();
  });

  it('uploads a photo and reports its URL; remove clears it', async () => {
    vi.spyOn(api, 'uploadImage').mockResolvedValue({ id: 'IMG-1', url: 'http://img/x.jpg', content_type: 'image/jpeg', size_bytes: 3 });
    const onChange = vi.fn();
    const { container, rerender } = render(<PhotoPicker value={null} onChange={onChange} />);
    await userEvent.upload(container.querySelector('input[type=file]') as HTMLInputElement, new File(['abc'], 'a.jpg', { type: 'image/jpeg' }));
    expect(onChange).toHaveBeenCalledWith('http://img/x.jpg');
    rerender(<PhotoPicker value="http://img/x.jpg" onChange={onChange} />);
    expect(await screen.findByAltText('Donation photo preview')).toHaveAttribute('src', 'http://img/x.jpg');
    await userEvent.click(screen.getByRole('button', { name: /remove/i }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
