import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../config/db.js';
import {
  adminAuditLogs,
  driverSettlements,
  drivers,
  rides,
  users,
} from '../model/index.js';
import { AppError } from '../helper/appError.js';
import { asyncHandler } from '../helper/asyncHandler.js';
import { emitRealtimeEvent } from '../helper/realtime.js';

function getTodayIstDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getIstDayBounds(dateStr) {
  return {
    start: new Date(`${dateStr}T00:00:00.000+05:30`),
    end: new Date(`${dateStr}T23:59:59.999+05:30`),
  };
}

function toMoney(value) {
  const num = Number(value ?? 0);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : 0;
}

function computeSettlementAmounts({
  grossRevenue,
  commissionPercent,
  deductions = 0,
  bonusAmount = 0,
}) {
  const gross = toMoney(grossRevenue);
  const pct = Math.min(100, Math.max(0, toMoney(commissionPercent)));
  const ded = Math.max(0, toMoney(deductions));
  const bonus = Math.max(0, toMoney(bonusAmount));
  const commissionAmount = toMoney((gross * pct) / 100);
  const netPayout = toMoney(Math.max(0, gross - commissionAmount - ded + bonus));

  return {
    grossRevenue: gross.toFixed(2),
    commissionPercent: pct.toFixed(2),
    commissionAmount: commissionAmount.toFixed(2),
    deductions: ded.toFixed(2),
    bonusAmount: bonus.toFixed(2),
    netPayout: netPayout.toFixed(2),
  };
}

function formatSettlementRow(row) {
  if (!row) return null;
  return {
    ...row,
    completedRidesCount: Number(row.completedRidesCount || 0),
    grossRevenue: toMoney(row.grossRevenue),
    commissionPercent: toMoney(row.commissionPercent),
    commissionAmount: toMoney(row.commissionAmount),
    deductions: toMoney(row.deductions),
    bonusAmount: toMoney(row.bonusAmount),
    netPayout: toMoney(row.netPayout),
  };
}

function extractFinancialDetails(driver) {
  if (!driver) return null;
  return {
    bankAccountName: driver.bankAccountName || '',
    bankAccountNumber: driver.bankAccountNumber || '',
    bankIfscCode: driver.bankIfscCode || '',
    bankName: driver.bankName || '',
    upiId: driver.upiId || '',
    isConfigured: Boolean(
      driver.upiId || (driver.bankAccountNumber && driver.bankIfscCode)
    ),
  };
}

async function getDailyRevenueByDriverMap(dateStr, driverIdFilter = null) {
  const { start, end } = getIstDayBounds(dateStr);
  const conditions = [
    eq(rides.status, 'completed'),
    sql`${rides.driverId} IS NOT NULL`,
    sql`COALESCE(${rides.completedAt}, ${rides.updatedAt}) >= ${start}`,
    sql`COALESCE(${rides.completedAt}, ${rides.updatedAt}) <= ${end}`,
  ];
  if (driverIdFilter) {
    conditions.push(eq(rides.driverId, driverIdFilter));
  }

  const rows = await db
    .select({
      driverId: rides.driverId,
      completedRidesCount: sql`COUNT(*)`,
      grossRevenue: sql`COALESCE(SUM(COALESCE(${rides.finalFare}, ${rides.estimatedFare})), 0)`,
    })
    .from(rides)
    .where(and(...conditions))
    .groupBy(rides.driverId);

  const map = new Map();
  for (const row of rows) {
    map.set(row.driverId, {
      completedRidesCount: Number(row.completedRidesCount || 0),
      grossRevenue: toMoney(row.grossRevenue),
    });
  }
  return map;
}

/**
 * DRIVER: Save bank & UPI financial details for payouts
 */
