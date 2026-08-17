USE [SAM]
GO

IF COL_LENGTH('dbo.WeightEntries', 'ReportingApprovalStatus') IS NULL
BEGIN
  ALTER TABLE [dbo].[WeightEntries]
    ADD [ReportingApprovalStatus] [varchar](20) NULL
END
GO

IF COL_LENGTH('dbo.WeightEntries', 'ReportingApprovalBy') IS NULL
BEGIN
  ALTER TABLE [dbo].[WeightEntries]
    ADD [ReportingApprovalBy] [varchar](20) NULL
END
GO

IF COL_LENGTH('dbo.WeightEntries', 'ReportingApprovalDt') IS NULL
BEGIN
  ALTER TABLE [dbo].[WeightEntries]
    ADD [ReportingApprovalDt] [datetime] NULL
END
GO

IF NOT EXISTS (
  SELECT 1
  FROM sys.check_constraints
  WHERE name = 'CK_WeightEntries_ReportingApprovalStatus'
    AND parent_object_id = OBJECT_ID('dbo.WeightEntries')
)
BEGIN
  ALTER TABLE [dbo].[WeightEntries]
    WITH CHECK ADD CONSTRAINT [CK_WeightEntries_ReportingApprovalStatus]
    CHECK (
      [ReportingApprovalStatus] IS NULL
      OR [ReportingApprovalStatus] IN ('Pending', 'Approved', 'Rejected')
    )
END
GO
