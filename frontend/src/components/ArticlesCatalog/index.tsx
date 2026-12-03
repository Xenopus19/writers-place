import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import useQueryError from '../../hooks/useQueryError';
import type { Article } from '../../types';
import api from '../../utils/api';
import { articleQueryKeys } from '../../utils/articleQueryKeys';
import { Button } from '../ui/button';
import { Spinner } from '../ui/spinner';
import { ArticlesList } from './ArticlesList';

const PAGE_SIZE = 4;

const ArticlesCatalog = () => {
  const [page, setPage] = useState(1);
  const articlesQuery = useQuery({
    queryKey: articleQueryKeys.list('catalog', page, PAGE_SIZE),
    queryFn: async () => {
      const { data } = await api.get<Article[]>('/articles', {
        params: { page, limit: PAGE_SIZE },
      });
      return data;
    },
  });
  const nextPageQuery = useQuery({
    queryKey: articleQueryKeys.list('catalog', page + 1, PAGE_SIZE),
    queryFn: async () => {
      const { data } = await api.get<Article[]>('/articles', {
        params: { page: page + 1, limit: PAGE_SIZE },
      });
      return data;
    },
    enabled: articlesQuery.isSuccess && articlesQuery.data.length === PAGE_SIZE,
  });

  useQueryError(articlesQuery.error, articlesQuery.errorUpdatedAt, articlesQuery.isError, 'Failed to load articles.');
  useQueryError(nextPageQuery.error, nextPageQuery.errorUpdatedAt, nextPageQuery.isError, 'Failed to check the next page.');

  return (
    <div className="mx-auto max-w-[1250px] px-5 py-12 sm:px-10 sm:py-20">
      <header className="mb-10 border-b border-border pb-6">
        <p className="mb-3 text-xs font-semibold tracking-widest text-muted-foreground">DISCOVER STORIES</p>
        <h1 className="mb-3 font-serif text-4xl font-normal sm:text-5xl">Articles</h1>
        <p className="max-w-xl text-muted-foreground">Explore stories and ideas from the Writers Place community.</p>
      </header>

      {articlesQuery.isPending && (
        <div role="status" className="flex items-center justify-center gap-3 py-10">
          <Spinner className="size-6" />
          <span>Loading articles...</span>
        </div>
      )}
      {articlesQuery.isError && (
        <div className="py-10 text-center">
          <p className="mb-4">Could not load articles.</p>
          <Button type="button" variant="outline" onClick={() => void articlesQuery.refetch()}>
            Retry loading articles
          </Button>
        </div>
      )}
      {articlesQuery.isSuccess && <ArticlesList articles={articlesQuery.data} />}

      <nav aria-label="Article pagination" className="mt-8 flex items-center justify-center gap-4">
        <Button type="button" variant="outline" disabled={page === 1} onClick={() => setPage((current) => current - 1)}>
          Previous
        </Button>
        <span aria-live="polite">Page {page}</span>
        <Button
          type="button"
          variant="outline"
          disabled={!articlesQuery.isSuccess || articlesQuery.data.length !== PAGE_SIZE || !nextPageQuery.isSuccess || nextPageQuery.data.length === 0}
          onClick={() => setPage((current) => current + 1)}
        >
          Next
        </Button>
      </nav>
      {articlesQuery.isSuccess && articlesQuery.data.length === PAGE_SIZE && nextPageQuery.isFetching && (
        <p role="status" className="mt-3 text-center text-sm text-muted-foreground">Checking for more articles...</p>
      )}
      {articlesQuery.isSuccess && articlesQuery.data.length === PAGE_SIZE && nextPageQuery.isError && (
        <div className="mt-3 text-center">
          <p className="mb-2 text-sm">Could not check for more articles.</p>
          <Button type="button" variant="outline" onClick={() => void nextPageQuery.refetch()}>
            Retry checking next page
          </Button>
        </div>
      )}
    </div>
  );
};

export default ArticlesCatalog;