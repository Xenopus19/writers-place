import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getUserArticles } from '../../services/articleService';
import { ErrorProvider } from '../ErrorContext';
import ErrorNotification from '../Error';
import { useUser } from '../UserContext';
import UserPage from './index';

vi.mock('../../services/articleService', () => ({ getUserArticles: vi.fn() }));
vi.mock('../UserContext', () => ({ useUser: vi.fn() }));

const user = {
  id: 'user-1',
  username: 'ada',
  name: 'Ada',
  about: '',
  avatarUrl: '',
};

const renderPage = () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const result = render(
    <QueryClientProvider client={queryClient}>
      <ErrorProvider>
        <MemoryRouter>
          <UserPage />
          <ErrorNotification />
        </MemoryRouter>
      </ErrorProvider>
    </QueryClientProvider>,
  );
  return { ...result, queryClient };
};

describe('UserPage articles', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(useUser).mockReturnValue(user);
  });

  it('shows the existing empty message only after an empty result', async () => {
    vi.mocked(getUserArticles).mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText("You haven't published any stories yet.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Write your first story/ })).toHaveAttribute('href', '/publish');
    expect(getUserArticles).toHaveBeenCalledWith(user.id);
  });

  it('displays the user’s articles using article cards', async () => {
    vi.mocked(getUserArticles).mockResolvedValue([{
      id: 'article-1',
      title: 'A story',
      description: 'A description',
      text: 'Story text',
      userId: user.id,
      createdAt: '2026-01-01',
      genres: ['Fiction'],
      likesCount: 2,
    }]);
    renderPage();

    expect(await screen.findByRole('link', { name: 'A story' })).toHaveAttribute('href', '/articles/article-1');
    expect(screen.getByText('Fiction')).toBeInTheDocument();
    expect(screen.queryByText("You haven't published any stories yet.")).not.toBeInTheDocument();
  });

  it('does not show the empty message while loading or on failure, and can retry', async () => {
    vi.mocked(getUserArticles)
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce([]);
    renderPage();

    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByText("You haven't published any stories yet.")).not.toBeInTheDocument();
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load your articles.');
    expect(screen.queryByText("You haven't published any stories yet.")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading articles' }));
    expect(await screen.findByText("You haven't published any stories yet.")).toBeInTheDocument();
  });

  it('loads the new user’s articles instead of reusing the previous user’s cache', async () => {
    vi.mocked(getUserArticles).mockResolvedValue([]);
    const { rerender, queryClient } = renderPage();
    await screen.findByText("You haven't published any stories yet.");

    vi.mocked(useUser).mockReturnValue({ ...user, id: 'user-2' });
    rerender(
      <QueryClientProvider client={queryClient}>
        <ErrorProvider>
          <MemoryRouter><UserPage /></MemoryRouter>
        </ErrorProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(getUserArticles).toHaveBeenCalledWith('user-2'));
  });
});
