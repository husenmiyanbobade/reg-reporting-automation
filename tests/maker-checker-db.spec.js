const { test, expect, loadIntoApp } = require('../fixtures/approval-fixtures');
const LoginPage = require('../pages/LoginPage');
const ReviewQueuePage = require('../pages/ReviewQueuePage');
const AuditTrailPage = require('../pages/AuditTrailPage');

const CHECKER = { username: 'checker1', password: 'CheckerPass123' };

async function loginAs(page, user) {
    const loginPage = new LoginPage(page);
    await loginPage.goto();
    await loginPage.login(user.username, user.password);
}

test.describe('@db Maker-checker rules backed by SQL Server', () => {

    test('a report the database holds as Pending Review shows up in the checker queue', async ({ page, approvalDb }) => {
        const reportId = await approvalDb.createReport({ submittedBy: 'maker1' });
        await approvalDb.addAudit(reportId, 'Submitted for Review', 'maker1');

        await loginAs(page, CHECKER);
        await loadIntoApp(page, [await approvalDb.toAppReport(reportId)]);

        const queue = new ReviewQueuePage(page);
        await queue.goto();
        await expect(queue.getRow(reportId)).toBeVisible();
        await expect(queue.getRow(reportId)).toContainText('maker1');
        await expect(queue.getApproveButton(reportId)).toBeEnabled();
    });

    test('a report the database says checker1 submitted cannot be approved by checker1', async ({ page, approvalDb }) => {
        const reportId = await approvalDb.createReport({ submittedBy: 'checker1' });
        await approvalDb.addAudit(reportId, 'Submitted for Review', 'checker1');

        await loginAs(page, CHECKER);
        await loadIntoApp(page, [await approvalDb.toAppReport(reportId)]);

        const queue = new ReviewQueuePage(page);
        await queue.goto();
        await expect(queue.getApproveButton(reportId)).toBeDisabled();
        await expect(queue.getRejectButton(reportId)).toBeDisabled();
    });

    test('the database refuses an audit entry for a report that does not exist', async ({ approvalDb }) => {
        await expect(approvalDb.addAudit('NO-SUCH-REPORT', 'test', 'maker1'))
            .rejects.toThrow(/FK_ReportAuditLog_FilingStatus/);
    });

    test('a report that has audit history cannot be deleted', async ({ approvalDb }) => {
        const reportId = await approvalDb.createReport();
        await approvalDb.addAudit(reportId, 'Submitted for Review', 'maker1');

        await expect(approvalDb.deleteReport(reportId)).rejects.toThrow(/REFERENCE constraint/);
    });

    test('audit rows come back in write order and the audit page shows them newest first', async ({ page, approvalDb }) => {
        const reportId = await approvalDb.createReport();
        await approvalDb.addAudit(reportId, 'Submitted for Review', 'maker1');
        await approvalDb.addAudit(reportId, 'Approved', 'checker1');

        const dbActions = await approvalDb.getAuditActions(reportId);
        expect(dbActions).toEqual(['Submitted for Review', 'Approved']);

        await loginAs(page, CHECKER);
        await loadIntoApp(page, [await approvalDb.toAppReport(reportId)]);

        const audit = new AuditTrailPage(page);
        await audit.goto(reportId);
        expect(await audit.getActions(reportId)).toEqual([...dbActions].reverse());
    });
});