export const updateMyFinancialDetails = asyncHandler(async (req, res) => {
  if (!req.driver) {
    throw new AppError('Driver profile not found.', 404, 'DRIVER_PROFILE_MISSING');
  }

  const { bankAccountName, bankAccountNumber, bankIfscCode, bankName, upiId } = req.body;
  const updates = {};

  if (bankAccountName !== undefined) updates.bankAccountName = bankAccountName;
  if (bankAccountNumber !== undefined) updates.bankAccountNumber = bankAccountNumber;
  if (bankIfscCode !== undefined) updates.bankIfscCode = bankIfscCode;
  if (bankName !== undefined) updates.bankName = bankName;
  if (upiId !== undefined) updates.upiId = upiId;

  if (Object.keys(updates).length === 0) {
    throw new AppError('No financial details provided to update.', 400, 'NO_CHANGES');
  }

  await db.update(drivers).set(updates).where(eq(drivers.id, req.driver.id));

  const [updated] = await db
    .select()
    .from(drivers)
    .where(eq(drivers.id, req.driver.id))
    .limit(1);

  emitRealtimeEvent(
    'settlement:updated',
    { driverId: req.driver.id, action: 'financial_details_updated' },
    { userIds: [req.user.id], roles: ['admin'] }
  );

  res.status(200).json({
    success: true,
    message: 'Financial details saved successfully.',
    financialDetails: extractFinancialDetails(updated),
    driver: updated,
  });
});

/**
 * DRIVER: View own financial details, daily revenue, and settlement history
 */
export const getMySettlements = asyncHandler(async (req, res) => {
  if (!req.driver) {
    throw new AppError('Driver profile not found.', 404, 'DRIVER_PROFILE_MISSING');
  }

  const date = req.query.date || getTodayIstDate();
  const revenueMap = await getDailyRevenueByDriverMap(date, req.driver.id);
  const daily = revenueMap.get(req.driver.id) || { completedRidesCount: 0, grossRevenue: 0 };

  const historyRows = await db
    .select({
      id: driverSettlements.id,
      driverId: driverSettlements.driverId,
      settlementDate: driverSettlements.settlementDate,
      completedRidesCount: driverSettlements.completedRidesCount,
      grossRevenue: driverSettlements.grossRevenue,
      commissionPercent: driverSettlements.commissionPercent,
      commissionAmount: driverSettlements.commissionAmount,
      deductions: driverSettlements.deductions,
      bonusAmount: driverSettlements.bonusAmount,
      netPayout: driverSettlements.netPayout,
      paymentMethod: driverSettlements.paymentMethod,
      paymentReference: driverSettlements.paymentReference,
      notes: driverSettlements.notes,
      status: driverSettlements.status,
      settledAt: driverSettlements.settledAt,
      createdAt: driverSettlements.createdAt,
      updatedAt: driverSettlements.updatedAt,
      settledByName: users.fullName,
    })
    .from(driverSettlements)
    .leftJoin(users, eq(driverSettlements.settledBy, users.id))
    .where(eq(driverSettlements.driverId, req.driver.id))
    .orderBy(desc(driverSettlements.settlementDate), desc(driverSettlements.id))
    .limit(100);

  const settlements = historyRows.map(formatSettlementRow);
  const selectedDaySettlement = settlements.find((s) => s.settlementDate === date) || null;

  const totals = settlements.reduce(
    (acc, row) => ({
      grossRevenue: toMoney(acc.grossRevenue + row.grossRevenue),
      commissionAmount: toMoney(acc.commissionAmount + row.commissionAmount),
      deductions: toMoney(acc.deductions + row.deductions),
      bonusAmount: toMoney(acc.bonusAmount + row.bonusAmount),
      netPayout: toMoney(acc.netPayout + row.netPayout),
    }),
    { grossRevenue: 0, commissionAmount: 0, deductions: 0, bonusAmount: 0, netPayout: 0 }
  );

  res.status(200).json({
    success: true,
    date,
    financialDetails: extractFinancialDetails(req.driver),
    dailySummary: {
      date,
      completedRidesCount: daily.completedRidesCount,
      grossRevenue: daily.grossRevenue,
      settlement: selectedDaySettlement,
      status: selectedDaySettlement
        ? selectedDaySettlement.status
        : daily.grossRevenue > 0
        ? 'unsettled'
        : 'no_revenue',
    },
    totals,
    settlements,
  });
});

/**
 * ADMIN: List all drivers with day revenue + settlement status + settlement history
 */
