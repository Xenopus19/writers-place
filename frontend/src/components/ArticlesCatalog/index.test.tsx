import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '../../utils/api';
import { ErrorProvider } from '../ErrorContext';
import ArticlesCatalog from './index';

vi.mock('../../utils/api', () => ({ default: { get: vi.fn() } }));

const article = (id: number) => ({
  id: String(id),
  title: `Story ${id}`,
  description: `Description ${id}`,
  text: 'Article text',
  userId: 'user-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  genres: ['Fiction'],
  likesCount: 0,
});

const getPage = (params: unknown) => {
  if (typeof params !== 'object' || params === null || !('page' in params) || typeof params.page !== 'number') {
    throw new Error('Missing page parameter');
  }
  return params.page;
};

const renderCatalog = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ErrorProvider>
        <MemoryRouter>
          <ArticlesCatalog />
        </MemoryRouter>
      </ErrorProvider>
    </QueryClientProvider>,
  );
};

describe('ArticlesCatalog', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('loads pages, links to articles and navigates back and forth', async () => {
    vi.mocked(api.get).mockImplementation(async (_url, config) => {
      const page = getPage(config?.params);
      if (page === 1) return { data: [article(1), article(2), article(3), article(4)] };
      if (page === 2) return { data: [article(5)] };
      throw new Error(`Unexpected page ${page}`);
    });
    renderCatalog();

    expect(await screen.findByRole('link', { name: 'Story 1' })).toHaveAttribute('href', '/articles/1');
    expect(api.get).toHaveBeenCalledWith('/articles', { params: { page: 1, limit: 4 } });
    const next = screen.getByRole('button', { name: 'Next' });
    await waitFor(() => expect(next).toBeEnabled());
    expect(api.get).toHaveBeenCalledWith('/articles', { params: { page: 2, limit: 4 } });
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

    fireEvent.click(next);
    expect(await screen.findByRole('link', { name: 'Story 5' })).toBeInTheDocument();
    expect(screen.getByText('Page 2')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Story 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
    expect(await screen.findByRole('link', { name: 'Story 1' })).toBeInTheDocument();
    expect(screen.getByText('Page 1')).toBeInTheDocument();
  });

  it('does not offer an empty next page when the last page is full', async () => {
    vi.mocked(api.get).mockImplementation(async (_url, config) => ({
      data: getPage(config?.params) === 1 ? [article(1), article(2), article(3), article(4)] : [],
    }));
    renderCatalog();

    await screen.findByRole('link', { name: 'Story 1' });
    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/articles', { params: { page: 2, limit: 4 } }));
    await waitFor(() => expect(screen.queryByText('Checking for more articles...')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('shows an empty state and retries a failed current page', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('Network error')).mockResolvedValue({ data: [] });
    renderCatalog();

    fireEvent.click(await screen.findByRole('button', { name: 'Retry loading articles' }));
    expect(await screen.findByText('No articles found.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  });

  it('can retry a failed next-page check', async () => {
    let attempts = 0;
    vi.mocked(api.get).mockImplementation(async (_url, config) => {
      if (getPage(config?.params) === 1) return { data: [article(1), article(2), article(3), article(4)] };
      attempts += 1;
      if (attempts === 1) throw new Error('Network error');
      return { data: [article(5)] };
    });
    renderCatalog();

    fireEvent.click(await screen.findByRole('button', { name: 'Retry checking next page' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Next' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByRole('link', { name: 'Story 5' })).toBeInTheDocument();
  });
});
