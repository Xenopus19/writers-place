import { ArticleCard } from './ArticleCard';
import type { Article } from '../../types';

interface ArticlesListProps {
  articles: Article[];
}

export const ArticlesList = ({ articles }: ArticlesListProps) => {
  if (!articles || articles.length === 0) {
    return (
      <div className="empty-articles">
        <p>No articles found.</p>
      </div>
    );
  }

  return (
    <div className="catalog-grid">
      {articles.map((article) => (
        <ArticleCard key={article.id} {...article} />
      ))}
    </div>
  );
};

export default ArticlesList