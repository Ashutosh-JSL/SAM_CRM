USE [SAM];
GO

SET ANSI_NULLS ON;
GO

SET QUOTED_IDENTIFIER ON;
GO

IF OBJECT_ID(N'[dbo].[AdminPortalReporting]', N'U') IS NULL
BEGIN
  CREATE TABLE [dbo].[AdminPortalReporting](
    [AdminPortalReportingID] [int] IDENTITY(1,1) NOT NULL,
    [EmployeeID] [nvarchar](20) NOT NULL,
    [ReportingField] [nvarchar](200) NOT NULL,
    [CrBy] [nvarchar](20) NULL,
    [CrDt] [datetime] NULL,
    [UpBy] [nvarchar](20) NULL,
    [UpDt] [datetime] NULL,
    [IsActive] [bit] NULL,
    CONSTRAINT [PK_AdminPortalReporting] PRIMARY KEY CLUSTERED
      ([AdminPortalReportingID] ASC),
    CONSTRAINT [UQ_AdminPortalReporting_EmployeeID] UNIQUE ([EmployeeID])
  ) ON [PRIMARY];
END;
GO

