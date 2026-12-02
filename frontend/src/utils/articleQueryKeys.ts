export const articleQueryKeys = {
  all: ['articles'] as const,
  lists: () => [...articleQueryKeys.all, 'list'] as const,
  list: (kind: string, ...parameters: readonly unknown[]) =>
    [...articleQueryKeys.lists(), kind, ...parameters] as const,
  detail: (articleId: string | undefined) =>
    [...articleQueryKeys.all, 'detail', articleId] as const,
  comments: (articleId: string | undefined) =>
    [...articleQueryKeys.detail(articleId), 'comments'] as const,
};
