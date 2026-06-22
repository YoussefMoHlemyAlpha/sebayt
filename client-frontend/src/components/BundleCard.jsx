import Link from 'next/link';
import { formatPrice } from '@/lib/format';
import styles from './BundleCard.module.css';

const Price = ({ bundle, commerceEnabled, currency }) => {
  const state = bundle.eligibility?.state;
  if (state === 'active' || state === 'covered') {
    return <span className={`${styles.price} ${styles.owned}`}>Owned</span>;
  }
  if (!commerceEnabled) return null;
  const price = bundle.cheapestPrice;
  if (price === null || price === undefined) {
    return <span className={`${styles.price} ${styles.muted}`}>Not for sale</span>;
  }
  if (price <= 0) {
    return <span className={styles.price}>Free</span>;
  }
  return (
    <span className={styles.price}>
      <small>From</small> {formatPrice(price, currency)}
    </span>
  );
};

export default function BundleCard({ bundle, commerceEnabled, currency }) {
  const count = bundle.courseCount || 0;
  return (
    <Link href={`/bundles/${bundle.id}`} className={styles.card} aria-label={bundle.name}>
      <div className={styles.media}>
        <span className={styles.icon}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
        </span>
        <span className={styles.tag}>Bundle</span>
      </div>

      <div className={styles.body}>
        <h3 className={styles.title}>{bundle.name}</h3>
        <p className={styles.meta}>
          {count} course{count === 1 ? '' : 's'} bundled together at one price.
        </p>
        <div className={styles.footer}>
          <Price bundle={bundle} commerceEnabled={commerceEnabled} currency={currency} />
          <span className={styles.action}>
            View bundle <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
