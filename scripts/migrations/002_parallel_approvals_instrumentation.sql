USE [SAM_CRM];
GO

SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
GO

-- 1. Add parallel approval remark columns and Instrumentation tracking columns
IF COL_LENGTH('dbo.WeightEntries', 'ReportingApprovalRemark') IS NULL
BEGIN
    ALTER TABLE [dbo].[WeightEntries] ADD [ReportingApprovalRemark] [varchar](500) NULL;
END
GO

IF COL_LENGTH('dbo.WeightEntries', 'QualityApprovalStatus') IS NULL
BEGIN
    ALTER TABLE [dbo].[WeightEntries]
    ADD
        [QualityApprovalStatus] [varchar](20)  NULL,
        [QualityApprovalBy]     [varchar](20)  NULL,
        [QualityApprovalDt]     [datetime]     NULL;
END
GO

IF COL_LENGTH('dbo.WeightEntries', 'QualityApprovalRemark') IS NULL
BEGIN
    ALTER TABLE [dbo].[WeightEntries] ADD [QualityApprovalRemark] [varchar](500) NULL;
END
GO

IF COL_LENGTH('dbo.WeightEntries', 'InstrumentationStatus') IS NULL
BEGIN
    ALTER TABLE [dbo].[WeightEntries]
    ADD
        [InstrumentationStatus] [varchar](20)  NULL,
        [InstrumentationRemark] [varchar](500) NULL,
        [InstrumentationBy]     [varchar](20)  NULL,
        [InstrumentationDt]     [datetime]     NULL;
END
GO

-- 2. Backfill pending statuses for existing active entries
UPDATE [dbo].[WeightEntries]
SET [ReportingApprovalStatus] = 'Pending'
WHERE ISNULL([IsActive], 1) = 1
  AND NULLIF(LTRIM(RTRIM([ReportingApprovalStatus])), '') IS NULL;
GO

UPDATE [dbo].[WeightEntries]
SET [QualityApprovalStatus] = 'Pending'
WHERE ISNULL([IsActive], 1) = 1
  AND [QualitySignBy] IS NOT NULL
  AND NULLIF(LTRIM(RTRIM([QualityApprovalStatus])), '') IS NULL;
GO

UPDATE [dbo].[WeightEntries]
SET [InstrumentationStatus] = 'Pending'
WHERE ISNULL([IsActive], 1) = 1
  AND ([WeightDifference] >= 10 OR [WeightDifference] <= -10)
  AND NULLIF(LTRIM(RTRIM([InstrumentationStatus])), '') IS NULL;
GO

-- 3. Add CHECK constraints for workflow status integrity
IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = 'CK_WeightEntries_ReportingApprovalStatus'
      AND parent_object_id = OBJECT_ID('dbo.WeightEntries')
)
BEGIN
    ALTER TABLE [dbo].[WeightEntries] WITH CHECK
    ADD CONSTRAINT [CK_WeightEntries_ReportingApprovalStatus]
    CHECK ([ReportingApprovalStatus] IS NULL OR [ReportingApprovalStatus] IN ('Pending', 'Approved', 'Rejected'));

    ALTER TABLE [dbo].[WeightEntries] CHECK CONSTRAINT [CK_WeightEntries_ReportingApprovalStatus];
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = 'CK_WeightEntries_QualityApprovalStatus'
      AND parent_object_id = OBJECT_ID('dbo.WeightEntries')
)
BEGIN
    ALTER TABLE [dbo].[WeightEntries] WITH CHECK
    ADD CONSTRAINT [CK_WeightEntries_QualityApprovalStatus]
    CHECK ([QualityApprovalStatus] IS NULL OR [QualityApprovalStatus] IN ('Pending', 'Approved', 'Rejected'));

    ALTER TABLE [dbo].[WeightEntries] CHECK CONSTRAINT [CK_WeightEntries_QualityApprovalStatus];
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = 'CK_WeightEntries_InstrumentationStatus'
      AND parent_object_id = OBJECT_ID('dbo.WeightEntries')
)
BEGIN
    ALTER TABLE [dbo].[WeightEntries] WITH CHECK
    ADD CONSTRAINT [CK_WeightEntries_InstrumentationStatus]
    CHECK ([InstrumentationStatus] IS NULL OR [InstrumentationStatus] IN ('Pending', 'Rectified'));

    ALTER TABLE [dbo].[WeightEntries] CHECK CONSTRAINT [CK_WeightEntries_InstrumentationStatus];
END
GO

-- 4. Add supporting nonclustered indexes for parallel approval & instrumentation queues
IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_WeightEntries_QualitySignBy_EntryID'
      AND object_id = OBJECT_ID('dbo.WeightEntries')
)
BEGIN
    CREATE NONCLUSTERED INDEX [IX_WeightEntries_QualitySignBy_EntryID]
    ON [dbo].[WeightEntries] ([QualitySignBy], [EntryID] DESC)
    INCLUDE ([IsActive], [QualityApprovalStatus], [EntryDate], [ShiftID], [WorkCenterID], [StandardWeight], [ActualWeight], [WeightDifference]);
END
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'IX_WeightEntries_Variance_EntryID'
      AND object_id = OBJECT_ID('dbo.WeightEntries')
)
BEGIN
    CREATE NONCLUSTERED INDEX [IX_WeightEntries_Variance_EntryID]
    ON [dbo].[WeightEntries] ([IsActive], [WeightDifference], [EntryID] DESC)
    INCLUDE ([InstrumentationStatus], [EntryDate], [ShiftID], [WorkCenterID], [StandardWeight], [ActualWeight], [EnteredBy], [OperationSignBy], [QualitySignBy]);
END
GO

-- 5. Ensure Role ID 6 (Instrumentation) exists & is active in Role_Master
IF NOT EXISTS (SELECT 1 FROM [dbo].[Role_Master] WHERE [Role_ID] = 6)
   AND NOT EXISTS (SELECT 1 FROM [dbo].[Role_Master] WHERE LOWER(LTRIM(RTRIM([Role_Desc]))) = N'instrumentation')
BEGIN
    SET IDENTITY_INSERT [dbo].[Role_Master] ON;

    INSERT INTO [dbo].[Role_Master] ([Role_ID], [Role_Desc], [CrBy], [CrDt], [IsActive])
    VALUES (6, N'Instrumentation', N'SYSTEM', GETDATE(), 1);

    SET IDENTITY_INSERT [dbo].[Role_Master] OFF;
END
ELSE
BEGIN
    UPDATE [dbo].[Role_Master]
    SET [IsActive] = 1,
        [UpBy]     = N'SYSTEM',
        [UpDt]     = GETDATE()
    WHERE ([Role_ID] = 6 OR LOWER(LTRIM(RTRIM([Role_Desc]))) = N'instrumentation')
      AND ISNULL([IsActive], 0) = 0;
END
GO

SELECT [Role_ID], [Role_Desc], [IsActive]
FROM [dbo].[Role_Master]
ORDER BY [Role_ID];
GO
