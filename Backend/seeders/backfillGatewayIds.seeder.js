/**
 * Feature 8 migration (Decision 40) — backfill `PaymentGateway_ID` on existing
 * client_payment_gateways rows.
 *
 * Historically a tenant gateway linked to the catalog only by the fragile
 * string `GatewayType` == `PaymentGateway.Name`. This idempotently fills the
 * stable `PaymentGateway_ID` reference by matching each row's GatewayType to a
 * catalog entry's Name. Rows already carrying an id are left untouched.
 */

const mongoose = require('mongoose');

const seedGatewayIds = async () => {
  const db = mongoose.connection.db;
  const catalog = db.collection('payment_gateways');
  const clientGateways = db.collection('client_payment_gateways');

  const catalogDocs = await catalog.find({}).toArray();
  const idByName = new Map(catalogDocs.map((g) => [g.Name, g._id]));

  const rows = await clientGateways.find({ PaymentGateway_ID: { $exists: false } }).toArray();
  let migrated = 0;

  for (const row of rows) {
    const gatewayId = idByName.get(row.GatewayType);
    if (gatewayId) {
      await clientGateways.updateOne(
        { _id: row._id },
        { $set: { PaymentGateway_ID: gatewayId } }
      );
      migrated += 1;
    }
  }

  return migrated;
};

module.exports = { seedGatewayIds };
