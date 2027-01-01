import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, BookOpen, Clock } from "lucide-react";
import PublicPageLayout from "../components/layout/PublicPageLayout";
import { getGuideBySlug, GUIDES } from "../data/guides";

export default function Guides() {
  const { slug } = useParams();
  const activeGuide = slug ? getGuideBySlug(slug) : null;

  if (slug && activeGuide) {
    const related = GUIDES.filter((g) => g.slug !== activeGuide.slug).slice(0, 3);
    return (
      <PublicPageLayout>
        <article className="public-article">
          <Link to="/guides" className="public-back-link">
            <ArrowLeft size={15} /> Back to all guides
          </Link>

          <div className="public-article-meta">
            <span className="public-chip">{activeGuide.category}</span>
            <span className="muted small">
              <Clock size={13} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              {activeGuide.readTime}
            </span>
            <span className="muted small">Updated {activeGuide.publishedAt}</span>
          </div>

          <h1>{activeGuide.title}</h1>
          <p className="public-article-lead">{activeGuide.excerpt}</p>

          <div className="public-article-body">
            {activeGuide.sections.map((section) => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.body.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </section>
            ))}
          </div>

          <div className="public-cta-box">
            <div>
              <strong>Put this into practice with Velora</strong>
              <p className="muted small">
                Private offline-first ledger with zero double-counting, credit card billing cycles,
                ring-fenced friends&apos; savings, and 30-day cash-flow forecasting.
              </p>
            </div>
            <Link to="/" className="primary-button">
              Open Velora <ArrowRight size={15} />
            </Link>
          </div>
        </article>

        <section className="public-related">
          <h3>More personal finance guides</h3>
          <div className="landing-grid">
            {related.map((guide) => (
              <Link to={`/guides/${guide.slug}`} key={guide.slug} className="landing-card public-guide-card">
                <span className="public-chip">{guide.category}</span>
                <h4>{guide.title}</h4>
                <p>{guide.excerpt}</p>
                <span className="public-read-more">
                  Read guide <ArrowRight size={14} />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </PublicPageLayout>
    );
  }

  return (
    <PublicPageLayout>
      <section className="public-hero">
        <span className="eyebrow">
          <BookOpen size={13} style={{ verticalAlign: "-2px", marginRight: 6 }} />
          VELORA PERSONAL FINANCE GUIDES
        </span>
        <h1>
          Practical money guides <em>built for India.</em>
        </h1>
        <p>
          Clear, no-jargon articles on credit card billing cycles, budgeting on an Indian salary,
          avoiding double-counted transfers, managing friends&apos; custodial savings, and staying
          safe to spend before payday.
        </p>
      </section>

      <section className="landing-grid">
        {GUIDES.map((guide) => (
          <Link to={`/guides/${guide.slug}`} key={guide.slug} className="landing-card public-guide-card">
            <div className="public-card-meta">
              <span className="public-chip">{guide.category}</span>
              <span className="muted small">{guide.readTime}</span>
            </div>
            <h3>{guide.title}</h3>
            <p>{guide.excerpt}</p>
            <span className="public-read-more">
              Read article <ArrowRight size={14} />
            </span>
          </Link>
        ))}
      </section>
    </PublicPageLayout>
  );
}
