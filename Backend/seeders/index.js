/**
 * Seed runner / database bootstrap.
 *
 * Usage:
 *   node seeders/index.js            # run all prerequisite seeders (idempotent)
 *   node seeders/index.js --flush    # DROP the whole database, then seed fresh
 *
 * npm scripts:
 *   npm run seed       → seed only
 *   npm run db:reset   → flush + seed (fresh start)
 *
 * Add new prerequisite seeders to the ordered `seeders` array below. They run
 * top-to-bottom, so put dependencies before dependents.
 */

require('dotenv').config();
const mongoose = require('mongoose');
const connectDatabase = require('../config/database');
const { seedPaymentGateways } = require('./paymentGateways.seeder');
const { seedCourseAuthoring } = require('./backfillCourseAuthoring.seeder');
const { seedGatewayIds } = require('./backfillGatewayIds.seeder');
const { seedProtectedMedia } = require('./migrateProtectedMedia.seeder');
const { seedDomains } = require('./migrateDomains.seeder');
const { seedLearningOutcomes } = require('./learningOutcomes.seeder');

// Ordered list of seeders that must run before the platform is usable.
const seeders = [
  { name: 'Payment gateways', run: seedPaymentGateways },
  { name: 'Learning outcomes (standardized Bloom\'s taxonomy)', run: seedLearningOutcomes },
  { name: 'Course authoring backfill (status + stable section ids)', run: seedCourseAuthoring },
  { name: 'Client gateway id backfill (Decision 40)', run: seedGatewayIds },
  { name: 'Protected media/cert migration (Decision 44/45)', run: seedProtectedMedia },
  { name: 'Domain split migration (Decision 47/48/49)', run: seedDomains }
];

const run = async () => {
  const flush = process.argv.includes('--flush') || process.argv.includes('--fresh');

  await connectDatabase();

  if (flush) {
    console.log('⚠️  Flushing database (dropDatabase)…');
    await mongoose.connection.dropDatabase();
    console.log('✅ Database dropped.');
  }

  for (const seeder of seeders) {
    console.log(`▶ Seeding: ${seeder.name}`);
    const count = await seeder.run();
    const suffix = typeof count === 'number' ? ` (${count})` : '';
    console.log(`✅ ${seeder.name} done${suffix}.`);
  }

  await mongoose.disconnect();
  console.log('🌱 Seeding complete.');
  process.exit(0);
};

run().catch(async (error) => {
  console.error('❌ Seeding failed:', error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
