
import { Link } from 'react-router-dom'
import useGenres from '../hooks/useGenres'
import useLatestArticles from '../hooks/useLatestArticles'
import useQueryError from '../hooks/useQueryError'
import { useUser } from './UserContext'

const LATEST_ARTICLES_COUNT = 4

const MainPage = () => {
  const user = useUser()
  const genres = useGenres()
  const latest = useLatestArticles(LATEST_ARTICLES_COUNT)

  useQueryError(
    genres.error,
    genres.errorUpdatedAt,
    genres.isError,
    'Failed to load genres',
  )
  useQueryError(
    latest.error,
    latest.errorUpdatedAt,
    latest.isError,
    'Failed to load latest articles',
  )

  return (
    <div className="home-page">

      {/* HERO */}

      <section className="hero-section">
        <div className="hero-content">

          <div className="hero-label">
            <span className="hero-label-line" />
            A SPACE FOR EVERY STORY
          </div>

          <h1>
            Words have
            <br />
            the power to
            <br />
            <span>connect us.</span>
          </h1>

          <p className="hero-description">
            A place where thoughts become stories, ideas find
            their audience, and every voice deserves to be heard.
            Read, write and discover something new.
          </p>

          <div className="hero-buttons">
            <Link to="/articles" className="button-dark">
              Explore stories <span aria-hidden="true">↗</span>
            </Link>

            <Link to="/publish" className="button-text">
              Start writing <span aria-hidden="true">→</span>
            </Link>
          </div>

          {user && (
            <div className="welcome-message">
              Welcome back, <strong>{user.username}</strong>.
              <br />
              What would you like to read today?
            </div>
          )}

        </div>

        <div className="hero-image-wrapper">
          <img
            src="https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=1000"
            alt="A cozy library full of books"
            className="hero-image"
          />

          <div className="image-caption">
            <span>01 — THE WORLD OF WORDS</span>
            <span>EST. 2026</span>
          </div>

          <div className="hero-image-note">
            <span aria-hidden="true">✳</span>
            Read. Write. Connect.
          </div>
        </div>
      </section>

      {/* INTRODUCTION */}

      <section className="intro-section">
        <div className="intro-number">01 / DISCOVER</div>

        <div className="intro-content">
          <h2>
            More than just
            <br />
            <span>a reading platform.</span>
          </h2>

          <p>
            Writers Place brings together curious minds and
            creative souls. Discover fresh perspectives,
            share your experiences and become part of a
            community that loves words.
          </p>
        </div>
      </section>

      {/* CATEGORIES */}

      <section className="categories-section">
        <div className="section-heading">
          <div>
            <span className="section-eyebrow">FIND YOUR INTEREST</span>
            <h2>Explore topics</h2>
          </div>

          <Link to="/articles" className="view-all">
            All articles <span aria-hidden="true">↗</span>
          </Link>
        </div>

        <div className="category-list">
          <Link to="/articles" className="category-pill">
            All stories
            <span>↗</span>
          </Link>
          {genres.data?.map((genre) => (
            <Link
              to="/search"
              key={genre.id}
              className="category-pill"
            >
              {genre.name}
              <span>↗</span>
            </Link>
          ))}
        </div>
      </section>

      {/* FEATURED STORIES */}

      <section className="stories-section">
        <div className="section-heading">
          <div>
            <span className="section-eyebrow">FRESH FROM THE COMMUNITY</span>
            <h2>Latest stories</h2>
          </div>

          <Link to="/search" className="view-all">
            Discover more ↗
          </Link>
        </div>

        <div className="stories-grid">
          {latest.data?.map((article) => (
            <Link
              to={`/articles/${article.id}`}
              className="story-card"
              key={article.id}
            >
              {/*<div className="story-image-wrapper">
                <img src={item.image} alt="" />
                <span className="story-number">{item.number}</span>
              </div>*/}

              <div className="story-info">
                <span className="story-category">
                  {article.genres.join(' · ')}
                </span>

                <h3>{article.title}</h3>

                <p>{article.description}</p>

                <span className="story-read">
                  Explore stories <span aria-hidden="true">↗</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* CALL TO ACTION */}

      <section className="join-section">
        <div className="join-decoration" aria-hidden="true">✳</div>

        <span className="section-eyebrow">YOUR STORY STARTS HERE</span>

        <h2>
          Have something
          <br />
          <span>to say?</span>
        </h2>

        <p>
          Your ideas deserve a place in the world.
          Start writing and share your perspective with others.
        </p>

        <Link to="/publish" className="button-light">
          Write your story <span aria-hidden="true">↗</span>
        </Link>
      </section>

    </div>
  )
}

export default MainPage
