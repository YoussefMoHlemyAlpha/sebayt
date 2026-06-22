import Link from 'next/link';
import { assetUrl } from '@/lib/theme';
import { formatPrice } from '@/lib/format';
import styles from './CategoryCard.module.css';

const GLYPHS = ['✦', '⌁', '◇', '↗'];

const PriceLine = ({ category, commerceEnabled, currency }) => {
  const state = category.eligibility?.state;
  if (state === 'active' || state === 'covered') {
    return <p className={`${styles.price} ${styles.owned}`}>Owned</p>;
  }
  if (!commerceEnabled) return null;
  const price = category.cheapestPrice;
  if (price === null || price === undefined) {
    return <p className={styles.price}>Browse courses</p>;
  }
  if (price <= 0) {
    return <p className={styles.price}>Free access</p>;
  }
  return <p className={styles.price}>from {formatPrice(price, currency)}</p>;
};

export default function CategoryCard({ category, commerceEnabled, currency, index = 0 }) {
  return (
    <Link href={`/categories/${category.id}`} className={styles.card} aria-label={category.name}>
      <div className={styles.media}>
        <span className={styles.tag}>Category</span>
        {category.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={assetUrl(category.photo)} alt="" />
        ) : (
          <span aria-hidden="true">{GLYPHS[index % GLYPHS.length]}</span>
        )}
      </div>
      <div className={styles.body}>
        <div>
          <h3 className={styles.title}>{category.name}</h3>
          <PriceLine category={category} commerceEnabled={commerceEnabled} currency={currency} />
        </div>
        <span className={styles.arrow} aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
        </span>
      </div>
    </Link>
  );
}
