USE [RegReportingTestDB]
GO

CREATE TABLE dbo.ReportAuditLog (
    AuditId   int IDENTITY(1,1) NOT NULL PRIMARY KEY,
    ReportId  varchar(20)  NOT NULL,
    Action    varchar(300) NOT NULL,
    ActionBy  varchar(50)  NOT NULL,
    ActionAt  datetime2(3) NOT NULL
        CONSTRAINT DF_ReportAuditLog_ActionAt DEFAULT SYSUTCDATETIME(),
    CONSTRAINT FK_ReportAuditLog_FilingStatus
        FOREIGN KEY (ReportId) REFERENCES dbo.FilingStatus (ReportId)
)
GO