export const adminListSettlements = asyncHandler(async (req, res) => {
  const date = req.query.date || getTodayIstDate();
  const driverIdFilter = req.query.driverId || null;

  const driverConditions = [];
  if (driverIdFilter) {
    driverConditions.push(eq(drivers.id, driverIdFilter));
  }

  const driverRows = await db
    .select({
      driverId: drivers.id,
      userId: drivers.userId,
      fullName: users.fullName,
      email: users.email,
      phone: users.phone,
      verificationStatus: drivers.verificationStatus,
      isOnline: drivers.isOnline,
      bankAccountName: drivers.bankAccountName,
      bankAccountNumber: drivers.bankAccountNumber,
      bankIfscCode: drivers.bankIfscCode,
      bankName: drivers.bankName,
      upiId: drivers.upiId,
    })
    .from(drivers)
    .innerJoin(users, eq(drivers.userId, users.id))
    .where(driverConditions.length ? and(...driverConditions) : undefined)
    .orderBy(users.fullName);

  const revenueMap = await getDailyRevenueByDriverMap(date, driverIdFilter);

  const driverIds = driverRows.map((d) => d.driverId);
  const existingDayRows =
    driverIds.length > 0
      ? await db
          .select({
            id: driverSettlements.id,
            driverId: driverSettlements.driverId,
            settlementDate: driverSettlements.settlementDate,
            completedRidesCount: driverSettlements.completedRidesCount,
            grossRevenue: driverSettlements.grossRevenue,
            commissionPercent: driverSettlements.commissionPercent,
            commissionAmount: driverSettlements.commissionAmount,
            deductions: driverSettlements.deductions,
            bonusAmount: driverSettlements.bonusAmount,
            netPayout: driverSettlements.netPayout,
            paymentMethod: driverSettlements.paymentMethod,
            paymentReference: driverSettlements.paymentReference,
            notes: driverSettlements.notes,
            status: driverSettlements.status,
            settledAt: driverSettlements.settledAt,
            settledByName: users.fullName,
          })
          .from(driverSettlements)
          .leftJoin(users, eq(driverSettlements.settledBy, users.id))
          .where(
            and(
              eq(driverSettlements.settlementDate, date),
              inArray(driverSettlements.driverId, driverIds)
            )
          )
      : [];

  const daySettlementMap = new Map();
  for (const s of existingDayRows) {
    daySettlementMap.set(s.driverId, formatSettlementRow(s));
  }

  const dailyRows = driverRows
    .map((d) => {
      const rev = revenueMap.get(d.driverId) || { completedRidesCount: 0, grossRevenue: 0 };
      const settlement = daySettlementMap.get(d.driverId) || null;
      const effectiveRevenue = settlement
        ? Math.max(rev.grossRevenue, settlement.grossRevenue)
        : rev.grossRevenue;
      return {
        driverId: d.driverId,
        userId: d.userId,
        fullName: d.fullName,
        email: d.email,
        phone: d.phone,
        verificationStatus: d.verificationStatus,
        isOnline: Boolean(d.isOnline),
        financialDetails: extractFinancialDetails(d),
        settlementDate: date,
        completedRidesCount: rev.completedRidesCount,
        grossRevenue: rev.grossRevenue,
        settlement,
        canSettle: rev.grossRevenue > 0 && !settlement,
        status: settlement
          ? settlement.status
          : rev.grossRevenue > 0
          ? 'unsettled'
          : 'no_revenue',
        sortKey: effectiveRevenue,
      };
    })
    .sort((a, b) => b.sortKey - a.sortKey || a.fullName.localeCompare(b.fullName))
    .map(({ sortKey: _sortKey, ...rest }) => rest);

  // Recent settlement history across dates (alias settledBy user cleanly)
  const historyRawRows = await db
    .select({
      id: driverSettlements.id,
      driverId: driverSettlements.driverId,
      driverName: users.fullName,
      driverPhone: users.phone,
      driverEmail: users.email,
      bankAccountName: drivers.bankAccountName,
      bankAccountNumber: drivers.bankAccountNumber,
      bankIfscCode: drivers.bankIfscCode,
      bankName: drivers.bankName,
      upiId: drivers.upiId,
      settlementDate: driverSettlements.settlementDate,
      completedRidesCount: driverSettlements.completedRidesCount,
      grossRevenue: driverSettlements.grossRevenue,
      commissionPercent: driverSettlements.commissionPercent,
      commissionAmount: driverSettlements.commissionAmount,
      deductions: driverSettlements.deductions,
      bonusAmount: driverSettlements.bonusAmount,
      netPayout: driverSettlements.netPayout,
      paymentMethod: driverSettlements.paymentMethod,
      paymentReference: driverSettlements.paymentReference,
      notes: driverSettlements.notes,
      status: driverSettlements.status,
      settledBy: driverSettlements.settledBy,
      settledAt: driverSettlements.settledAt,
    })
    .from(driverSettlements)
    .innerJoin(drivers, eq(driverSettlements.driverId, drivers.id))
    .innerJoin(users, eq(drivers.userId, users.id))
    .where(driverIdFilter ? eq(driverSettlements.driverId, driverIdFilter) : undefined)
    .orderBy(desc(driverSettlements.settlementDate), desc(driverSettlements.id))
    .limit(100);

  const settledByIds = [...new Set(historyRawRows.map((r) => r.settledBy).filter(Boolean))];
  const adminNamesMap = new Map();
  if (settledByIds.length > 0) {
    const adminUsers = await db
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(inArray(users.id, settledByIds));
    for (const au of adminUsers) {
      adminNamesMap.set(au.id, au.fullName);
    }
  }

  const historyRows = historyRawRows.map((r) => ({
    ...r,
    settledByName: r.settledBy ? adminNamesMap.get(r.settledBy) || null : null,
  }));

  const summary = dailyRows.reduce(
    (acc, row) => ({
      totalDailyRevenue: toMoney(acc.totalDailyRevenue + row.grossRevenue),
      totalRides: acc.totalRides + row.completedRidesCount,
      driversWithRevenue: acc.driversWithRevenue + (row.grossRevenue > 0 ? 1 : 0),
      pendingSettlements: acc.pendingSettlements + (row.canSettle ? 1 : 0),
      settledCount: acc.settledCount + (row.settlement ? 1 : 0),
      totalCommission: toMoney(
        acc.totalCommission + (row.settlement ? row.settlement.commissionAmount : 0)
      ),
      totalNetPayout: toMoney(
        acc.totalNetPayout + (row.settlement ? row.settlement.netPayout : 0)
      ),
    }),
    {
      totalDailyRevenue: 0,
      totalRides: 0,
      driversWithRevenue: 0,
      pendingSettlements: 0,
      settledCount: 0,
      totalCommission: 0,
      totalNetPayout: 0,
    }
  );

  res.status(200).json({
    success: true,
    date,
    summary,
    dailyRows,
    history: historyRows.map(formatSettlementRow),
  });
});

