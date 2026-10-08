const base = require('@playwright/test');
const { sql, getConnection } = require('../db/database');

exports.test = base.test.extend({

    approvalDb: async ({ }, use) => {
        const pool = await getConnection();
        const createdIds = [];
        const baseTime = Date.now();
        let auditCounter = 0;

        async function createReport({ status = 'Pending Review', submittedBy = 'maker1', reportType = 'EMIR' } = {}) {
            const reportId = `RPT-${Date.now().toString().slice(-6)}${Math.floor(1000 + Math.random() * 9000)}`;
            await pool.request()
                .input('reportId', sql.VarChar, reportId)
                .input('reportType', sql.VarChar, reportType)
                .input('status', sql.VarChar, status)
                .input('submittedBy', sql.VarChar, submittedBy)
                .query(`INSERT INTO FilingStatus (ReportId, ReportType, Status, SubmittedBy)
                        VALUES (@reportId, @reportType, @status, @submittedBy)`);
            createdIds.push(reportId);
            return reportId;
        }

        // Each audit row gets its own timestamp, one second apart, so the order is never a tie
        async function addAudit(reportId, action, actionBy) {
            const actionAt = new Date(baseTime + (++auditCounter) * 1000);
            await pool.request()
                .input('reportId', sql.VarChar, reportId)
                .input('action', sql.VarChar, action)
                .input('actionBy', sql.VarChar, actionBy)
                .input('actionAt', sql.DateTime2, actionAt)
                .query(`INSERT INTO ReportAuditLog (ReportId, Action, ActionBy, ActionAt)
                        VALUES (@reportId, @action, @actionBy, @actionAt)`);
        }

        async function getAuditActions(reportId) {
            const result = await pool.request()
                .input('id', sql.VarChar, reportId)
                .query('SELECT Action FROM ReportAuditLog WHERE ReportId = @id ORDER BY AuditId');
            return result.recordset.map(r => r.Action);
        }

        async function deleteReport(reportId) {
            await pool.request()
                .input('id', sql.VarChar, reportId)
                .query('DELETE FROM FilingStatus WHERE ReportId = @id');
        }

        // Builds the object the pages keep in localStorage, from what the database holds.
        // FilingStatus has no amount column, so the amount is a fixed placeholder.
        async function toAppReport(reportId) {
            const rep = await pool.request()
                .input('id', sql.VarChar, reportId)
                .query('SELECT * FROM FilingStatus WHERE ReportId = @id');
            const audit = await pool.request()
                .input('id', sql.VarChar, reportId)
                .query('SELECT Action, ActionBy, ActionAt FROM ReportAuditLog WHERE ReportId = @id ORDER BY AuditId');
            const row = rep.recordset[0];
            const trail = audit.recordset.map(a => ({
                action: a.Action,
                by: a.ActionBy,
                at: a.ActionAt.toISOString()
            }));
            return {
                id: row.ReportId,
                type: row.ReportType,
                jurisdictions: ['EU'],
                fromDate: '2026-09-01',
                toDate: '2026-09-30',
                amount: 10000,
                status: row.Status,
                submittedBy: row.SubmittedBy,
                submittedAt: trail.length ? trail[0].at : new Date().toISOString(),
                auditTrail: trail
            };
        }

        await use({ createReport, addAudit, getAuditActions, deleteReport, toAppReport });

        // TEARDOWN: audit rows first, because of the foreign key, then the report.
        // The pool is shared across the run, so it is not closed here.
        for (const id of createdIds) {
            await pool.request().input('id', sql.VarChar, id)
                .query('DELETE FROM ReportAuditLog WHERE ReportId = @id');
            await pool.request().input('id', sql.VarChar, id)
                .query('DELETE FROM FilingStatus WHERE ReportId = @id');
        }
    },

});

// Copies reports into the app's localStorage, standing in for a backend that read them from the database
exports.loadIntoApp = async (page, reports) => {
    await page.evaluate(r => localStorage.setItem('pendingReports', JSON.stringify(r)), reports);
};

exports.expect = base.expect;