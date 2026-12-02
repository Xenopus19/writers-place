import { Link } from 'react-router-dom';
import { formatDate } from '../../utils/formatDate';

interface ArticleCardProps {
  id: string | number;
  title: string;
  description: string;
  genres?: string[];
  likesCount?: number;
  createdAt?: string;
  coverUrl?: string;
}

export const ArticleCard = ({
  id,
  title,
  description,
  genres,
  likesCount = 0,
  createdAt,
  coverUrl,
}: ArticleCardProps) => {
  return (
    <article className="catalog-card">
      <div className="catalog-card-image-wrapper">
        <img
          src={coverUrl || 'https://images.unsplash.com/photo-1457369804613-52c61a468e7d?w=800'}
          alt=""
          className="catalog-card-image"
        />
      </div>

      <div className="catalog-card-content">
        <div className="catalog-card-tags">
          {genres?.map((genre, idx) => (
            <span key={idx} className="tag-pill">
              {genre}
            </span>
          )) || <span className="tag-pill">Article</span>}
        </div>

        <h2 className="catalog-card-title">
          <Link to={`/articles/${id}`}>{title}</Link>
        </h2>

        <p className="catalog-card-desc">{description}</p>

        <div className="catalog-card-footer">
          <div className="card-meta">
            <span className="meta-likes"><span aria-hidden="true">♥</span> {likesCount} likes</span>
            <span className="meta-divider" aria-hidden="true">•</span>
            <span className="meta-date">{createdAt ? formatDate(createdAt) : '2026-01-01'}</span>
          </div>

          <Link to={`/articles/${id}`} className="read-more-link">
            Read<span className="sr-only">: {title}</span> <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </div>
    </article>
  );
};

export default ArticleCard