/**
 * ADMIN: Settle a driver's revenue for a given day (enforces grossRevenue > 0)
 */
export const adminCreateSettlement = asyncHandler(async (req, res) => {
  const {
    driverId,
    settlementDate,
    commissionPercent,
    deductions,
    bonusAmount,
    paymentMethod,
    paymentReference,
    notes,
  } = req.body;

  const [driver] = await db
    .select({
      id: drivers.id,
      userId: drivers.userId,
      fullName: users.fullName,
    })
    .from(drivers)
    .innerJoin(users, eq(drivers.userId, users.id))
    .where(eq(drivers.id, driverId))
    .limit(1);

  if (!driver) {
    throw new AppError('Driver not found.', 404, 'DRIVER_NOT_FOUND');
  }

  const [existing] = await db
    .select({ id: driverSettlements.id })
    .from(driverSettlements)
    .where(
      and(
        eq(driverSettlements.driverId, driverId),
        eq(driverSettlements.settlementDate, settlementDate)
      )
    )
    .limit(1);

  if (existing) {
    throw new AppError(
      `Settlement already exists for ${driver.fullName} on ${settlementDate}.`,
      409,
      'ALREADY_SETTLED'
    );
  }

  const revenueMap = await getDailyRevenueByDriverMap(settlementDate, driverId);
  const daily = revenueMap.get(driverId) || { completedRidesCount: 0, grossRevenue: 0 };

  if (daily.grossRevenue <= 0) {
    throw new AppError(
      'Cannot settle when driver revenue for the selected day is 0.',
      400,
      'NO_REVENUE_TO_SETTLE'
    );
  }

  const amounts = computeSettlementAmounts({
    grossRevenue: daily.grossRevenue,
    commissionPercent,
    deductions,
    bonusAmount,
  });

  const created = await db.transaction(async (tx) => {
    const [inserted] = await tx.insert(driverSettlements).values({
      driverId,
      settlementDate,
      completedRidesCount: daily.completedRidesCount,
      ...amounts,
      paymentMethod,
      paymentReference: paymentReference || null,
      notes: notes || null,
      status: 'settled',
      settledBy: req.user.id,
      settledAt: new Date(),
    });

    const [row] = await tx
      .select()
      .from(driverSettlements)
      .where(eq(driverSettlements.id, inserted.insertId))
      .limit(1);

    await tx.insert(adminAuditLogs).values({
      adminId: req.user.id,
      action: 'driver_settlement_created',
      targetType: 'driver_settlement',
      targetId: row.id,
      details: {
        driverId,
        driverName: driver.fullName,
        settlementDate,
        ...amounts,
        paymentMethod,
        paymentReference: paymentReference || null,
      },
    });

    return row;
  });

  const formatted = formatSettlementRow(created);

  emitRealtimeEvent(
    'settlement:updated',
    {
      settlementId: formatted.id,
      driverId,
      settlementDate,
      status: formatted.status,
      netPayout: formatted.netPayout,
    },
    { userIds: [driver.userId], roles: ['admin'] }
  );

  res.status(201).json({
    success: true,
    message: `Settlement completed for ${driver.fullName} (${settlementDate}).`,
    settlement: formatted,
  });
});

