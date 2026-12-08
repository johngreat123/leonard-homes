import { Link } from 'react-router-dom';
import { useTitle } from './shared';

export default function NotFound({ text = "We couldn't find that page. It may have moved or been unpublished." }) {
  useTitle('Page not found | Leonards Homes');
  return (
    <section className="nf">
      <div className="container">
        <b aria-hidden="true">404</b>
        <h1>Page not found</h1>
        <p>{text}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/" className="btn btn-primary">Go to the homepage</Link>
          <Link to="/properties" className="btn btn-outline">Browse properties</Link>
        </div>
      </div>
    </section>
  );
}
