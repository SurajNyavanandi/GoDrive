import SEO from '../components/SEO';
import NotFound from '../components/common/NotFound';

export default function NotFoundPage({ onBackHome }) {
  return (
    <>
      <SEO
        title="404 Page Not Found | Mana Drivers Hyderabad"
        description="The requested page could not be found on Mana Drivers."
      />
      <NotFound onBackHome={onBackHome} />
    </>
  );
}