/**
 * ADMIN: Modify commission / deductions / bonus / reference on an existing settlement
 */
export const adminUpdateSettlement = asyncHandler(async (req, res) => {
  const settlementId = req.params.id;
  const [existing] = await db
    .select()
    .from(driverSettlements)
    .where(eq(driverSettlements.id, settlementId))
    .limit(1);

  if (!existing) {
    throw new AppError('Settlement record not found.', 404, 'SETTLEMENT_NOT_FOUND');
  }

  const [driver] = await db
    .select({ id: drivers.id, userId: drivers.userId, fullName: users.fullName })
    .from(drivers)
    .innerJoin(users, eq(drivers.userId, users.id))
    .where(eq(drivers.id, existing.driverId))
    .limit(1);

  const amounts = computeSettlementAmounts({
    grossRevenue: existing.grossRevenue,
    commissionPercent: req.body.commissionPercent ?? existing.commissionPercent,
    deductions: req.body.deductions ?? existing.deductions,
    bonusAmount: req.body.bonusAmount ?? existing.bonusAmount,
  });

  const updates = {
    ...amounts,
    ...(req.body.paymentMethod !== undefined ? { paymentMethod: req.body.paymentMethod } : {}),
    ...(req.body.paymentReference !== undefined
      ? { paymentReference: req.body.paymentReference }
      : {}),
    ...(req.body.notes !== undefined ? { notes: req.body.notes } : {}),
    ...(req.body.status !== undefined ? { status: req.body.status } : {}),
    settledBy: req.user.id,
  };

  const updated = await db.transaction(async (tx) => {
    await tx
      .update(driverSettlements)
      .set(updates)
      .where(eq(driverSettlements.id, settlementId));

    const [row] = await tx
      .select()
      .from(driverSettlements)
      .where(eq(driverSettlements.id, settlementId))
      .limit(1);

    await tx.insert(adminAuditLogs).values({
      adminId: req.user.id,
      action: 'driver_settlement_updated',
      targetType: 'driver_settlement',
      targetId: row.id,
      details: {
        driverId: existing.driverId,
        settlementDate: existing.settlementDate,
        ...updates,
      },
    });

    return row;
  });

  const formatted = formatSettlementRow(updated);

  if (driver?.userId) {
    emitRealtimeEvent(
      'settlement:updated',
      {
        settlementId: formatted.id,
        driverId: existing.driverId,
        settlementDate: existing.settlementDate,
        status: formatted.status,
        netPayout: formatted.netPayout,
      },
      { userIds: [driver.userId], roles: ['admin'] }
    );
  }

  res.status(200).json({
    success: true,
    message: 'Settlement updated successfully.',
    settlement: formatted,
  });
});
