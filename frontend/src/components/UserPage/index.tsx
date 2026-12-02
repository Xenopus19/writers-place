import { Link } from 'react-router-dom';
import useLogin from '../../hooks/useLogin';
import { useUser } from '../UserContext';
import { useQuery } from '@tanstack/react-query';
import type { Article } from '../../types';
import { getUserArticles } from '../../services/articleService';
import useQueryError from '../../hooks/useQueryError';
import { ArticlesList } from '../ArticlesCatalog/ArticlesList';
import { Button } from '../ui/button';
import { Spinner } from '../ui/spinner';
import { articleQueryKeys } from '../../utils/articleQueryKeys';

const UserPage = () => {
  const user = useUser();
  const articlesQuery = useQuery<Article[]>({
    queryKey: articleQueryKeys.list('user', user?.id),
    enabled: !!user,
    queryFn: () => {
      if (!user) throw new Error('User is required to load articles');
      return getUserArticles(user.id);
    },
    staleTime: 1000 * 60 * 5,
    retry: false,
  });
  const { logout } = useLogin();
  useQueryError(articlesQuery.error, articlesQuery.errorUpdatedAt, articlesQuery.isError, 'Failed to load your articles.');

  if (!user) {
    return null;
  }

  return (
    <div className="profile-container">
      <div className="profile-header-card">
        <div className="profile-avatar-wrapper">
          <img
            src={user.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=500'}
            alt={`Profile picture of ${user.name || user.username}`}
            className="profile-avatar"
          />
        </div>

        <div className="profile-info">
          <span className="profile-eyebrow">AUTHOR PROFILE</span>
          <h1>{user.name || user.username}</h1>
          <p className="profile-username">{user.username}</p>
          
          {user.about ? (
            <p className="profile-bio">{user.about}</p>
          ) : (
            <p className="profile-bio text-muted">No bio provided yet.</p>
          )}

          <div className="profile-actions">
            <button onClick={logout} className="logout-button">
              Log out
            </button>
          </div>
        </div>
      </div>

      <div className="profile-content-section">
        <h2 className="section-title">My Articles</h2>
        {articlesQuery.isLoading && (
          <div className="flex justify-center py-6">
            <Spinner className="size-6 text-[#899273]" />
          </div>
        )}
        {articlesQuery.isError && (
          <div className="py-6 text-center">
            <Button type="button" variant="outline" onClick={() => void articlesQuery.refetch()}>
              Retry loading articles
            </Button>
          </div>
        )}
        {articlesQuery.isSuccess && (
          articlesQuery.data.length === 0 ? (
            <div className="empty-articles">
              <p>You haven't published any stories yet.</p>
              <Link to="/publish" className="button-dark" style={{ marginTop: '15px', display: 'inline-flex' }}>
                Write your first story ↗
              </Link>
            </div>
          ) : (
            <ArticlesList articles={articlesQuery.data} />
          )
        )}
      </div>
    </div>
  );
};

export default UserPage;