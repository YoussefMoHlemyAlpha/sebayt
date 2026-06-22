'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/components/CartProvider';
import { assetUrl } from '@/lib/theme';
import { formatPrice } from '@/lib/format';
import { formatDuration } from '@/lib/courseFormat';
import styles from './CourseCard.module.css';

const Price = ({ course, commerceEnabled, currency }) => {
  const state = course.eligibility?.state;
  const price = course.cheapestPrice ?? course.fromPrice;
  if (state === 'active' || state === 'covered') {
    return <span className={`${styles.price} ${styles.owned}`}>Enrolled</span>;
  }
  if (!commerceEnabled) return null;
  if (price == null) {
    return <span className={`${styles.price} ${styles.muted}`}>Unavailable</span>;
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

export default function CourseCard({ course, commerceEnabled, currency }) {
  const { openCart, requestBuy } = useCart();
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const typeCount = Object.keys(course.sectionTypes || {}).length;
  const state = course.eligibility?.state || 'none';
  const hasAccess = state === 'active' || state === 'covered';
  const plans = course.plans || [];
  const selectedPlan = plans.reduce(
    (best, plan) => (!best || Number(plan.price) < Number(best.price) ? plan : best),
    null
  );
  const href = `/courses/${course.id}`;

  const buy = async (action) => {
    if (!selectedPlan) return;
    setError('');
    setBusyAction(action);
    try {
      await requestBuy(action, selectedPlan.id, href);
    } catch (buyError) {
      setError(buyError.message || 'Could not update your cart.');
    } finally {
      setBusyAction('');
    }
  };

  const purchaseActions = () => {
    if (!commerceEnabled || hasAccess || !selectedPlan) {
      return (
        <Link href={href} className={styles.action}>
          {hasAccess ? 'Continue learning' : 'View course'} <span aria-hidden="true">→</span>
        </Link>
      );
    }

    if (state === 'in_cart') {
      return (
        <button type="button" className={styles.primaryAction} onClick={openCart}>
          View cart
        </button>
      );
    }

    if (selectedPlan.isFree || Number(selectedPlan.price) <= 0) {
      return (
        <button
          type="button"
          className={styles.primaryAction}
          disabled={Boolean(busyAction)}
          onClick={() => buy('free')}
        >
          {busyAction ? 'Enrolling…' : 'Enroll free'}
        </button>
      );
    }

    return (
      <div className={styles.purchaseActions}>
        <button
          type="button"
          className={styles.secondaryAction}
          disabled={Boolean(busyAction)}
          onClick={() => buy('add')}
        >
          {busyAction === 'add' ? 'Adding…' : 'Add to cart'}
        </button>
        <button
          type="button"
          className={styles.primaryAction}
          disabled={Boolean(busyAction)}
          onClick={() => buy('buynow')}
        >
          {busyAction === 'buynow' ? 'Working…' : state === 'expired' ? 'Renew' : 'Buy now'}
        </button>
      </div>
    );
  };

  return (
    <article className={styles.card}>
      <Link href={href} className={styles.media} aria-label={course.title}>
        {course.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={assetUrl(course.thumbnail)} alt="" />
        ) : (
          <div className="site-image-placeholder"><span>{course.title.slice(0, 1)}</span></div>
        )}
        <span className={styles.category}>{course.category || 'Course'}</span>
        {course.hasCertificate ? (
          <span className={styles.certificate}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="5"/><path d="M8.5 12 7 22l5-3 5 3-1.5-10"/></svg>
            Certificate
          </span>
        ) : null}
        {hasAccess ? <span className={styles.state}>Enrolled</span> : null}
      </Link>

      <div className={styles.body}>
        {course.instructor ? (
          <div className={styles.instructor}>
            <span className={styles.avatar}>
              {course.instructorPhoto ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={assetUrl(course.instructorPhoto)} alt="" />
              ) : (
                course.instructor.slice(0, 1)
              )}
            </span>
            <span>{course.instructor}</span>
          </div>
        ) : null}

        <Link href={href} className={styles.title}>
          {course.title}
        </Link>
        <p className={styles.description}>{course.description || 'Explore the full curriculum and start learning.'}</p>

        <div className={styles.facts}>
          <span>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
            {course.lessons} section{course.lessons === 1 ? '' : 's'}
          </span>
          {course.videoDurationSeconds > 0 ? (
            <span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              {formatDuration(course.videoDurationSeconds)}
            </span>
          ) : null}
          {typeCount > 1 ? (
            <span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>
              {typeCount} formats
            </span>
          ) : null}
        </div>

        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        <div className={styles.footer}>
          <Price course={course} commerceEnabled={commerceEnabled} currency={currency} />
          {purchaseActions()}
        </div>
      </div>
    </article>
  );
}
