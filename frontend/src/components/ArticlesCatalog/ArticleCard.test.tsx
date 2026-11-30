import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ArticleCard } from './ArticleCard';

describe('ArticleCard', () => {
  it('formats the creation timestamp as a date', () => {
    const createdAt = new Date(2026, 0, 2, 12).toISOString();
    render(
      <MemoryRouter>
        <ArticleCard id="1" title="Title" description="Description" createdAt={createdAt} />
      </MemoryRouter>,
    );

    expect(screen.getByText('2026-01-02')).toBeInTheDocument();
    expect(screen.queryByText(createdAt)).not.toBeInTheDocument();
  });

  it('keeps the existing fallback when the creation date is missing', () => {
    render(
      <MemoryRouter>
        <ArticleCard id="1" title="Title" description="Description" />
      </MemoryRouter>,
    );

    expect(screen.getByText('2026-01-01')).toBeInTheDocument();
  });
});
